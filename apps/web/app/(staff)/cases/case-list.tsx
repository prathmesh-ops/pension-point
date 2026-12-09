"use client";

import {
  DataTable,
  DateText,
  Input,
  Money,
  PageHeader,
  Select,
  StatusChip,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { ClerkIntakeActions } from "../../../components/clerk-intake-cta";
import { useResource } from "../../../lib/use-api";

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
  lastRemark?: string | null;
  docCheckCount?: number;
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

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function daysUntilIso(isoDate: string): number {
  const target = Date.parse(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  if (Number.isNaN(target)) return 0;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - todayUtc) / 86_400_000);
}

/** My queue (cases waiting for this user's action) or all cases in the user's scope. */
export function CaseList({
  view,
  canCreate,
  canImport,
  initialQuery = "",
}: {
  view: "queue" | "all";
  canCreate: boolean;
  canImport: boolean;
  initialQuery?: string;
}) {
  const t = useTranslations("wf");
  const th = useTranslations("home");
  const tn = useTranslations("nav");
  const router = useRouter();
  const { data, loading, error } = useResource<{ items: CaseItem[] }>(`/cases?view=${view}`);
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [catFilter, setCatFilter] = useState("");
  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const rawItems = data?.items ?? [];
  const departments = useMemo(
    () => [...new Set(rawItems.map((r) => r.departmentName).filter(Boolean))].sort(),
    [rawItems],
  );
  const statuses = useMemo(
    () => [...new Set(rawItems.map((r) => r.status).filter(Boolean))],
    [rawItems],
  );
  const categories = useMemo(
    () => [...new Set(rawItems.map((r) => r.category).filter(Boolean))],
    [rawItems],
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rawItems.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (deptFilter && r.departmentName !== deptFilter) return false;
      if (catFilter && r.category !== catFilter) return false;
      if (!q) return true;
      return (
        r.employeeName.toLowerCase().includes(q) ||
        r.caseNo.toLowerCase().includes(q) ||
        r.departmentName.toLowerCase().includes(q) ||
        (r.orders.ppo_no?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rawItems, query, statusFilter, deptFilter, catFilter]);

  const columns = useMemo<ColumnDef<CaseItem, unknown>[]>(
    () => [
      {
        accessorKey: "employeeName",
        header: t("employee"),
        enableHiding: false,
        cell: (c) => {
          const r = c.row.original;
          return (
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand"
              >
                {initialsOf(r.employeeName)}
              </span>
              <span className="font-semibold text-ink">{r.employeeName}</span>
            </div>
          );
        },
      },
      {
        accessorKey: "caseNo",
        header: t("caseNo"),
        cell: (c) => <span className="tabular font-medium">{c.getValue<string>()}</span>,
      },
      { accessorKey: "departmentName", header: t("department"), meta: { hideBelow: "lg" } },
      {
        accessorKey: "category",
        header: t("pensionType"),
        cell: (c) => t(`category.${c.getValue<string>()}`),
        meta: { hideBelow: "md" },
      },
      {
        id: "status",
        header: t("status"),
        accessorFn: (r) => r.status,
        cell: (c) => {
          const r = c.row.original;
          return (
            <StatusChip tone={CASE_TONE[r.status] ?? "draft"}>
              {t(`caseStatus.${r.status}`)}
            </StatusChip>
          );
        },
      },
      {
        id: "sla",
        header: t("dueBy"),
        accessorFn: (r) => r.slaDueAt ?? "",
        cell: (c) => {
          const r = c.row.original;
          if (!r.slaDueAt) return "—";
          const days = daysUntilIso(r.slaDueAt);
          const pct =
            days <= 0
              ? 100
              : Math.max(15, Math.min(95, Math.round((1 - Math.min(days, 15) / 15) * 100)));
          const bar =
            r.sla === "OVERDUE"
              ? "bg-status-bad"
              : r.sla === "DUE_SOON"
                ? "bg-status-warn"
                : "bg-status-ok";
          return (
            <div className="flex flex-col gap-1">
              <span
                className={`tabular text-xs font-medium ${r.sla === "OVERDUE" ? "text-status-bad" : "text-ink-muted"}`}
              >
                {days < 0 ? (
                  th("daysOverdue", { count: Math.abs(days) })
                ) : days <= 30 ? (
                  th("daysLeft", { count: days })
                ) : (
                  <DateText value={r.slaDueAt} />
                )}
              </span>
              <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-line">
                <span className={`block h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
              </span>
            </div>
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
        meta: { align: "right", hideBelow: "2xl" },
      },
    ],
    [t, th],
  );

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("casesEyebrow")}
        title={view === "queue" ? t("myQueue") : t("allCases")}
        titleClassName="font-serif text-[1.75rem] font-bold sm:text-[2rem]"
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
        columnChooser={false}
        onRowActivate={(r) => router.push(`/cases/${r.id}`)}
        toolbar={
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-56 flex-1">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tn("searchPlaceholder")}
                aria-label={tn("searchPlaceholder")}
                className="h-10 min-h-10 rounded-lg border-line bg-surface pl-9 text-sm shadow-2xs"
              />
            </div>
            <Select
              aria-label={t("status")}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              wrapperClassName="h-10 min-h-10 w-auto min-w-36"
              className="text-sm"
            >
              <option value="">{t("allStages")}</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {t(`caseStatus.${s}`)}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t("department")}
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              wrapperClassName="h-10 min-h-10 w-auto min-w-44"
              className="text-sm"
            >
              <option value="">{t("allDepartments")}</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t("pensionType")}
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              wrapperClassName="h-10 min-h-10 w-auto min-w-36"
              className="text-sm"
            >
              <option value="">{t("allTypes")}</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {t(`category.${cat}`)}
                </option>
              ))}
            </Select>
          </div>
        }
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
