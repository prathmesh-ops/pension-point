/**
 * Demo data for a tenant that is not live yet (CLAUDE.md §2.11): synthetic legacy pensioners,
 * sample pension cases left at different stages of the configured PENSION_CASE_NEW chain, and
 * the monthly bill (last month closed, this month open). Everything goes through the real
 * services as the tenant's own seeded sample users, so the timeline, numbers, calculations and
 * audit trail are exactly what a real run produces. All names are synthetic.
 */
import { Inject, Injectable } from "@nestjs/common";
import type {
  CaseInput,
  DemoLegacyPensioner,
  EnsureLegacyPensionerResult,
  LegacyPensionerLookupView,
  PensionerCatalogPreviewView,
  PensionerDetailView,
  WorkflowActionInput,
} from "@pp/shared";
import { demoLegacyLastBillMonth, lcCycleYear, syntheticDemoPensionHistory } from "@pp/shared";
import { DEMO_LEGACY_PENSIONER_COUNT, DEMO_LEGACY_PENSIONERS } from "./demo-pensioners.data";
import { DEMO_OPERATIONS } from "./demo-operations.data";
import { AccessService } from "../access/access.service";
import { AuditService } from "../audit/audit.service";
import { conflict, forbidden, notFound } from "../auth/errors";
import { PensionersService } from "../pensioners/pensioners.service";
import { RollService } from "../roll/roll.service";
import type { Principal } from "../auth/ports";
import { CasesService } from "../cases/cases.service";
import { TenantDb } from "../tenancy/tenant-db.service";
import { WorkflowRuntime } from "../workflow/workflow-runtime.service";
import { demoDetails, type DemoExtras } from "./demo-details";

interface Step {
  /** sample user's designation code (resolved to a user with that posting) */
  by: string;
  action: WorkflowActionInput["action"];
  remarks?: string;
  returnTo?: string;
}

interface DemoCase {
  input: Omit<CaseInput, "departmentId"> & { department: string };
  steps: Step[];
  /** Leave case uncalculated (pure DRAFT before verification). */
  skipCalc?: boolean;
  /** full intake facts (story 1.10); employee number and anything beyond the defaults */
  extras?: Partial<DemoExtras>;
}

const FORWARD = (by: string): Step => ({ by, action: "APPROVE" });
const TO_PRE_AUDIT: Step[] = [
  { by: "EST_CLERK", action: "SUBMIT" },
  FORWARD("HOD"),
  FORWARD("PERSONNEL_OFFICER_GAD"),
  FORWARD("DY_COMMISSIONER_GAD"),
  FORWARD("PENSION_AUDITOR"),
];
const TO_FINANCE_APPROVAL: Step[] = [...TO_PRE_AUDIT, FORWARD("MUNICIPAL_AUDIT_OFFICER")];
const CHAIN_TO_SETUP: Step[] = [
  ...TO_FINANCE_APPROVAL,
  FORWARD("CAFO"),
  FORWARD("ADDL_COMMISSIONER"),
];

const pay = (last: number, prev: number) => [
  prev,
  prev,
  prev,
  prev,
  prev,
  last,
  last,
  last,
  last,
  last,
];

/** Synthetic sample cases (names marked synthetic; no real person). */
const DEMO_CASES: DemoCase[] = [
  {
    input: {
      department: "SWM",
      category: "SUPERANNUATION",
      employeeName: "Deepak Haribhau Salvi (synthetic)",
      designationName: "Sanitary Inspector",
      gender: "M",
      dateOfBirth: "1967-03-14",
      dateOfJoining: "1992-06-01",
      eventDate: "2027-03-31",
      lastPay: 68400,
      monthlyPay: pay(68400, 66400),
      commutationPct: 0.4,
      commutationPaymentDate: "2027-05-15",
      bankIfsc: "SBIN0001234",
      bankAccountLast4: "4821",
    },
    steps: [
      { by: "EST_CLERK", action: "SUBMIT" },
      {
        by: "HOD",
        action: "RETURN",
        returnTo: "SERVICE_VERIFICATION",
        remarks:
          "Service book entries for the 2009–2011 posting (Kalwa ward) are not certified. Attach a certified copy and resubmit.",
      },
    ],
  },
  {
    input: {
      department: "GAD",
      category: "FAMILY",
      employeeName: "Sindhu Gajanan Patil (synthetic)",
      designationName: "Peon (late spouse, pensioner)",
      gender: "F",
      dateOfBirth: "1968-11-18",
      dateOfJoining: "1994-04-01",
      eventDate: "2026-11-18",
      lastPay: 45200,
      monthlyPay: pay(45200, 44000),
      deathType: "AFTER_RETIREMENT",
      claimantName: "Sindhu Gajanan Patil (synthetic)",
      bankIfsc: "MAHB0001789",
      bankAccountLast4: "9120",
    },
    steps: [],
  },
  {
    input: {
      department: "ENGG",
      category: "SUPERANNUATION",
      employeeName: "Raju Shivram Bhagat (synthetic)",
      designationName: "Assistant Engineer",
      gender: "M",
      dateOfBirth: "1967-01-20",
      dateOfJoining: "1990-03-12",
      eventDate: "2027-01-31",
      lastPay: 72100,
      monthlyPay: pay(72100, 70000),
      commutationPct: 0.4,
      commutationPaymentDate: "2027-03-20",
      bankIfsc: "MAHB0000456",
      bankAccountLast4: "1937",
    },
    steps: [],
  },
  {
    input: {
      department: "WATER",
      category: "SUPERANNUATION",
      employeeName: "Sachin Vasant Bhoir (synthetic)",
      designationName: "Plumber",
      gender: "M",
      dateOfBirth: "1967-02-02",
      dateOfJoining: "1996-01-05",
      eventDate: "2027-02-28",
      lastPay: 51200,
      monthlyPay: pay(51200, 49600),
      commutationPct: 0.4,
      commutationPaymentDate: "2027-04-15",
      bankIfsc: "BKID0007890",
      bankAccountLast4: "6604",
    },
    steps: [],
  },
  {
    input: {
      department: "HEALTH",
      category: "SUPERANNUATION",
      employeeName: "Ganesh Kashinath Mali (synthetic)",
      designationName: "Sanitary Worker",
      gender: "M",
      dateOfBirth: "1967-02-22",
      dateOfJoining: "1998-02-01",
      eventDate: "2027-02-28",
      lastPay: 39400,
      monthlyPay: pay(39400, 38200),
      commutationPct: null,
      bankIfsc: "SBIN0002211",
      bankAccountLast4: "6619",
    },
    steps: [],
    skipCalc: true,
    extras: { employeeNo: "E-21987", group: "D" },
  },
  {
    input: {
      department: "HEALTH",
      category: "SUPERANNUATION",
      employeeName: "Kavita Ramesh Joshi (synthetic)",
      designationName: "Staff Nurse",
      gender: "F",
      dateOfBirth: "1966-12-14",
      dateOfJoining: "1991-08-19",
      eventDate: "2026-12-31",
      lastPay: 79800,
      monthlyPay: pay(79800, 77500),
      commutationPct: 0.3,
      commutationPaymentDate: "2027-02-10",
      bankIfsc: "HDFC0001122",
      bankAccountLast4: "3390",
    },
    steps: [{ by: "EST_CLERK", action: "SUBMIT" }],
  },
  {
    input: {
      department: "ENGG",
      category: "SUPERANNUATION",
      employeeName: "Rajendra Shankar Pawar (synthetic)",
      designationName: "Assistant Engineer",
      gender: "M",
      dateOfBirth: "1967-01-08",
      dateOfJoining: "1992-06-01",
      eventDate: "2027-01-31",
      lastPay: 76400,
      monthlyPay: pay(76400, 74200),
      commutationPct: 0.4,
      commutationPaymentDate: "2027-03-10",
      bankIfsc: "UBIN0533211",
      bankAccountLast4: "7713",
    },
    steps: [{ by: "EST_CLERK", action: "SUBMIT" }],
  },
  {
    input: {
      department: "FIRE",
      category: "SUPERANNUATION",
      employeeName: "Mohan Bhimrao Kamble (synthetic)",
      designationName: "Sub Officer",
      gender: "M",
      dateOfBirth: "1966-11-25",
      dateOfJoining: "1989-11-02",
      eventDate: "2026-11-30",
      lastPay: 64300,
      monthlyPay: pay(64300, 62400),
      commutationPct: 0.4,
      commutationPaymentDate: "2027-01-10",
      bankIfsc: "CNRB0002345",
      bankAccountLast4: "2208",
    },
    steps: TO_PRE_AUDIT,
  },
  {
    input: {
      department: "EDU",
      category: "RETIRING",
      employeeName: "Jyoti Prakash Mhatre (synthetic)",
      designationName: "Assistant Teacher",
      gender: "F",
      dateOfBirth: "1968-07-11",
      dateOfJoining: "1992-02-17",
      eventDate: "2026-12-15",
      lastPay: 58900,
      monthlyPay: pay(58900, 57100),
      commutationPct: 0.4,
      commutationPaymentDate: "2027-02-05",
      bankIfsc: "SBIN0004567",
      bankAccountLast4: "5562",
    },
    steps: TO_FINANCE_APPROVAL,
  },
  {
    input: {
      department: "ENGG",
      category: "SUPERANNUATION",
      employeeName: "Anil Sadashiv Rane (synthetic)",
      designationName: "Executive Engineer",
      gender: "M",
      dateOfBirth: "1966-10-03",
      dateOfJoining: "1988-09-26",
      eventDate: "2026-10-31",
      lastPay: 83500,
      monthlyPay: pay(83500, 81000),
      commutationPct: 0.4,
      commutationPaymentDate: "2026-12-05",
      bankIfsc: "BARB0THANEX",
      bankAccountLast4: "8045",
    },
    steps: [...CHAIN_TO_SETUP, FORWARD("PENSION_CELL")],
  },
  /**
   * Full-intake showcase cases (story 1.10): old pay commission (5th PC) and 6th PC voluntary
   * retirement with provisional gratuity and HBA recovery.
   */
  {
    input: {
      department: "HEALTH",
      category: "SUPERANNUATION",
      employeeName: "Madhukar G. Salunkhe (synthetic)",
      designationName: "Senior Clerk",
      gender: "M",
      dateOfBirth: "1947-03-11",
      dateOfJoining: "1972-07-01",
      eventDate: "2005-03-31",
      lastPay: 12450,
      monthlyPay: [8125, 8125, 8125, 8125, 8125, 8300, 8300, 8300, 8300, 8300],
      // no commutation: only the 2019 commutation factor table is configured so far
      commutationPct: null,
      bankIfsc: "TJSB0000012",
      bankAccountLast4: "3071",
    },
    steps: [{ by: "EST_CLERK", action: "SUBMIT" }],
    extras: {
      employeeNo: "E-04471",
      payCommission: "5PC",
      levelCode: "5500-175-9000",
      monthBasics: [8125, 8125, 8125, 8125, 8125, 8300, 8300, 8300, 8300, 8300],
      details: {
        pay: {
          payCommissionCode: "5PC",
          levelCode: "5500-175-9000",
          basicPay: 8300,
          dearnessPay: 4150,
          lpcNo: "LPC/2005/4471",
          lpcDate: "2005-03-31",
        },
      },
    },
  },
  {
    input: {
      department: "HEALTH",
      category: "RETIRING",
      employeeName: "Rekha S. Gharat (synthetic)",
      designationName: "Laboratory Assistant",
      gender: "F",
      dateOfBirth: "1963-02-14",
      dateOfJoining: "1990-06-18",
      eventDate: "2015-09-30",
      lastPay: 19070,
      monthlyPay: null,
      // no commutation: only the 2019 commutation factor table is configured so far
      commutationPct: null,
      bankIfsc: "MAHB0000981",
      bankAccountLast4: "5528",
    },
    steps: [{ by: "EST_CLERK", action: "SUBMIT" }],
    extras: {
      employeeNo: "E-15530",
      payCommission: "6PC",
      gradePay: 4200,
      levelCode: "PB-2/4200",
      monthBasics: [14420, 14420, 14420, 14420, 14420, 14420, 14870, 14870, 14870, 14870],
      details: {
        pay: {
          payCommissionCode: "6PC",
          levelCode: "PB-2/4200",
          basicPay: 14870,
          gradePay: 4200,
          lpcNo: "LPC/2015/5530",
          lpcDate: "2015-09-30",
          notionalIncrementDate: null,
        },
        gratuity: {
          provisionalPaidAmount: 150000,
          provisionalOrderNo: "PG/2015/118",
          provisionalVoucherNo: "V-7781",
          provisionalPaidOn: "2015-10-20",
        },
        recoveries: [
          {
            type: "HBA",
            fromSource: "GRATUITY",
            sanctionAmount: 300000,
            fromDate: "2008-04-01",
            toDate: "2018-03-31",
            instalmentsTotal: 120,
            instalmentsPaid: 90,
            instalmentAmount: 2500,
            balanceAmount: 75000,
            orderRef: "HBA/2008/44",
          },
        ],
      },
    },
  },
];

/** Employee number and intake facts of a demo case (synthetic numbering). */
function demoExtras(dc: DemoCase, i: number): DemoExtras {
  return { employeeNo: `E-${String(30101 + i)}`, ...dc.extras };
}

function prevMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

@Injectable()
export class DemoService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AccessService) private readonly access: AccessService,
    @Inject(CasesService) private readonly cases: CasesService,
    @Inject(RollService) private readonly roll: RollService,
    @Inject(WorkflowRuntime) private readonly wf: WorkflowRuntime,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PensionersService) private readonly pensioners: PensionersService,
  ) {}

  async status() {
    const t = this.db.tenantId;
    const [c] = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM cases WHERE tenant_id = $1 AND source = 'DEMO'`,
      [t],
    );
    const [p] = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM pensioners WHERE tenant_id = $1 AND source = 'DEMO'`,
      [t],
    );
    const [lc] = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM life_certificates WHERE tenant_id = $1`,
      [t],
    );
    const [emp] = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM employees WHERE tenant_id = $1`,
      [t],
    );
    const [grv] = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM grievances WHERE tenant_id = $1`,
      [t],
    );
    const [notif] = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM notification_logs WHERE tenant_id = $1`,
      [t],
    );
    const legacyLoaded = await this.countLegacyPensioners();
    return {
      demoCases: Number(c?.n ?? 0),
      demoPensioners: Number(p?.n ?? 0),
      demoLcRows: Number(lc?.n ?? 0),
      demoEmployees: Number(emp?.n ?? 0),
      demoGrievances: Number(grv?.n ?? 0),
      demoNotifications: Number(notif?.n ?? 0),
      demoLegacyLoaded: legacyLoaded,
      demoLegacyCatalog: DEMO_LEGACY_PENSIONER_COUNT,
    };
  }

  private async countLegacyPensioners(): Promise<number> {
    const t = this.db.tenantId;
    const [row] = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM pensioners WHERE tenant_id = $1 AND pensioner_no LIKE 'LEGACY/%'`,
      [t],
    );
    return Number(row?.n ?? 0);
  }

  private async legacyPensionerNumbers(): Promise<Set<string>> {
    const t = this.db.tenantId;
    const rows = await this.db.query<{ pensioner_no: string }>(
      `SELECT pensioner_no FROM pensioners WHERE tenant_id = $1 AND pensioner_no LIKE 'LEGACY/%'`,
      [t],
    );
    return new Set(rows.map((r) => r.pensioner_no));
  }

  /** JSON catalog rows not yet inserted — merged in the pensioners list on SETUP/UAT. */
  async legacyCatalogPreview(tenantStatus: string): Promise<PensionerCatalogPreviewView> {
    if (tenantStatus === "LIVE") return { items: [] };
    const cyc = await this.db.query<{ lc_due_month: number }>(
      `SELECT lc_due_month FROM cycle_settings WHERE tenant_id = $1`,
      [this.db.tenantId],
    );
    const cycleYear = lcCycleYear(cyc[0]?.lc_due_month ?? 11);
    const loaded = await this.legacyPensionerNumbers();
    const items = DEMO_LEGACY_PENSIONERS.filter((p) => !loaded.has(p.pensionerNo)).map((p) => ({
      id: `catalog:${p.pensionerNo}`,
      pensionerNo: p.pensionerNo,
      ppoNo: p.pensionerNo,
      name: p.name,
      category: p.category,
      payStatus: (p.payStatus ?? "ACTIVE") as "ACTIVE" | "DETACHED",
      basicPension: String(p.basic),
      commencementDate: p.commencementDate,
      lcCycleYear: cycleYear,
      lcStatus: "PENDING" as const,
      lcReceivedOn: null,
      lcSource: null,
      lastBillMonth: demoLegacyLastBillMonth(p.pensionerNo),
      lcExempt: false,
      rowKind: "catalog" as const,
      source: null,
    }));
    return { items };
  }

  async legacyPensionerLookup(
    tenantStatus: string,
    pensionerNo: string,
  ): Promise<LegacyPensionerLookupView> {
    if (tenantStatus === "LIVE") throw forbidden("demo.tenantLive");
    const entry = DEMO_LEGACY_PENSIONERS.find((p) => p.pensionerNo === pensionerNo);
    if (!entry) throw notFound("pensioner.notFound");
    const t = this.db.tenantId;
    const existing = await this.db.query<{ id: string }>(
      `SELECT id FROM pensioners WHERE tenant_id = $1 AND pensioner_no = $2`,
      [t, pensionerNo],
    );
    if (existing[0]) {
      const detail = await this.pensioners.get(existing[0].id);
      return { inRegister: true, registerId: existing[0].id, detail };
    }
    return {
      inRegister: false,
      registerId: null,
      detail: await this.catalogDetailFromJson(entry),
    };
  }

  async ensureLegacyPensioner(
    tenantStatus: string,
    by: string,
    pensionerNo: string,
  ): Promise<EnsureLegacyPensionerResult> {
    if (tenantStatus === "LIVE") throw forbidden("demo.tenantLive");
    const entry = DEMO_LEGACY_PENSIONERS.find((p) => p.pensionerNo === pensionerNo);
    if (!entry) throw notFound("pensioner.notFound");
    const t = this.db.tenantId;
    const existing = await this.db.query<{ id: string }>(
      `SELECT id FROM pensioners WHERE tenant_id = $1 AND pensioner_no = $2`,
      [t, pensionerNo],
    );
    let created = false;
    let registerId: string;
    if (existing[0]) {
      registerId = existing[0].id;
    } else {
      const inserted = await this.insertOneLegacy(entry, by);
      if (!inserted) {
        const again = await this.db.query<{ id: string }>(
          `SELECT id FROM pensioners WHERE tenant_id = $1 AND pensioner_no = $2`,
          [t, pensionerNo],
        );
        if (!again[0]) throw conflict("demo.pensionerInsertFailed");
        registerId = again[0].id;
      } else {
        registerId = inserted;
        created = true;
        await this.seedDemoLcForPensioner(registerId, by);
      }
    }
    await this.seedDemoPaymentLinesIfEligible(pensionerNo, registerId, entry.basic, by);
    try {
      await this.roll.syncPensionerIntoPrepareRolls(entry.commencementDate, by);
    } catch {
      /* register row is valid; open-month roll can be regenerated later */
    }
    if (created) {
      await this.audit.record({
        action: "demo.legacyPensionerEnsured",
        entityType: "pensioner",
        entityId: registerId,
        after: { pensionerNo, created: true },
      });
    }
    return { id: registerId, created };
  }

  private async catalogDetailFromJson(entry: DemoLegacyPensioner): Promise<PensionerDetailView> {
    const cyc = await this.db.query<{ lc_due_month: number }>(
      `SELECT lc_due_month FROM cycle_settings WHERE tenant_id = $1`,
      [this.db.tenantId],
    );
    const cycleYear = lcCycleYear(cyc[0]?.lc_due_month ?? 11);
    const pay = entry.payStatus ?? "ACTIVE";
    return {
      id: `catalog:${entry.pensionerNo}`,
      pensionerNo: entry.pensionerNo,
      ppoNo: entry.pensionerNo,
      name: entry.name,
      category: entry.category,
      payStatus: pay,
      basicPension: String(entry.basic),
      commencementDate: entry.commencementDate,
      dateOfBirth: entry.dob,
      bankAccountLast4: entry.bankAccountLast4 ?? null,
      cvpAmount: String(entry.cvpAmount ?? 0),
      cvpFrom: entry.cvpFrom ?? null,
      cvpRestoredFrom: entry.cvpRestoredFrom ?? null,
      source: "DEMO",
      caseId: null,
      rowKind: "catalog",
      lcCycleYear: cycleYear,
      lcStatus: "PENDING",
      lcReceivedOn: null,
      lcSource: null,
      lastBillMonth: demoLegacyLastBillMonth(entry.pensionerNo),
      lcExempt: false,
      lcCycles: [],
      pensionHistory: syntheticDemoPensionHistory(String(entry.basic), entry.pensionerNo),
    };
  }

  /**
   * Newly ensured catalog rows: prior-cycle LC only so staff can record the current cycle in UI.
   */
  private async seedDemoPaymentLinesIfEligible(
    pensionerNo: string,
    pensionerId: string,
    basic: number,
    by: string,
  ) {
    const lastBill = demoLegacyLastBillMonth(pensionerNo);
    if (!lastBill) return;
    const t = this.db.tenantId;
    const months = [
      { label: "2025-09", bill: "TMC-PB-DEMO-2509" },
      { label: lastBill, bill: "TMC-PB-DEMO-2510" },
    ];
    const net = basic.toFixed(2);
    for (const m of months) {
      let roll = await this.db.query<{ id: string }>(
        `SELECT id FROM roll_months WHERE tenant_id = $1 AND month = $2::date`,
        [t, `${m.label}-01`],
      );
      let rollId = roll[0]?.id;
      if (!rollId) {
        roll = await this.db.query<{ id: string }>(
          `INSERT INTO roll_months (tenant_id, month, status, bill_no, pensioner_count, gross, deductions, net, closed_at, created_by, updated_by)
           VALUES ($1, $2::date, 'CLOSED', $3, 0, 0, 0, 0, now(), $4, $4)
           RETURNING id`,
          [t, `${m.label}-01`, m.bill, by],
        );
        rollId = roll[0]?.id;
      }
      if (!rollId) continue;
      const line = await this.db.query(
        `SELECT 1 FROM roll_lines WHERE tenant_id = $1 AND roll_month_id = $2 AND pensioner_id = $3`,
        [t, rollId, pensionerId],
      );
      if (line.length) continue;
      const components = JSON.stringify({ full_basic: net, net });
      await this.db.query(
        `INSERT INTO roll_lines (tenant_id, roll_month_id, pensioner_id, components, gross, deductions, net)
         VALUES ($1, $2, $3, $4::jsonb, $5, 0, $5)
         ON CONFLICT (roll_month_id, pensioner_id) DO NOTHING`,
        [t, rollId, pensionerId, components, net],
      );
    }
  }

  private async seedDemoLcForPensioner(pensionerId: string, by: string) {
    const t = this.db.tenantId;
    const cyc = await this.db.query<{ lc_due_month: number }>(
      `SELECT lc_due_month FROM cycle_settings WHERE tenant_id = $1`,
      [t],
    );
    const py = lcCycleYear(cyc[0]?.lc_due_month ?? 11) - 1;
    await this.db.query(
      `INSERT INTO life_certificates
         (tenant_id, pensioner_id, cycle_year, status, source, received_on, created_by, updated_by)
       VALUES ($1, $2, $3, 'RECEIVED', 'OFFICE', $4::date, $5, $5)
       ON CONFLICT (tenant_id, pensioner_id, cycle_year) DO NOTHING`,
      [t, pensionerId, py, `${py}-11-18`, by],
    );
  }

  /** Sample LC rows and one held pensioner for demo legacy registers (idempotent per cycle). */
  private async seedDemoLc(by: string) {
    const t = this.db.tenantId;
    const cyc = await this.db.query<{ lc_due_month: number }>(
      `SELECT lc_due_month FROM cycle_settings WHERE tenant_id = $1`,
      [t],
    );
    const due = cyc[0]?.lc_due_month ?? 11;
    const cy = lcCycleYear(due);
    const py = cy - 1;
    const rows = await this.db.query<{ id: string; pensioner_no: string }>(
      `SELECT id, pensioner_no FROM pensioners WHERE tenant_id = $1 AND source = 'DEMO' ORDER BY pensioner_no`,
      [t],
    );
    const keepPending = Math.min(3, Math.max(1, Math.floor(rows.length / 8)));
    const receiveCut = Math.max(0, rows.length - keepPending);
    let i = 0;
    for (const r of rows) {
      i++;
      await this.db.query(
        `INSERT INTO life_certificates
           (tenant_id, pensioner_id, cycle_year, status, source, received_on, created_by, updated_by)
         VALUES ($1, $2, $3, 'RECEIVED', 'OFFICE', $4::date, $5, $5)
         ON CONFLICT (tenant_id, pensioner_id, cycle_year) DO NOTHING`,
        [t, r.id, py, `${py}-11-18`, by],
      );
      if (i <= receiveCut && i % 4 === 0) {
        await this.db.query(
          `INSERT INTO life_certificates
             (tenant_id, pensioner_id, cycle_year, status, source, received_on, created_by, updated_by)
           VALUES ($1, $2, $3, 'RECEIVED', 'BANK', $4::date, $5, $5)
           ON CONFLICT (tenant_id, pensioner_id, cycle_year) DO NOTHING`,
          [t, r.id, cy, `${cy}-11-05`, by],
        );
      } else if (i <= receiveCut) {
        await this.db.query(
          `INSERT INTO life_certificates
             (tenant_id, pensioner_id, cycle_year, status, source, received_on, provider_ref, created_by, updated_by)
           VALUES ($1, $2, $3, 'RECEIVED', 'PROVIDER', $4::date, $5, $6, $6)
           ON CONFLICT (tenant_id, pensioner_id, cycle_year) DO NOTHING`,
          [t, r.id, cy, `${cy}-10-02`, `JP-DEMO-${String(i).padStart(3, "0")}`, by],
        );
      }
    }
  }

  /** Backfill LC sample data when demo pensioners exist but no LC rows yet. */
  async seedLc(tenantStatus: string, by: string) {
    if (tenantStatus === "LIVE") throw forbidden("demo.tenantLive");
    const t = this.db.tenantId;
    const demoRows = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM pensioners WHERE tenant_id = $1 AND source = 'DEMO'`,
      [t],
    );
    const demoCount = Number(demoRows[0]?.n ?? 0);
    if (demoCount === 0) throw conflict("demo.noPensioners");
    const lcRows = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM life_certificates WHERE tenant_id = $1`,
      [t],
    );
    if (Number(lcRows[0]?.n ?? 0) > 0) throw conflict("demo.lcAlreadySeeded");
    await this.seedDemoLc(by);
    await this.audit.record({
      action: "demo.lcSeeded",
      entityType: "tenant",
      entityId: t,
      after: { pensioners: demoCount },
    });
    return { ok: true as const, pensioners: demoCount };
  }

  /** Legacy synthetic pensioners only (no cases or rolls). For empty /pensioners in SETUP/UAT. */
  async seedPensionersOnly(tenantStatus: string, by: string) {
    if (tenantStatus === "LIVE") throw forbidden("demo.tenantLive");
    const t = this.db.tenantId;
    const added = await this.insertLegacyPensioners(by);
    const legacyLoaded = await this.countLegacyPensioners();
    if (added === 0 && legacyLoaded >= DEMO_LEGACY_PENSIONER_COUNT) {
      throw conflict("demo.pensionersExist");
    }
    for (const entry of DEMO_LEGACY_PENSIONERS) {
      const row = await this.db.query<{ id: string }>(
        `SELECT id FROM pensioners WHERE tenant_id = $1 AND pensioner_no = $2`,
        [t, entry.pensionerNo],
      );
      if (row[0]) {
        await this.seedDemoPaymentLinesIfEligible(entry.pensionerNo, row[0].id, entry.basic, by);
      }
    }
    await this.seedDemoLc(by);
    const total = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM pensioners WHERE tenant_id = $1 AND source = 'DEMO'`,
      [t],
    );
    await this.audit.record({
      action: "demo.pensionersSeeded",
      entityType: "tenant",
      entityId: t,
      after: {
        added,
        legacyLoaded,
        total: Number(total[0]?.n ?? 0),
        catalog: DEMO_LEGACY_PENSIONER_COUNT,
      },
    });
    return {
      ok: true as const,
      added,
      legacyLoaded,
      total: Number(total[0]?.n ?? 0),
      catalog: DEMO_LEGACY_PENSIONER_COUNT,
    };
  }

  private async insertOneLegacy(entry: DemoLegacyPensioner, by: string): Promise<string | null> {
    const t = this.db.tenantId;
    const status = entry.payStatus ?? "ACTIVE";
    const r = await this.db.query<{ id: string }>(
      `INSERT INTO pensioners (tenant_id, pensioner_no, ppo_no, name, date_of_birth, category, status, basic_pension,
              cvp_amount, cvp_from, cvp_restored_from, commencement_date, bank_account_last4, source, created_by, updated_by)
       VALUES ($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'DEMO',$13,$13)
       ON CONFLICT (tenant_id, pensioner_no) DO NOTHING
       RETURNING id`,
      [
        t,
        entry.pensionerNo,
        entry.name,
        entry.dob,
        entry.category,
        status,
        entry.basic,
        entry.cvpAmount ?? 0,
        entry.cvpFrom ?? null,
        entry.cvpRestoredFrom ?? null,
        entry.commencementDate,
        entry.bankAccountLast4 ?? null,
        by,
      ],
    );
    return r[0]?.id ?? null;
  }

  private async insertLegacyPensioners(by: string): Promise<number> {
    let added = 0;
    for (const l of DEMO_LEGACY_PENSIONERS) {
      const id = await this.insertOneLegacy(l, by);
      if (id) added += 1;
    }
    return added;
  }

  /** Principal of the first active sample user holding a posting with this designation code. */
  private async principalFor(designation: string): Promise<Principal> {
    const rows = await this.db.query<{ id: string; username: string }>(
      `SELECT u.id, u.username FROM users u
         JOIN postings p ON p.user_id = u.id AND p.tenant_id = u.tenant_id
         JOIN designations d ON d.id = p.designation_id AND d.tenant_id = p.tenant_id
        WHERE u.tenant_id = $1 AND u.status = 'ACTIVE' AND d.code = $2 AND p.to_date IS NULL
        ORDER BY u.username LIMIT 1`,
      [this.db.tenantId, designation],
    );
    const u = rows[0];
    if (!u) throw conflict("demo.noSampleUser");
    const snap = await this.access.snapshot(u.id);
    return {
      userId: u.id,
      tenantId: this.db.tenantId,
      sessionId: "demo",
      username: u.username,
      postingIds: [...snap.activePostingIds],
      permissions: [...snap.permissions],
      mfaVerified: true,
      mustChangePassword: false,
      access: snap,
    };
  }

  /**
   * Loads the demo set once. Refused for a LIVE tenant and when demo cases already exist.
   * Needs the tenant's sample users (seeded with SEED_DEV_PASSWORD) and published workflows.
   */
  async load(tenantStatus: string, by: string) {
    if (tenantStatus === "LIVE") throw forbidden("demo.tenantLive");
    const t = this.db.tenantId;
    const existing = await this.db.query(
      `SELECT 1 FROM cases WHERE tenant_id = $1 AND source = 'DEMO' LIMIT 1`,
      [t],
    );
    if (existing.length) throw conflict("demo.alreadyLoaded");
    const people = new Map<string, Principal>();
    const as = async (designation: string) => {
      let p = people.get(designation);
      if (!p) {
        p = await this.principalFor(designation);
        people.set(designation, p);
      }
      return p;
    };

    await this.insertLegacyPensioners(by);
    await this.seedDemoLc(by);
    await this.insertDemoOperations(by);

    // 2. Last month's bill, run end to end and closed, so this month has something to compare with.
    const thisMonth = this.wf.today().slice(0, 7);
    const lastMonth = prevMonth(thisMonth);
    await this.runMonth(lastMonth, as);

    // 3. Sample cases left at different stages.
    const departments = await this.db.query<{ id: string; code: string }>(
      `SELECT id, code FROM departments WHERE tenant_id = $1`,
      [t],
    );
    const created: { caseNo: string; stage: string | null }[] = [];
    for (const dc of DEMO_CASES) {
      const dept = departments.find((d) => d.code === dc.input.department);
      if (!dept) continue;
      const { department, ...rest } = dc.input;
      void department;
      const clerk = await as("EST_CLERK");
      const extras = demoExtras(dc, created.length);
      const { id, caseNo } = await this.cases.create(
        clerk,
        {
          ...rest,
          employeeNo: extras.employeeNo,
          departmentId: dept.id,
          details: demoDetails(dc.input, extras),
        },
        "DEMO",
      );
      let view = dc.skipCalc
        ? await this.cases.get(clerk, id)
        : await this.cases.calculate(clerk, id);
      for (const s of dc.steps) {
        const p = await as(s.by);
        view = await this.cases.get(p, id);
        const checklist = Object.fromEntries(
          (view.workflow?.currentStage?.checklist ?? []).map((c) => [c.key, true]),
        );
        const returnTargets = view.workflow?.currentStage?.returnTargets ?? [];
        const returnTo =
          s.action === "RETURN"
            ? returnTargets.some((rt) => rt.key === s.returnTo)
              ? s.returnTo
              : (returnTargets[0]?.key ?? s.returnTo ?? null)
            : (s.returnTo ?? null);
        view = await this.cases.act(p, id, {
          action: s.action,
          version: view.workflow!.version,
          checklist,
          remarks: s.remarks ?? null,
          returnTo,
        });
      }
      created.push({ caseNo, stage: view.workflow?.currentStage?.name.en ?? view.case.status });
    }

    // 4. This month's roll, open at the first stage (includes the case that just became a pensioner).
    const cell = await as("PENSION_CELL");
    await this.roll.open(cell, thisMonth);

    await this.audit.record({
      action: "demo.loaded",
      entityType: "tenant",
      entityId: t,
      after: {
        cases: created.length,
        pensioners: DEMO_LEGACY_PENSIONER_COUNT,
        months: [lastMonth, thisMonth],
      },
    });
    return {
      cases: created,
      pensioners: DEMO_LEGACY_PENSIONER_COUNT,
      months: [lastMonth, thisMonth],
    };
  }

  /** Runs one month through every stage of MONTHLY_BILL, recording the treasury as paid. */
  /**
   * Story 1.10 top-up for a tenant whose demo set was loaded before the full intake existed:
   * attaches intake details to the existing sample cases and adds the full-intake showcase
   * cases that are missing. Idempotent; refused for a LIVE tenant.
   */
  async loadIntake(tenantStatus: string) {
    if (tenantStatus === "LIVE") throw forbidden("demo.tenantLive");
    const t = this.db.tenantId;
    const rows = await this.db.query<{ id: string; employee_name: string; has: boolean }>(
      `SELECT c.id, c.employee_name,
              EXISTS (SELECT 1 FROM case_profile p WHERE p.tenant_id = c.tenant_id AND p.case_id = c.id) AS has
         FROM cases c WHERE c.tenant_id = $1 AND c.source = 'DEMO'`,
      [t],
    );
    const clerk = await this.principalFor("EST_CLERK");
    const departments = await this.db.query<{ id: string; code: string }>(
      `SELECT id, code FROM departments WHERE tenant_id = $1`,
      [t],
    );
    let updated = 0;
    const added: string[] = [];
    for (const [i, dc] of DEMO_CASES.entries()) {
      const extras = demoExtras(dc, i);
      const existing = rows.find((r) => r.employee_name === dc.input.employeeName);
      if (existing) {
        if (!existing.has) {
          await this.cases.backfillDemoDetails(
            clerk,
            existing.id,
            extras.employeeNo,
            demoDetails(dc.input, extras),
          );
          updated++;
        }
        continue;
      }
      if (dc.steps.length > 0) continue; // staged cases only come with a full load
      const dept = departments.find((d) => d.code === dc.input.department);
      if (!dept) continue;
      const { department, ...rest } = dc.input;
      void department;
      const { id, caseNo } = await this.cases.create(
        clerk,
        {
          ...rest,
          employeeNo: extras.employeeNo,
          departmentId: dept.id,
          details: demoDetails(dc.input, extras),
        },
        "DEMO",
      );
      await this.cases.calculate(clerk, id);
      added.push(caseNo);
    }
    await this.audit.record({
      action: "demo.intake_loaded",
      entityType: "tenant",
      entityId: t,
      after: { updated, added },
    });
    return { updated, added };
  }

  /**
   * Non-LIVE demo refresh: loads everything when empty, or tops up new screenshot demo cases,
   * updates seeded TMC clerk/HOD postings to cross-department scope, withdraws superseded
   * earlier draft demo cases, and seeds operations + LC samples idempotently.
   */
  async refresh(tenantStatus: string, by: string) {
    if (tenantStatus === "LIVE") throw forbidden("demo.tenantLive");
    const t = this.db.tenantId;

    // Ensure seeded TMC clerk & HOD demo users can work across all seeded departments.
    await this.db.query(
      `UPDATE users SET name = 'Snehal Gaikwad (synthetic)', updated_at = now()
        WHERE tenant_id = $1 AND username = 'tmc.clerk.health'`,
      [t],
    );
    await this.db.query(
      `UPDATE users SET name = 'Anil Deshpande (synthetic)', updated_at = now()
        WHERE tenant_id = $1 AND username = 'tmc.hod.health'`,
      [t],
    );
    await this.db.query(
      `UPDATE postings p SET scope_type = 'ALL', scope_ids = '{}'
         FROM users u
        WHERE p.tenant_id = $1 AND u.tenant_id = p.tenant_id AND p.user_id = u.id
          AND u.username IN ('tmc.clerk.health', 'tmc.hod.health') AND p.to_date IS NULL`,
      [t],
    );

    const existingCases = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM cases WHERE tenant_id = $1 AND source = 'DEMO'`,
      [t],
    );
    if (Number(existingCases[0]?.n ?? 0) === 0) {
      return this.load(tenantStatus, by);
    }

    const people = new Map<string, Principal>();
    const as = async (designation: string) => {
      let p = people.get(designation);
      if (!p) {
        p = await this.principalFor(designation);
        people.set(designation, p);
      }
      return p;
    };

    await this.insertLegacyPensioners(by);
    await this.seedDemoLc(by);
    const ops = await this.insertDemoOperations(by);

    const keepNames = new Set(DEMO_CASES.map((d) => d.input.employeeName));
    const oldOpen = await this.db.query<{ id: string; employee_name: string }>(
      `SELECT id, employee_name FROM cases
        WHERE tenant_id = $1 AND source = 'DEMO' AND status IN ('DRAFT', 'RETURNED')`,
      [t],
    );
    const clerk = await as("EST_CLERK");
    let withdrawn = 0;
    for (const old of oldOpen) {
      if (keepNames.has(old.employee_name)) continue;
      try {
        const view = await this.cases.get(clerk, old.id);
        if (view.workflow?.availableActions.includes("WITHDRAW")) {
          await this.cases.act(clerk, old.id, {
            action: "WITHDRAW",
            version: view.workflow.version,
            remarks: "Superseded by refreshed demo queue",
          });
          withdrawn += 1;
        }
      } catch {
        /* already moved or withdrawn */
      }
    }

    const existingNames = new Set(
      (
        await this.db.query<{ employee_name: string }>(
          `SELECT employee_name FROM cases WHERE tenant_id = $1 AND source = 'DEMO'`,
          [t],
        )
      ).map((r) => r.employee_name),
    );
    const departments = await this.db.query<{ id: string; code: string }>(
      `SELECT id, code FROM departments WHERE tenant_id = $1`,
      [t],
    );
    const added: string[] = [];
    for (const [idx, dc] of DEMO_CASES.entries()) {
      if (existingNames.has(dc.input.employeeName)) continue;
      const dept = departments.find((d) => d.code === dc.input.department);
      if (!dept) continue;
      const { department, ...rest } = dc.input;
      void department;
      const extras = demoExtras(dc, idx);
      const { id, caseNo } = await this.cases.create(
        clerk,
        {
          ...rest,
          employeeNo: extras.employeeNo,
          departmentId: dept.id,
          details: demoDetails(dc.input, extras),
        },
        "DEMO",
      );
      let view = dc.skipCalc
        ? await this.cases.get(clerk, id)
        : await this.cases.calculate(clerk, id);
      for (const s of dc.steps) {
        const p = await as(s.by);
        view = await this.cases.get(p, id);
        const checklist = Object.fromEntries(
          (view.workflow?.currentStage?.checklist ?? []).map((c) => [c.key, true]),
        );
        const returnTargets = view.workflow?.currentStage?.returnTargets ?? [];
        const returnTo =
          s.action === "RETURN"
            ? returnTargets.some((rt) => rt.key === s.returnTo)
              ? s.returnTo
              : (returnTargets[0]?.key ?? s.returnTo ?? null)
            : (s.returnTo ?? null);
        await this.cases.act(p, id, {
          action: s.action,
          version: view.workflow!.version,
          checklist,
          remarks: s.remarks ?? null,
          returnTo,
        });
      }
      added.push(caseNo);
    }

    await this.audit.record({
      action: "demo.refreshed",
      entityType: "tenant",
      entityId: t,
      after: { added, withdrawn, ...ops },
    });
    return { refreshed: true, added, withdrawn, ...ops };
  }

  /** Idempotently loads demo employees, grievances, and notification logs (non-LIVE). */
  async seedOperations(tenantStatus: string, by: string) {
    if (tenantStatus === "LIVE") throw forbidden("demo.tenantLive");
    const counts = await this.insertDemoOperations(by);
    await this.audit.record({
      action: "demo.operations_seeded",
      entityType: "tenant",
      entityId: this.db.tenantId,
      after: counts,
    });
    return counts;
  }

  private async insertDemoOperations(by: string) {
    const t = this.db.tenantId;
    const departments = await this.db.query<{ id: string; code: string }>(
      `SELECT id, code FROM departments WHERE tenant_id = $1 ORDER BY code`,
      [t],
    );
    const deptByCode = new Map(departments.map((d) => [d.code, d.id]));
    const fallbackDept = departments[0]?.id;
    let employees = 0;
    if (fallbackDept) {
      for (const e of DEMO_OPERATIONS.employees) {
        const deptId = deptByCode.get(e.departmentCode) ?? fallbackDept;
        const rows = await this.db.query<{ id: string }>(
          `INSERT INTO employees
             (tenant_id, employee_code, name, designation_name, department_id,
              date_of_birth, date_of_joining, expected_retirement_date, pay_commission, last_pay, scheme, source, created_by, updated_by)
           VALUES ($1,$2,$3,$4,$5,$6::date,$7::date,$8::date,$9,$10,$11,'DEMO',$12,$12)
           ON CONFLICT (tenant_id, employee_code) DO NOTHING
           RETURNING id`,
          [
            t,
            e.employeeCode,
            e.name,
            e.designationName,
            deptId,
            e.dateOfBirth,
            e.dateOfJoining,
            e.expectedRetirementDate,
            e.payCommission,
            e.lastPay,
            e.scheme,
            by,
          ],
        );
        if (rows.length > 0) employees += 1;
      }
    }

    let grievances = 0;
    for (const g of DEMO_OPERATIONS.grievances) {
      const rows = await this.db.query<{ id: string }>(
        `INSERT INTO grievances
           (tenant_id, request_no, pensioner_no, pensioner_name, category, channel, status,
            target_date, received_at, resolved_at, tone_flag, notes, resolution_note, source, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::date, now() - ($9 || ' days')::interval,
                 CASE WHEN $7 = 'RESOLVED' THEN now() - '1 day'::interval ELSE NULL END,
                 $10,$11,$12,'DEMO',$13,$13)
         ON CONFLICT (tenant_id, request_no) DO NOTHING
         RETURNING id`,
        [
          t,
          g.requestNo,
          g.pensionerNo ?? null,
          g.pensionerName,
          g.category,
          g.channel,
          g.status,
          g.targetDate,
          String(g.receivedDaysAgo),
          g.toneFlag ?? null,
          g.notes,
          g.resolutionNote ?? null,
          by,
        ],
      );
      if (rows.length > 0) grievances += 1;
    }

    const existingNotif = await this.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM notification_logs WHERE tenant_id = $1`,
      [t],
    );
    let notifications = 0;
    if ((existingNotif[0]?.n ?? 0) === 0) {
      for (const n of DEMO_OPERATIONS.notifications) {
        await this.db.query(
          `INSERT INTO notification_logs
             (tenant_id, channel, recipient_name, recipient_masked, template_key,
              category, message_preview, status, sent_at, source, created_by, updated_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now() - ($9 || ' hours')::interval, 'DEMO', $10, $10)`,
          [
            t,
            n.channel,
            n.recipientName,
            n.recipientMasked,
            n.templateKey,
            n.category,
            n.messagePreview,
            n.status,
            String(n.hoursAgo),
            by,
          ],
        );
        notifications += 1;
      }
    }
    return { employees, grievances, notifications };
  }

  private async runMonth(month: string, as: (d: string) => Promise<Principal>) {
    const cell = await as("PENSION_CELL");
    let v = await this.roll.open(cell, month);
    for (let guard = 0; guard < 12 && v.workflow && v.workflow.status !== "APPROVED"; guard++) {
      const stage = v.workflow.currentStage!;
      const id = v.month.id;
      if (stage.system) {
        v = await this.roll.treasury(
          cell,
          id,
          "PAID",
          "Demo: paid by treasury",
          v.workflow.version,
        );
        continue;
      }
      const designation =
        stage.assignee.type === "DESIGNATION" ? stage.assignee.designations[0]! : "PENSION_CELL";
      const p = await as(designation);
      const checklist = Object.fromEntries(stage.checklist.map((c) => [c.key, true]));
      v = await this.roll.act(p, id, { action: "APPROVE", version: v.workflow.version, checklist });
    }
  }
}
