import { Inject, Injectable } from "@nestjs/common";
import { TenantDb } from "../tenancy/tenant-db.service";

export interface CycleRow {
  lc_due_month: number;
  lc_grace_months: number | null;
  lc_exempt_first_months: number | null;
  auto_detach: boolean;
}

export interface PensionerRow {
  id: string;
  pensioner_no: string;
  ppo_no: string | null;
  name: string;
  category: string;
  status: string;
  basic_pension: string;
  commencement_date: string;
  source: string;
  lc_status: string | null;
  lc_received_on: string | null;
  lc_source: string | null;
  last_bill_month: string | null;
}

export interface PensionerDetailRow extends PensionerRow {
  date_of_birth: string;
  bank_account_last4: string | null;
  cvp_amount: string;
  cvp_from: string | null;
  cvp_restored_from: string | null;
  source: string;
  case_id: string | null;
}

export interface LcHistoryRow {
  cycle_year: number;
  status: string;
  source: string | null;
  received_on: string | null;
  provider_ref: string | null;
}

export interface PensionHistoryRow {
  month: string;
  roll_status: string;
  gross: string;
  deductions: string;
  net: string;
  bill_no: string | null;
}

@Injectable()
export class PensionersRepository {
  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  get t() {
    return this.db.tenantId;
  }

  cycle(): Promise<CycleRow | null> {
    return this.db
      .query<CycleRow>(
        `SELECT lc_due_month, lc_grace_months, lc_exempt_first_months, auto_detach
           FROM cycle_settings WHERE tenant_id = $1`,
        [this.t],
      )
      .then((r) => r[0] ?? null);
  }

  listPensioners(cycleYear: number): Promise<PensionerRow[]> {
    return this.db.query<PensionerRow>(
      `SELECT p.id, p.pensioner_no, p.ppo_no, p.name, p.category, p.status,
              p.basic_pension::text, p.commencement_date::text, p.source,
              lc.status AS lc_status, lc.received_on::text AS lc_received_on, lc.source AS lc_source,
              (SELECT to_char(max(rm.month), 'YYYY-MM')
                 FROM roll_lines rl
                 JOIN roll_months rm ON rm.id = rl.roll_month_id AND rm.tenant_id = rl.tenant_id
                WHERE rl.tenant_id = p.tenant_id AND rl.pensioner_id = p.id AND rm.status = 'CLOSED') AS last_bill_month
         FROM pensioners p
         LEFT JOIN life_certificates lc
           ON lc.tenant_id = p.tenant_id AND lc.pensioner_id = p.id AND lc.cycle_year = $2
        WHERE p.tenant_id = $1 AND p.status <> 'STOPPED'
        ORDER BY p.name`,
      [this.t, cycleYear],
    );
  }

  pensioner(id: string) {
    return this.db
      .query<{ id: string; status: string; commencement_date: string }>(
        `SELECT id, status, commencement_date::text FROM pensioners WHERE tenant_id = $1 AND id = $2`,
        [this.t, id],
      )
      .then((r) => r[0]);
  }

  private pensionerSelect(cycleYear: number) {
    return `SELECT p.id, p.pensioner_no, p.ppo_no, p.name, p.category, p.status,
              p.basic_pension::text, p.commencement_date::text, p.date_of_birth::text,
              p.bank_account_last4, p.cvp_amount::text, p.cvp_from::text, p.cvp_restored_from::text,
              p.source, p.case_id::text,
              lc.status AS lc_status, lc.received_on::text AS lc_received_on, lc.source AS lc_source,
              (SELECT to_char(max(rm.month), 'YYYY-MM')
                 FROM roll_lines rl
                 JOIN roll_months rm ON rm.id = rl.roll_month_id AND rm.tenant_id = rl.tenant_id
                WHERE rl.tenant_id = p.tenant_id AND rl.pensioner_id = p.id AND rm.status = 'CLOSED') AS last_bill_month`;
  }

  detail(id: string, cycleYear: number): Promise<PensionerDetailRow | undefined> {
    return this.db
      .query<PensionerDetailRow>(
        `${this.pensionerSelect(cycleYear)}
         FROM pensioners p
         LEFT JOIN life_certificates lc
           ON lc.tenant_id = p.tenant_id AND lc.pensioner_id = p.id AND lc.cycle_year = $3
        WHERE p.tenant_id = $1 AND p.id = $2`,
        [this.t, id, cycleYear],
      )
      .then((r) => r[0]);
  }

  lcHistory(pensionerId: string): Promise<LcHistoryRow[]> {
    return this.db.query<LcHistoryRow>(
      `SELECT cycle_year, status, source, received_on::text AS received_on, provider_ref
         FROM life_certificates
        WHERE tenant_id = $1 AND pensioner_id = $2
        ORDER BY cycle_year DESC`,
      [this.t, pensionerId],
    );
  }

  pensionHistory(pensionerId: string): Promise<PensionHistoryRow[]> {
    return this.db.query<PensionHistoryRow>(
      `SELECT to_char(rm.month, 'YYYY-MM') AS month, rm.status AS roll_status,
              rl.gross::text, rl.deductions::text, rl.net::text, rm.bill_no
         FROM roll_lines rl
         JOIN roll_months rm ON rm.id = rl.roll_month_id AND rm.tenant_id = rl.tenant_id
        WHERE rl.tenant_id = $1 AND rl.pensioner_id = $2
        ORDER BY rm.month DESC`,
      [this.t, pensionerId],
    );
  }

  upsertLc(
    pensionerId: string,
    cycleYear: number,
    status: string,
    source: string | null,
    receivedOn: string | null,
    providerRef: string | null,
    by: string,
  ): Promise<string> {
    return this.db
      .query<{ id: string }>(
        `INSERT INTO life_certificates
           (tenant_id, pensioner_id, cycle_year, status, source, received_on, provider_ref, created_by, updated_by)
         VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $8)
         ON CONFLICT (tenant_id, pensioner_id, cycle_year) DO UPDATE
           SET status = EXCLUDED.status, source = EXCLUDED.source, received_on = EXCLUDED.received_on,
               provider_ref = EXCLUDED.provider_ref, updated_by = EXCLUDED.updated_by, version = life_certificates.version + 1
         RETURNING id`,
        [this.t, pensionerId, cycleYear, status, source, receivedOn, providerRef, by],
      )
      .then((r) => r[0]!.id);
  }

  setPayStatus(id: string, status: string, by: string): Promise<boolean> {
    return this.db
      .query(
        `UPDATE pensioners SET status = $3, updated_by = $4, version = version + 1
          WHERE tenant_id = $1 AND id = $2 RETURNING id`,
        [this.t, id, status, by],
      )
      .then((r) => r.length === 1);
  }
}