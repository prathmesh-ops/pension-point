"use client";

import {
  DataTable,
  DateText,
  Money,
  PageHeader,
  StatusChip,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { ClerkIntakeActions } from "../../../components/clerk-intake-cta";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useResource } from "../../../lib/use-api";
import { slaTone } from "../../../components/workflow/workflow-view";

export interface CaseItem {
  id: string;
  caseNo: string;
  employeeName: string;
  departmentName: string;
  category: string;
  status: string;
  eventDate: string;
  stageName: string | null;
  pendingFromStageName?: string | null;
  slaDueAt: string | null;
  sla: "NONE" | "PAUSED" | "ON_TRACK" | "DUE_SOON" | "OVERDUE";
  calc: { basic_pension: string | null; gratuity: string | null } | null;
  orders: { ppo_no?: string };
}

export const CASE_TONE: Record<string, StatusTone> = {
  DRAFT: "draft",
  UNDER_REVIEW: "in-progress",
  RETURNED: "returned",
  ON_HOLD: "held",
  WITHDRAWN: "draft",
  AUTHORIZED: "approved",
  PENSION_ACTIVE: "approved",
  REJECTED: "rejected",
};

/** My queue (cases waiting for this user's action) or all cases in the user's scope. */
export function CaseList({
  view,
  canCreate,
  canImport,
}: {
  view: "queue" | "all";
  canCreate: boolean;
  canImport: boolean;
}) {
  const t = useTranslations("wf");
  const router = useRouter();
  const { data, loading, error } = useResource<{ items: CaseItem[] }>(`/cases?view=${view}`);
  const items = data?.items ?? [];

  const columns = useMemo<ColumnDef<CaseItem, unknown>[]>(
    () => [
      {
        accessorKey: "caseNo",
        header: t("caseNo"),
        cell: (c) => <span className="tabular">{c.getValue<string>()}</span>,
      },
      { accessorKey: "employeeName", header: t("employee"), enableHiding: false },
      {
        accessorKey: "category",
        header: t("pensionType"),
        cell: (c) => t(`category.${c.getValue<string>()}`),
        meta: { hideBelow: "xl" },
      },
      { accessorKey: "departmentName", header: t("department"), meta: { hideBelow: "2xl" } },
      {
        id: "status",
        header: t("status"),
        accessorFn: (r) => r.status,
        cell: (c) => {
          const r = c.row.original;
          return (
            <span className="flex flex-wrap items-center gap-1">
              <StatusChip tone={CASE_TONE[r.status] ?? "draft"}>
                {t(`caseStatus.${r.status}`)}
              </StatusChip>
              {r.stageName && r.status !== "PENSION_ACTIVE" ? (
                <span className="text-sm text-ink-muted">
                  {r.stageName}
                  {r.pendingFromStageName
                    ? ` · ${t("routing.pendingFrom")}: ${r.pendingFromStageName}`
                    : null}
                </span>
              ) : null}
            </span>
          );
        },
      },
      {
        id: "sla",
        header: t("dueBy"),
        accessorFn: (r) => r.slaDueAt ?? "",
        cell: (c) => {
          const r = c.row.original;
          if (!r.slaDueAt) return null;
          return r.sla === "OVERDUE" || r.sla === "DUE_SOON" ? (
            <StatusChip tone={slaTone(r.sla)}>
              <DateText value={r.slaDueAt} />
            </StatusChip>
          ) : (
            <DateText value={r.slaDueAt} />
          );
        },
        meta: { hideBelow: "md" },
      },
      {
        accessorKey: "eventDate",
        header: t("eventDate"),
        cell: (c) => <DateText value={c.getValue<string>()} />,
        meta: { hideBelow: "lg" },
      },
      {
        id: "pension",
        header: t("pensionMonth"),
        accessorFn: (r) => Number(r.calc?.basic_pension ?? 0),
        cell: (c) =>
          c.row.original.calc?.basic_pension ? (
            <Money amount={c.row.original.calc.basic_pension} paise={false} />
          ) : (
            "—"
          ),
        meta: { align: "right" },
      },
    ],
    [t],
  );

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("casesEyebrow")}
        title={view === "queue" ? t("myQueue") : t("allCases")}
        meta={
          view === "queue" && !loading ? (
            <StatusChip tone="in-progress">{t("needAction", { count: items.length })}</StatusChip>
          ) : undefined
        }
        actions={
          canCreate || canImport ? (
            <ClerkIntakeActions canCreate={canCreate} canImport={canImport} />
          ) : undefined
        }
      />
      {error ? (
        <p role="alert" className="text-status-bad">
          {t("loadFailed")}
        </p>
      ) : null}
      <DataTable
        columns={columns}
        data={items}
        getRowId={(r) => r.id}
        onRowActivate={(r) => router.push(`/cases/${r.id}`)}
        labels={{
          caption: view === "queue" ? t("myQueue") : t("allCases"),
          empty: loading ? t("loading") : view === "queue" ? t("queueEmpty") : t("noCases"),
          columns: t("columns"),
          sortAscending: t("sortAsc"),
          sortDescending: t("sortDesc"),
        }}
      />
      <p className="text-sm text-ink-muted">{t("openHint")}</p>
    </div>
  );
}
