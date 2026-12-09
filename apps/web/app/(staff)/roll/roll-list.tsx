"use client";

import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  DateText,
  Field,
  Input,
  Money,
  PageHeader,
  StatCard,
  StatusChip,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { slaTone } from "../../../components/workflow/workflow-view";
import { call, useApiErrorText, useResource } from "../../../lib/use-api";

export interface RollMonthItem {
  id: string;
  month: string;
  status: string;
  pensionerCount: number;
  gross: string;
  deductions: string;
  net: string;
  prevNet: string | null;
  billNo: string | null;
  treasuryStatus: string | null;
  stageName: string | null;
  stageKey?: string | null;
  flaggedCount?: number;
  slaDueAt: string | null;
  sla: "NONE" | "PAUSED" | "ON_TRACK" | "DUE_SOON" | "OVERDUE";
}

export const ROLL_TONE: Record<string, StatusTone> = {
  PREPARE: "draft",
  FROZEN: "in-progress",
  BILLED: "in-progress",
  SENT: "in-progress",
  RECONCILING: "held",
  CLOSED: "approved",
};

function nextMonth(latest: string | undefined): string {
  const now = new Date();
  if (!latest) return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [y, m] = latest.split("-").map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** Monthly pension roll and bill: one row per month with its stage in the MONTHLY_BILL workflow. */
export function RollList({ canOpen }: { canOpen: boolean }) {
  const t = useTranslations("roll");
  const tw = useTranslations("wf");
  const router = useRouter();
  const errorText = useApiErrorText();
  const { data, loading, error } = useResource<{
    items: RollMonthItem[];
    activePensioners: number;
    suggestedOpenMonth?: string | null;
    eligibleForSuggestedMonth?: number;
  }>("/roll-months");
  const items = data?.items ?? [];
  const [month, setMonth] = useState("");
  const [busy, setBusy] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const suggested = data?.suggestedOpenMonth ?? nextMonth(items[0]?.month);

  const open = async () => {
    setBusy(true);
    setOpenError(null);
    const r = await call<{ month: { id: string } }>("/roll-months", {
      method: "POST",
      body: { month: month || suggested },
    });
    setBusy(false);
    if (r.ok) router.push(`/roll/${r.body.month.id}`);
    else setOpenError(errorText(r.body));
  };

  const columns = useMemo<ColumnDef<RollMonthItem, unknown>[]>(
    () => [
      {
        accessorKey: "month",
        header: t("month"),
        enableHiding: false,
        cell: (c) => <span className="tabular font-semibold">{c.getValue<string>()}</span>,
      },
      {
        id: "status",
        header: t("status"),
        accessorFn: (r) => r.status,
        cell: (c) => {
          const r = c.row.original;
          return (
            <span className="flex flex-wrap items-center gap-1">
              <StatusChip tone={ROLL_TONE[r.status] ?? "draft"}>
                {t(`status_.${r.status}`)}
              </StatusChip>
              {r.stageName && r.status !== "CLOSED" ? (
                <span className="text-sm text-ink-muted">{r.stageName}</span>
              ) : null}
            </span>
          );
        },
      },
      {
        accessorKey: "pensionerCount",
        header: t("pensioners"),
        cell: (c) => <span className="tabular">{c.getValue<number>()}</span>,
      },
      {
        accessorKey: "net",
        header: t("net"),
        cell: (c) => <Money amount={c.getValue<string>()} />,
      },
      {
        accessorKey: "billNo",
        header: t("billNo"),
        cell: (c) => <span className="tabular">{c.getValue<string | null>() ?? "—"}</span>,
        meta: { hideBelow: "xl" },
      },
      {
        id: "due",
        header: tw("dueBy"),
        accessorFn: (r) => r.slaDueAt ?? "",
        cell: (c) => {
          const r = c.row.original;
          if (!r.slaDueAt || r.status === "CLOSED") return null;
          return r.sla === "OVERDUE" || r.sla === "DUE_SOON" ? (
            <StatusChip tone={slaTone(r.sla)}>
              <DateText value={r.slaDueAt} />
            </StatusChip>
          ) : (
            <DateText value={r.slaDueAt} />
          );
        },
        meta: { hideBelow: "lg" },
      },
    ],
    [t, tw],
  );

  const latest = items[0];
  const active = data?.activePensioners ?? 0;
  const eligible = data?.eligibleForSuggestedMonth ?? active;
  const pendingCommencement = active > eligible;
  const emptyLabel = loading
    ? tw("loading")
    : active > 0 && items.length === 0
      ? pendingCommencement && data?.suggestedOpenMonth
        ? t("emptyOpenSuggestedMonth", {
            count: active,
            month: data.suggestedOpenMonth,
          })
        : t("emptyWithPensioners", { count: active })
      : t("empty");

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t("activePensioners")}
          value={<span className="tabular">{data?.activePensioners ?? "—"}</span>}
          hint={
            pendingCommencement && data?.suggestedOpenMonth
              ? t("activePensionersHint", { month: data.suggestedOpenMonth })
              : undefined
          }
        />
        <StatCard
          label={t("latestMonth")}
          value={latest ? <span className="tabular">{latest.month}</span> : "—"}
          hint={latest ? t(`status_.${latest.status}`) : undefined}
        />
        <StatCard label={t("latestNet")} value={latest ? <Money amount={latest.net} /> : "—"} />
      </div>
      {canOpen ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("openTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-ink-muted">{t("openIntro")}</p>
            <div className="flex flex-wrap items-end gap-3">
              <Field label={t("month")} id="roll-month">
                <Input
                  type="month"
                  value={month || suggested}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </Field>
              <Button loading={busy} onClick={open}>
                {t("open")}
              </Button>
            </div>
            <p role="alert" className="min-h-6 text-sm text-status-bad">
              {openError}
            </p>
          </CardContent>
        </Card>
      ) : null}
      {error ? (
        <p role="alert" className="text-status-bad">
          {tw("loadFailed")}
        </p>
      ) : null}
      <DataTable
        columns={columns}
        data={items}
        getRowId={(r) => r.id}
        onRowActivate={(r) => router.push(`/roll/${r.id}`)}
        labels={{
          caption: t("title"),
          empty: emptyLabel,
          columns: tw("columns"),
          sortAscending: tw("sortAsc"),
          sortDescending: tw("sortDesc"),
        }}
      />
    </div>
  );
}
