/** Pensioner register and life certificates (PP-10-1). */
import { z } from "zod";
import { reasonSchema } from "./access-dto.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "common.dateFormat");

export const LC_STATUSES = ["RECEIVED", "PENDING", "EXEMPT"] as const;
export type LcStatus = (typeof LC_STATUSES)[number];

export const LC_SOURCES = ["PROVIDER", "OFFICE", "BANK", "APP", "MOCK"] as const;
export type LcSource = (typeof LC_SOURCES)[number];

export const PENSIONER_PAY_STATUSES = ["ACTIVE", "DETACHED", "SUSPENDED", "STOPPED"] as const;
export type PensionerPayStatus = (typeof PENSIONER_PAY_STATUSES)[number];

export const lcRecordSchema = z
  .object({
    source: z.enum(LC_SOURCES),
    receivedOn: isoDate,
    providerRef: z.string().trim().max(100).nullish(),
    reason: reasonSchema,
  })
  .strict();

export type LcRecordInput = z.infer<typeof lcRecordSchema>;

export const pensionerDetachSchema = z.object({ reason: reasonSchema }).strict();

/** Calendar year of the LC cycle that includes today (due in `lcDueMonth`). */
export function lcCycleYear(lcDueMonth: number, ref = new Date()): number {
  const y = ref.getUTCFullYear();
  const m = ref.getUTCMonth() + 1;
  return m >= lcDueMonth ? y : y - 1;
}

export interface LcCycleRecord {
  cycleYear: number;
  status: LcStatus;
  source: LcSource | null;
  receivedOn: string | null;
  providerRef: string | null;
}

export interface PensionPaymentMonth {
  month: string;
  rollStatus: string;
  gross: string;
  deductions: string;
  net: string;
  billNo: string | null;
}

export type PensionerRecordSource = "CASE" | "MIGRATION" | "DEMO";

export type PensionerListRowKind = "register" | "catalog";

export interface PensionerListItem {
  id: string;
  pensionerNo: string;
  ppoNo: string | null;
  name: string;
  category: string;
  payStatus: PensionerPayStatus;
  basicPension: string;
  commencementDate: string;
  lcCycleYear: number;
  lcStatus: LcStatus;
  lcReceivedOn: string | null;
  lcSource: LcSource | null;
  lastBillMonth: string | null;
  lcExempt: boolean;
  /** Rows from GET /pensioners; catalog rows come from GET /demo/legacy-catalog-preview. */
  rowKind: PensionerListRowKind;
  /** Pensioner origin in DB; null on catalog-only preview rows. */
  source: PensionerRecordSource | null;
}

export interface PensionerDetailView extends Omit<PensionerListItem, "source"> {
  dateOfBirth: string;
  bankAccountLast4: string | null;
  cvpAmount: string;
  cvpFrom: string | null;
  cvpRestoredFrom: string | null;
  source: PensionerRecordSource;
  caseId: string | null;
  lcCycles: LcCycleRecord[];
  pensionHistory: PensionPaymentMonth[];
}

export interface PensionerCatalogPreviewView {
  items: PensionerListItem[];
}

export interface PensionersListView {
  cycleYear: number;
  lcDueMonth: number;
  lcGraceMonths: number | null;
  lcExemptFirstMonths: number | null;
  autoDetach: boolean;
  items: PensionerListItem[];
  counts: {
    active: number;
    detached: number;
    lcReceived: number;
    lcPending: number;
    lcExempt: number;
  };
}