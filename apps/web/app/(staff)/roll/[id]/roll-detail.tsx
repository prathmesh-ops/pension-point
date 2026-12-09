"use client";

import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  Field,
  Money,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  StatusChip,
  Textarea,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  ActionPanel,
  Timeline,
  WorkflowProgress,
  type ActBody,
  type WorkflowView,
} from "../../../../components/workflow/workflow-view";
import { call, useApiErrorText, useResource, type ApiErrorBody } from "../../../../lib/use-api";
import { ROLL_TONE, type RollMonthItem } from "../roll-list";

interface Line {
  id: string;
  pensionerNo: string;
  name: string;
  category: string;
  bankLast4: string | null;
  components: Record<string, string>;
  gross: string;
  deductions: string;
  net: string;
  prevNet: string | null;
  reasons: string[];
}

interface RollDetailData {
  month: RollMonthItem & {
    components: Record<string, string | number>;
    engineVersion: string | null;
    version: number;
  };
  workflow: WorkflowView | null;
  canRegenerate: boolean;
  canUpdateTreasury: boolean;
  lines: Line[];
  changeCount: number;
}

const TREASURY = ["TOKEN", "PASSED", "PAID", "REJECTED"] as const;

/** One roll month: totals, the change statement against last month, and the bill workflow. */
export function RollDetail({ id }: { id: string }) {
  const t = useTranslations("roll");
  const tw = useTranslations("wf");
  const errorText = useApiErrorText();
  const { data, loading, error, set } = useResource<RollDetailData>(`/roll-months/${id}`);
  /** Default off so the full roll is visible when net matches last month (no change reasons). */
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [tStatus, setTStatus] = useState<string>("PAID");
  const [tRemarks, setTRemarks] = useState("");

  const columns = useMemo<ColumnDef<Line, unknown>[]>(
    () => [
      {
        accessorKey: "pensionerNo",
        header: t("pensionerNo"),
        cell: (c) => <span className="tabular">{c.getValue<string>()}</span>,
      },
      { accessorKey: "name", header: t("name"), enableHiding: false },
      {
        accessorKey: "category",
        header: tw("pensionType"),
        cell: (c) => tw(`category.${c.getValue<string>()}`),
        meta: { hideBelow: "xl" },
      },
      {
        id: "basic",
        header: t("basic"),
        accessorFn: (r) => Number(r.components.full_basic ?? 0),
        cell: (c) => <Money amount={c.row.original.components.full_basic ?? "0"} />,
        meta: { align: "right", hideBelow: "lg" },
      },
      {
        id: "dr",
        header: t("dr"),
        accessorFn: (r) => Number(r.components.dr ?? 0),
        cell: (c) => <Money amount={c.row.original.components.dr ?? "0"} />,
        meta: { align: "right", hideBelow: "lg" },
      },
      {
        id: "prev",
        header: t("prevNet"),
        accessorFn: (r) => Number(r.prevNet ?? 0),
        cell: (c) => (c.row.original.prevNet ? <Money amount={c.row.original.prevNet} /> : "—"),
        meta: { align: "right", hideBelow: "md" },
      },
      {
        accessorKey: "net",
        header: t("net"),
        cell: (c) => <Money amount={c.getValue<string>()} />,
        meta: { align: "right" },
      },
      {
        id: "reasons",
        header: t("whatChanged"),
        accessorFn: (r) => r.reasons.join(","),
        cell: (c) => (
          <span className="flex flex-wrap gap-1">
            {c.row.original.reasons.map((r) => (
              <StatusChip key={r} tone={r === "NEW_PENSIONER" ? "approved" : "returned"}>
                {t(`reason.${r}`)}
              </StatusChip>
            ))}
          </span>
        ),
      },
    ],
    [t, tw],
  );

  if (loading && !data)
    return (
      <div className="p-4 sm:p-6">
        <Skeleton className="h-64 w-full" />
      </div>
    );
  if (error || !data) {
    return (
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <PageHeader title={t("title")} />
        <p role="alert" className="text-status-bad">
          {tw("loadFailed")}
        </p>
        <Link className="underline" href="/roll">
          {t("title")}
        </Link>
      </div>
    );
  }

  const m = data.month;
  const wf = data.workflow;

  const act = async (body: ActBody): Promise<ApiErrorBody | null> => {
    const r = await call<RollDetailData>(`/roll-months/${id}/actions`, { method: "POST", body });
    if (r.ok) {
      set(r.body);
      return null;
    }
    return r.body as ApiErrorBody;
  };

  const regenerate = async () => {
    setBusy("regen");
    setMsg(null);
    const r = await call<RollDetailData>(`/roll-months/${id}/regenerate`, { method: "POST" });
    setBusy(null);
    if (r.ok) {
      set(r.body);
      setMsg(t("regenerated"));
    } else setMsg(errorText(r.body));
  };

  const treasury = async () => {
    if (!wf) return;
    setBusy("treasury");
    setMsg(null);
    const r = await call<RollDetailData>(`/roll-months/${id}/treasury-status`, {
      method: "POST",
      body: { status: tStatus, remarks: tRemarks.trim() || null, version: wf.version },
    });
    setBusy(null);
    if (r.ok) {
      set(r.body);
      setTRemarks("");
    } else setMsg(errorText(r.body));
  };

  const changedOnly = onlyChanges ? data.lines.filter((l) => l.reasons.length) : data.lines;
  const linesUnchangedFallback =
    onlyChanges && changedOnly.length === 0 && data.lines.length > 0 && data.changeCount === 0;
  const lines = linesUnchangedFallback ? data.lines : changedOnly;
  const delta = m.prevNet !== null ? Number(m.net) - Number(m.prevNet) : null;
  const stopped = Number(m.components.stopped ?? 0);

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        eyebrow={
          <Link href="/roll" className="hover:underline">
            {t("eyebrow")}
          </Link>
        }
        title={t("monthTitle", { month: m.month })}
        meta={
          <>
            <StatusChip tone={ROLL_TONE[m.status] ?? "draft"}>
              {t(`status_.${m.status}`)}
            </StatusChip>
            {m.billNo ? (
              <StatusChip tone="manual">
                {t("billNo")}: {m.billNo}
              </StatusChip>
            ) : null}
            {m.treasuryStatus ? (
              <StatusChip tone="in-progress">
                {t("treasury")}: {t(`treasury_.${m.treasuryStatus}`)}
              </StatusChip>
            ) : null}
          </>
        }
        actions={
          data.canRegenerate ? (
            <Button variant="outline" loading={busy === "regen"} onClick={regenerate}>
              <RefreshCw aria-hidden className="size-4" /> {t("regenerate")}
            </Button>
          ) : null
        }
      />
      {msg ? (
        <p role="status" className="rounded-md bg-sunken p-3">
          {msg}
        </p>
      ) : null}

      {wf ? (
        <Card>
          <CardContent className="overflow-x-auto">
            <WorkflowProgress view={wf} />
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("pensioners")}
          value={<span className="tabular">{m.pensionerCount}</span>}
          hint={stopped ? t("stopped", { count: stopped }) : undefined}
        />
        <StatCard label={t("gross")} value={<Money amount={m.gross} />} />
        <StatCard label={t("deductions")} value={<Money amount={m.deductions} />} />
        <StatCard
          label={t("net")}
          value={<Money amount={m.net} />}
          hint={
            delta !== null ? (
              <>
                {t("vsLast")} <Money amount={String(delta)} />
              </>
            ) : (
              t("firstMonth")
            )
          }
          tone={delta !== null && delta < 0 ? "bad" : "default"}
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {wf ? <ActionPanel key={wf.version} view={wf} onAct={act} /> : null}
        {data.canUpdateTreasury && wf ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("treasuryTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="text-sm text-ink-muted">{t("treasuryIntro")}</p>
              <Field label={t("treasuryStatus")} id="treasury-status">
                <Select value={tStatus} onChange={(e) => setTStatus(e.target.value)}>
                  {TREASURY.map((s) => (
                    <option key={s} value={s}>
                      {t(`treasury_.${s}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={tw("remark")} id="treasury-remarks">
                <Textarea rows={2} value={tRemarks} onChange={(e) => setTRemarks(e.target.value)} />
              </Field>
              <Button loading={busy === "treasury"} onClick={treasury}>
                {t("recordStatus")}
              </Button>
            </CardContent>
          </Card>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("changeStatement")}</CardTitle>
            <StatusChip tone={data.changeCount ? "returned" : "approved"}>
              {t("changes", { count: data.changeCount })}
            </StatusChip>
            <label className="ml-auto flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-[var(--brand)]"
                checked={onlyChanges}
                onChange={(e) => setOnlyChanges(e.target.checked)}
              />
              {t("onlyChanges")}
            </label>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {linesUnchangedFallback ? (
              <p className="text-sm text-ink-muted">{t("unchangedRollHint")}</p>
            ) : null}
            <DataTable
              columns={columns}
              data={lines}
              getRowId={(r) => r.id}
              labels={{
                caption: t("changeStatement"),
                empty: onlyChanges ? t("noChanges") : t("noLines"),
                columns: tw("columns"),
                sortAscending: tw("sortAsc"),
                sortDescending: tw("sortDesc"),
              }}
            />
          </CardContent>
        </Card>
        <Card className="border-indigo-200/80 bg-indigo-50/35">
          <CardHeader className="justify-between border-indigo-200/70 bg-indigo-50/50">
            <div className="flex items-center gap-2">
              <AlertTriangle aria-hidden className="size-4 text-indigo-700" />
              <CardTitle className="text-base">{t("validationTitle")}</CardTitle>
            </div>
            <span className="rounded-full border border-indigo-200 bg-surface px-2.5 py-0.5 text-xs font-medium text-indigo-700">
              {t("validationBadge")}
            </span>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-surface p-3">
              <p className="text-xs font-medium text-ink-muted">{t("flagChangedLines")}</p>
              <p className="mt-1 tabular text-xl font-bold text-ink">{data.changeCount}</p>
            </div>
            <div className="rounded-lg border border-line bg-surface p-3">
              <p className="text-xs font-medium text-ink-muted">{t("flagZeroNet")}</p>
              <p className="mt-1 tabular text-xl font-bold text-ink">
                {data.lines.filter((l) => Number(l.net) <= 0).length}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-surface p-3">
              <p className="text-xs font-medium text-ink-muted">{t("flagStatus")}</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-status-ok">
                <CheckCircle2 aria-hidden className="size-4" />
                {t("flagChecked")}
              </p>
            </div>
          </CardContent>
        </Card>
        {wf ? (
          <Card>
            <CardHeader>
              <CardTitle>{tw("timeline")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Timeline view={wf} />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
