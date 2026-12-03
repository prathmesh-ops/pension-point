import { Inject, Injectable } from "@nestjs/common";
import type { LcRecordInput, LcStatus, PensionerDetailView, PensionersListView } from "@pp/shared";
import { lcCycleYear } from "@pp/shared";
import { AuditService } from "../audit/audit.service";
import { badRequest, notFound } from "../auth/errors";
import type { Principal } from "../auth/ports";
import { PensionersRepository } from "./pensioners.repository";

function monthsSince(start: string, ref = new Date()): number {
  const [y, mo, d] = start.split("-").map(Number) as [number, number, number];
  const a = y * 12 + (mo - 1);
  const b = ref.getUTCFullYear() * 12 + ref.getUTCMonth();
  return Math.max(0, b - a + (ref.getUTCDate() >= d ? 0 : -1));
}

@Injectable()
export class PensionersService {
  constructor(
    @Inject(PensionersRepository) private readonly repo: PensionersRepository,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(): Promise<PensionersListView> {
    const cycle = await this.repo.cycle();
    const lcDueMonth = cycle?.lc_due_month ?? 11;
    const cycleYear = lcCycleYear(lcDueMonth);
    const rows = await this.repo.listPensioners(cycleYear);
    const exemptMonths = cycle?.lc_exempt_first_months ?? 0;

    const items = rows.map((p) => {
      const exempt =
        exemptMonths > 0 && monthsSince(p.commencement_date) < exemptMonths;
      let lcStatus: LcStatus = (p.lc_status as LcStatus | null) ?? "PENDING";
      if (exempt && lcStatus === "PENDING" && !p.lc_received_on) lcStatus = "EXEMPT";
      else if (p.lc_status === "RECEIVED") lcStatus = "RECEIVED";
      else if (exempt) lcStatus = "EXEMPT";

      return {
        id: p.id,
        pensionerNo: p.pensioner_no,
        ppoNo: p.ppo_no,
        name: p.name,
        category: p.category,
        payStatus: p.status as PensionersListView["items"][0]["payStatus"],
        basicPension: p.basic_pension,
        commencementDate: p.commencement_date,
        lcCycleYear: cycleYear,
        lcStatus,
        lcReceivedOn: p.lc_received_on,
        lcSource: (p.lc_source as PensionersListView["items"][0]["lcSource"]) ?? null,
        lastBillMonth: p.last_bill_month,
        lcExempt: exempt,
        rowKind: "register" as const,
        source: p.source as PensionersListView["items"][0]["source"],
      };
    });

    const counts = {
      active: items.filter((i) => i.payStatus === "ACTIVE").length,
      detached: items.filter((i) => i.payStatus === "DETACHED").length,
      lcReceived: items.filter((i) => i.lcStatus === "RECEIVED").length,
      lcPending: items.filter((i) => i.lcStatus === "PENDING").length,
      lcExempt: items.filter((i) => i.lcStatus === "EXEMPT").length,
    };

    return {
      cycleYear,
      lcDueMonth,
      lcGraceMonths: cycle?.lc_grace_months ?? null,
      lcExemptFirstMonths: cycle?.lc_exempt_first_months ?? null,
      autoDetach: cycle?.auto_detach ?? false,
      items,
      counts,
    };
  }

  async recordLc(principal: Principal, id: string, body: LcRecordInput) {
    const p = await this.repo.pensioner(id);
    if (!p) throw notFound("pensioner.notFound");
    if (body.source === "PROVIDER" && !body.providerRef?.trim()) {
      throw badRequest("lifecert.providerRefRequired");
    }
    const cycle = await this.repo.cycle();
    const cycleYear = lcCycleYear(cycle?.lc_due_month ?? 11);

    const lcId = await this.repo.upsertLc(
      id,
      cycleYear,
      "RECEIVED",
      body.source,
      body.receivedOn,
      body.providerRef ?? null,
      principal.userId,
    );

    const beforeStatus = p.status;
    if (p.status === "DETACHED") {
      await this.repo.setPayStatus(id, "ACTIVE", principal.userId);
    }

    await this.audit.record({
      action: "lc.received",
      entityType: "life_certificate",
      entityId: lcId,
      before: { pensionerId: id, payStatus: beforeStatus, cycleYear },
      after: {
        source: body.source,
        receivedOn: body.receivedOn,
        payStatus: beforeStatus === "DETACHED" ? "ACTIVE" : beforeStatus,
      },
      reason: body.reason ?? null,
    });

    return { ok: true as const, cycleYear };
  }

  async detach(principal: Principal, id: string, reason: string) {
    const p = await this.repo.pensioner(id);
    if (!p) throw notFound("pensioner.notFound");
    if (p.status === "STOPPED") throw badRequest("pensioner.stopNotDetach");
    if (p.status === "DETACHED") throw badRequest("pensioner.alreadyDetached");

    const ok = await this.repo.setPayStatus(id, "DETACHED", principal.userId);
    if (!ok) throw notFound("pensioner.notFound");

    await this.audit.record({
      action: "pensioner.detach",
      entityType: "pensioner",
      entityId: id,
      before: { status: p.status },
      after: { status: "DETACHED" },
      reason,
    });

    return { ok: true as const };
  }

  async get(id: string): Promise<PensionerDetailView> {
    const cycle = await this.repo.cycle();
    const lcDueMonth = cycle?.lc_due_month ?? 11;
    const cycleYear = lcCycleYear(lcDueMonth);
    const row = await this.repo.detail(id, cycleYear);
    if (!row) throw notFound("pensioner.notFound");
    const exemptMonths = cycle?.lc_exempt_first_months ?? 0;
    const exempt =
      exemptMonths > 0 && monthsSince(row.commencement_date) < exemptMonths;
    let lcStatus: LcStatus = (row.lc_status as LcStatus | null) ?? "PENDING";
    if (exempt && lcStatus === "PENDING" && !row.lc_received_on) lcStatus = "EXEMPT";
    else if (row.lc_status === "RECEIVED") lcStatus = "RECEIVED";
    else if (exempt) lcStatus = "EXEMPT";

    const [lcCycles, pensionHistory] = await Promise.all([
      this.repo.lcHistory(id),
      this.repo.pensionHistory(id),
    ]);

    return {
      id: row.id,
      pensionerNo: row.pensioner_no,
      ppoNo: row.ppo_no,
      name: row.name,
      category: row.category,
      payStatus: row.status as PensionerDetailView["payStatus"],
      basicPension: row.basic_pension,
      commencementDate: row.commencement_date,
      dateOfBirth: row.date_of_birth,
      bankAccountLast4: row.bank_account_last4,
      cvpAmount: row.cvp_amount,
      cvpFrom: row.cvp_from,
      cvpRestoredFrom: row.cvp_restored_from,
      source: row.source as PensionerDetailView["source"],
      caseId: row.case_id,
      rowKind: "register",
      lcCycleYear: cycleYear,
      lcStatus,
      lcReceivedOn: row.lc_received_on,
      lcSource: (row.lc_source as PensionerDetailView["lcSource"]) ?? null,
      lastBillMonth: row.last_bill_month,
      lcExempt: exempt,
      lcCycles: lcCycles.map((c) => ({
        cycleYear: c.cycle_year,
        status: c.status as LcStatus,
        source: (c.source as PensionerDetailView["lcSource"]) ?? null,
        receivedOn: c.received_on,
        providerRef: c.provider_ref,
      })),
      pensionHistory: pensionHistory.map((h) => ({
        month: h.month,
        rollStatus: h.roll_status,
        gross: h.gross,
        deductions: h.deductions,
        net: h.net,
        billNo: h.bill_no,
      })),
    };
  }
}