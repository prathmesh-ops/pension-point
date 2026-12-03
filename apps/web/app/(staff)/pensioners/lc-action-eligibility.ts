import type { PensionerDetailView, PensionerListItem } from "@pp/shared";

/** Demo / catalog rows stay actionable for LC and hold workflows in SETUP & UAT. */
export function canRecordLcForRow(row: PensionerListItem | PensionerDetailView): boolean {
  if (row.lcStatus === "RECEIVED") return false;
  if (row.rowKind === "catalog") return true;
  if (row.source === "DEMO") return true;
  return true;
}

export function canHoldPensionForRow(row: PensionerListItem | PensionerDetailView): boolean {
  if (row.rowKind === "catalog") return row.payStatus === "ACTIVE";
  return row.payStatus === "ACTIVE";
}