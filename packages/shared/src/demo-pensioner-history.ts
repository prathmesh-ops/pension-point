import type { PensionPaymentMonth } from "./pensioners.js";

const DEMO_HISTORY_LAST_PAID = "2025-10";

/** First N legacy catalog rows show sample payment history in demo/UAT. */
export function demoLegacyShowsPaymentHistory(pensionerNo: string, maxNo = 20): boolean {
  const m = pensionerNo.match(/(\d+)$/);
  if (!m) return false;
  const n = parseInt(m[1]!, 10);
  return n >= 1 && n <= maxNo;
}

export function demoLegacyLastBillMonth(pensionerNo: string): string | null {
  return demoLegacyShowsPaymentHistory(pensionerNo) ? DEMO_HISTORY_LAST_PAID : null;
}

export function syntheticDemoPensionHistory(basic: string, pensionerNo: string): PensionPaymentMonth[] {
  if (!demoLegacyShowsPaymentHistory(pensionerNo)) return [];
  const net = Number(basic).toFixed(2);
  return [
    {
      month: "2025-09",
      rollStatus: "CLOSED",
      gross: net,
      deductions: "0.00",
      net,
      billNo: "TMC-PB-DEMO-2509",
    },
    {
      month: DEMO_HISTORY_LAST_PAID,
      rollStatus: "CLOSED",
      gross: net,
      deductions: "0.00",
      net,
      billNo: "TMC-PB-DEMO-2510",
    },
  ];
}