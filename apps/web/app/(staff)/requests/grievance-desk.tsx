"use client";

import {
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_CHANNELS,
  type GrievanceCategory,
  type GrievanceChannel,
  type GrievanceView,
  type GrievancesListView,
} from "@pp/shared";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  DateText,
  Dialog,
  DialogContent,
  Field,
  Input,
  PageHeader,
  Select,
  StatCard,
  StatusChip,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  MessageSquarePlus,
  ShieldAlert,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { call, useApiErrorText, useResource } from "../../../lib/use-api";

const STATUS_TONE: Record<string, StatusTone> = {
  NEW: "in-progress",
  IN_PROGRESS: "held",
  OVERDUE: "overdue",
  RESOLVED: "approved",
};

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function GrievanceDesk({ canResolve }: { canResolve: boolean }) {
  const t = useTranslations("requestsDesk");
  const tc = useTranslations("common");
  const errText = useApiErrorText();
  const { data, loading, error, reload } = useResource<GrievancesListView>("/requests");
  const [tab, setTab] = useState<"open" | "overdue" | "resolved" | "all">("open");
  const [resolving, setResolving] = useState<GrievanceView | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [pensionerName, setPensionerName] = useState("");
  const [pensionerNo, setPensionerNo] = useState("");
  const [category, setCategory] = useState<GrievanceCategory>("BANK_CHANGE");
  const [channel, setChannel] = useState<GrievanceChannel>("COUNTER");
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const items = useMemo(() => {
    const all = data?.items ?? [];
    if (tab === "open") return all.filter((i) => i.status !== "RESOLVED");
    if (tab === "overdue") return all.filter((i) => i.status === "OVERDUE");
    if (tab === "resolved") return all.filter((i) => i.status === "RESOLVED");
    return all;
  }, [data, tab]);

  const counts = data?.counts ?? {
    open: 0,
    overdue: 0,
    resolved: 0,
    all: 0,
    byCategory: Object.fromEntries(GRIEVANCE_CATEGORIES.map((c) => [c, 0])) as Record<
      GrievanceCategory,
      number
    >,
  };

  const maxCatCount = Math.max(1, ...Object.values(counts.byCategory));

  const submitResolve = async () => {
    if (!resolving) return;
    setBusy(true);
    setMsg(null);
    const r = await call(`/requests/${resolving.id}/resolve`, {
      method: "POST",
      body: { resolutionNote },
    });
    setBusy(false);
    if (r.ok) {
      setResolving(null);
      setResolutionNote("");
      setMsg({ ok: true, text: t("resolvedMsg") });
      void reload();
    } else {
      setMsg({ ok: false, text: errText(r.body) });
    }
  };

  const submitCreate = async () => {
    setBusy(true);
    setMsg(null);
    const r = await call("/requests", {
      method: "POST",
      body: {
        pensionerName,
        pensionerNo: pensionerNo.trim() || null,
        category,
        channel,
        targetDate,
        notes,
      },
    });
    setBusy(false);
    if (r.ok) {
      setCreating(false);
      setPensionerName("");
      setPensionerNo("");
      setNotes("");
      setMsg({ ok: true, text: t("createdMsg") });
      void reload();
    } else {
      setMsg({ ok: false, text: errText(r.body) });
    }
  };

  const columns = useMemo<ColumnDef<GrievanceView, unknown>[]>(
    () => [
      {
        accessorKey: "requestNo",
        header: t("colRequest"),
        cell: (c) => (
          <div>
            <p className="tabular font-semibold text-ink">{c.getValue<string>()}</p>
            <p className="text-xs text-ink-muted">
              <DateText value={c.row.original.receivedAt} />
            </p>
          </div>
        ),
      },
      {
        accessorKey: "pensionerName",
        header: t("colPensioner"),
        enableHiding: false,
        cell: (c) => {
          const r = c.row.original;
          return (
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand"
              >
                {initialsOf(r.pensionerName)}
              </span>
              <div>
                <p className="font-semibold text-ink">{r.pensionerName}</p>
                {r.pensionerNo ? (
                  <p className="tabular text-xs text-ink-muted">{r.pensionerNo}</p>
                ) : null}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "category",
        header: t("colCategory"),
        cell: (c) => {
          const r = c.row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <span>{t(`cat.${r.category}`)}</span>
              {r.toneFlag === "CONCERNED" ? (
                <span className="rounded border border-line bg-sunken px-1.5 py-0.5 text-[11px] text-ink-muted">
                  {t("priorityFlag")}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: "channel",
        header: t("colChannel"),
        cell: (c) => t(`channel.${c.getValue<string>()}`),
        meta: { hideBelow: "md" },
      },
      {
        accessorKey: "targetDate",
        header: t("colTarget"),
        cell: (c) => <DateText value={c.getValue<string>()} />,
        meta: { hideBelow: "lg" },
      },
      {
        accessorKey: "status",
        header: t("colStatus"),
        cell: (c) => {
          const st = c.getValue<string>();
          return <StatusChip tone={STATUS_TONE[st] ?? "draft"}>{t(`status.${st}`)}</StatusChip>;
        },
      },
      ...(canResolve
        ? [
            {
              id: "actions",
              header: t("colAction"),
              cell: (c) =>
                c.row.original.status !== "RESOLVED" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      setResolving(c.row.original);
                      setResolutionNote("");
                    }}
                  >
                    {t("resolveBtn")}
                  </Button>
                ) : (
                  <span className="text-xs text-ink-muted">{t("status.RESOLVED")}</span>
                ),
            } satisfies ColumnDef<GrievanceView, unknown>,
          ]
        : []),
    ],
    [t, canResolve],
  );

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        titleClassName="font-serif text-[1.75rem] font-bold sm:text-[2rem]"
        actions={
          canResolve ? (
            <Button onClick={() => setCreating(true)}>
              <MessageSquarePlus aria-hidden className="size-4" />
              {t("newRequest")}
            </Button>
          ) : undefined
        }
      />
      <p className="-mt-3 text-sm text-ink-muted">{t("intro")}</p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("kpiOpen")}
          value={<span className="tabular">{loading ? "…" : counts.open}</span>}
          hint={t("kpiOpenHint")}
          icon={<HelpCircle className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiOverdue")}
          value={<span className="tabular">{loading ? "…" : counts.overdue}</span>}
          hint={t("kpiOverdueHint")}
          hintTone={counts.overdue > 0 ? "bad" : "default"}
          icon={<AlertTriangle className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiResolved")}
          value={<span className="tabular">{loading ? "…" : counts.resolved}</span>}
          hint={t("kpiResolvedHint")}
          icon={<CheckCircle2 className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiTotal")}
          value={<span className="tabular">{loading ? "…" : counts.all}</span>}
          hint={t("kpiTotalHint")}
          icon={<Clock className="size-4" />}
          iconTone="amber"
        />
      </div>

      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={
            msg.ok
              ? "rounded-lg border border-status-ok/30 bg-status-ok/10 px-4 py-2 text-sm text-status-ok"
              : "rounded-lg border border-status-bad/30 bg-status-bad/10 px-4 py-2 text-sm text-status-bad"
          }
        >
          {msg.text}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-status-bad">
          {t("loadFailed")}
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
        <Card className="overflow-hidden">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList className="px-4 pt-2">
              <TabsTrigger value="open" count={counts.open}>
                {t("tabs.open")}
              </TabsTrigger>
              <TabsTrigger value="overdue" count={counts.overdue}>
                {t("tabs.overdue")}
              </TabsTrigger>
              <TabsTrigger value="resolved" count={counts.resolved}>
                {t("tabs.resolved")}
              </TabsTrigger>
              <TabsTrigger value="all" count={counts.all}>
                {t("tabs.all")}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <DataTable
            columns={columns}
            data={items}
            getRowId={(r) => r.id}
            columnChooser={false}
            className="rounded-none border-0 shadow-none"
            labels={{
              caption: t("title"),
              empty: loading ? t("loading") : t("empty"),
              columns: t("columns"),
              sortAscending: t("sortAsc"),
              sortDescending: t("sortDesc"),
            }}
          />
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader borderless>
              <CardTitle className="text-base">{t("byCategory")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 pt-2">
              {GRIEVANCE_CATEGORIES.map((cat) => {
                const n = counts.byCategory[cat] ?? 0;
                const pct = Math.round((n / maxCatCount) * 100);
                return (
                  <div key={cat} className="flex items-center gap-3 text-sm">
                    <span className="w-36 shrink-0 truncate text-ink-muted">{t(`cat.${cat}`)}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunken">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${n > 0 ? Math.max(12, pct) : 0}%` }}
                      />
                    </div>
                    <span className="tabular w-6 text-right font-semibold text-ink">{n}</span>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="border-[#E2DCF5] bg-[#F7F5FD]">
            <CardHeader borderless className="justify-between bg-transparent pb-2">
              <div className="flex items-center gap-2">
                <ShieldAlert aria-hidden className="size-4 text-[#5B48B8]" />
                <CardTitle className="text-base">{t("triageTitle")}</CardTitle>
              </div>
              <span className="rounded-full border border-[#DDD6F3] bg-surface px-2.5 py-0.5 text-xs font-medium text-[#5B48B8]">
                {t("triageBadge")}
              </span>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5 pt-2 text-sm text-ink-muted">
              <p className="leading-relaxed">{t("triageBody")}</p>
              <p className="rounded-xl bg-[#EFEBF9] px-3.5 py-2.5 text-xs leading-relaxed text-[#554B7A]">
                {t("triageNote")}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={Boolean(resolving)} onOpenChange={(o) => !o && setResolving(null)}>
        <DialogContent title={t("resolveTitle")} closeLabel={tc("close")}>
          {resolving ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-ink-muted">
                <strong className="text-ink">{resolving.requestNo}</strong> ·{" "}
                {resolving.pensionerName}
              </p>
              <p className="rounded-lg border border-line bg-sunken/40 p-3 text-sm text-ink">
                {resolving.notes}
              </p>
              <Field label={t("resolutionNoteLabel")} required>
                <Textarea
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  rows={3}
                />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setResolving(null)}>
                  {t("cancel")}
                </Button>
                <Button
                  loading={busy}
                  disabled={resolutionNote.trim().length < 5}
                  onClick={() => void submitResolve()}
                >
                  {t("confirmResolve")}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent title={t("newRequest")} closeLabel={tc("close")}>
          <div className="flex flex-col gap-3">
            <Field label={t("colPensioner")} required>
              <Input value={pensionerName} onChange={(e) => setPensionerName(e.target.value)} />
            </Field>
            <Field label={t("pensionerNo")}>
              <Input value={pensionerNo} onChange={(e) => setPensionerNo(e.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("colCategory")} required>
                <Select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GrievanceCategory)}
                >
                  {GRIEVANCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`cat.${c}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("colChannel")} required>
                <Select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as GrievanceChannel)}
                >
                  {GRIEVANCE_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {t(`channel.${ch}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label={t("colTarget")} required>
              <Input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </Field>
            <Field label={t("notesLabel")} required>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setCreating(false)}>
                {t("cancel")}
              </Button>
              <Button
                loading={busy}
                disabled={pensionerName.trim().length < 2 || notes.trim().length < 3}
                onClick={() => void submitCreate()}
              >
                {t("saveRequest")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
