"use client";

/**
 * GR configuration (story 1.7, brief Part 3 §3.1). The register lists the state GRs staged in the
 * Maharashtra baseline (adopt with the corporation's own date, or decline with a reason) and the
 * GRs the corporation records itself, old or new, with the rules each one changes. Every decision
 * needs a second user. Rules in force on a date live at /admin/grs/in-force.
 */
import {
  PENSION_CATEGORIES,
  type GrRegisterEntry,
  type RuleCatalogueEntry,
  type RuleChangeView,
  type RuleDiffView,
  type RuleInForceView,
} from "@pp/shared";
import {
  Button,
  DataTable,
  DateText,
  Dialog,
  DialogContent,
  Field,
  Input,
  PageHeader,
  Select,
  StatusChip,
  formatInr,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import {
  Notice,
  ReasonDialog,
  useAdmin,
  useBilingual,
  useErrorText,
  useResource,
  useTableLabels,
} from "../admin-kit";
import { TenantGrDialog } from "./tenant-gr-form";

const shorten = (s: string, n = 48) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const ddmmyyyy = (d: string) => d.split("-").reverse().join("/");

export const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

const STATE_TONE: Record<string, StatusTone> = {
  ADOPTED: "approved",
  ACTIVE: "approved",
  DECLINED: "rejected",
  REJECTED: "rejected",
  PENDING_APPROVAL: "in-progress",
  NOT_ADOPTED: "held",
  NOT_STAGED: "draft",
  DRAFT: "draft",
  SUPERSEDED: "draft",
  WITHDRAWN: "draft",
};

/** Shared formatting of a rule value by its catalogue kind. */
export function useRuleText(catalogue: RuleCatalogueEntry[] | null) {
  const t = useTranslations();
  const byKey = useMemo(() => new Map((catalogue ?? []).map((c) => [c.key, c])), [catalogue]);
  const keyLabel = (key: string) => {
    const k = `admin.grs.key.${key}`;
    return t.has(k) ? t(k) : key.replace(/_/g, " ");
  };
  const valueText = (key: string, v: unknown): string => {
    if (v === null || v === undefined) return t("admin.grs.notSet");
    const c = byKey.get(key) ?? byKey.get(key.toLowerCase());
    switch (c?.kind) {
      case "RATE":
        return `${Number((Number(v) * 100).toFixed(4))}%`;
      case "AMOUNT":
        return formatInr(String(v));
      case "BOOLEAN":
        return v ? t("admin.yes") : t("admin.no");
      case "OPTION":
        return c.options?.find((o) => o.code === v)?.label ?? String(v);
      case "TABLE":
        return t("admin.grs.tableRows", { n: Array.isArray(v) ? v.length : 0 });
      default:
        if (Array.isArray(v)) return t("admin.grs.tableRows", { n: v.length });
        return shorten(typeof v === "object" ? JSON.stringify(v) : String(v));
    }
  };
  return { keyLabel, valueText, byKey };
}

export function GrRegister() {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow={t("admin.eyebrow")} title={t("admin.nav.grRegister")} />
      <p className="max-w-2xl text-sm text-ink-muted">{t("admin.grs.introShort")}</p>
      <RegisterTab />
    </div>
  );
}

export function GrInForce() {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow={t("admin.eyebrow")} title={t("admin.nav.grInForce")} />
      <p className="max-w-2xl text-sm text-ink-muted">{t("admin.grs.inForceIntroShort")}</p>
      <InForceTab />
    </div>
  );
}

function RegisterTab() {
  const t = useTranslations();
  const name = useBilingual();
  const { can } = useAdmin();
  const list = useResource<GrRegisterEntry[]>("/rules/government-resolutions");
  const catalogue = useResource<RuleCatalogueEntry[]>("/rules/catalogue");
  const labels = useTableLabels(t("admin.grs.title"));
  const [type, setType] = useState("");
  const [state, setState] = useState("");
  const [open, setOpen] = useState<GrRegisterEntry | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const search = useSearchParams();
  useEffect(() => {
    if (search.get("saved") === "draft") {
      setMsg({ kind: "ok", text: t("admin.grs.savedDraft") });
      void list.reload();
    }
  }, [search, t, list]);

  const rows = useMemo(
    () =>
      (list.data ?? []).filter(
        (g) => (!type || g.grType === type) && (!state || g.state === state),
      ),
    [list.data, type, state],
  );

  const columns = useMemo<ColumnDef<GrRegisterEntry, unknown>[]>(
    () => [
      {
        accessorKey: "grNo",
        header: t("admin.grs.grNo"),
        cell: (c) => (
          <span className="flex flex-col gap-1">
            <span className="font-mono text-sm">{c.getValue<string>()}</span>
            {c.row.original.confidence === "VERIFY" ? (
              <StatusChip tone="held">{t("admin.grs.verify")}</StatusChip>
            ) : null}
          </span>
        ),
      },
      {
        accessorKey: "grDate",
        header: t("admin.grs.grDate"),
        cell: (c) => <DateText value={c.getValue<string>()} />,
      },
      {
        id: "subject",
        header: t("admin.grs.subject"),
        accessorFn: (g) => name(g.subjectEn, g.subjectMr),
        enableHiding: false,
      },
      {
        accessorKey: "grType",
        header: t("admin.grs.type"),
        cell: (c) => t(`admin.grs.types.${c.getValue<string>()}`),
        meta: { hideBelow: "md" },
      },
      {
        accessorKey: "payCommission",
        header: t("admin.grs.payCommission"),
        cell: (c) => c.getValue<string | null>() ?? "—",
        meta: { hideBelow: "lg" },
      },
      {
        id: "source",
        header: t("admin.grs.source"),
        accessorFn: (g) => t(`admin.grs.sources.${g.source}`),
        meta: { hideBelow: "xl" },
      },
      {
        accessorKey: "state",
        header: t("admin.status"),
        cell: (c) => (
          <span className="flex flex-col gap-1">
            <StatusChip tone={STATE_TONE[c.getValue<string>()] ?? "draft"}>
              {t(`admin.grs.states.${c.getValue<string>()}`)}
            </StatusChip>
            {c.row.original.inForceFrom ? (
              <span className="text-sm text-ink-muted">
                {t("admin.grs.fromDate")} <DateText value={c.row.original.inForceFrom} />
              </span>
            ) : null}
          </span>
        ),
      },
      {
        id: "actions",
        header: t("admin.actions"),
        enableSorting: false,
        cell: (c) => (
          <Button size="sm" variant="outline" onClick={() => setOpen(c.row.original)}>
            {t("admin.grs.open")}
          </Button>
        ),
      },
    ],
    [t, name],
  );

  return (
    <div className="flex flex-col gap-4 pt-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field compact label={t("admin.grs.type")} className="w-56">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{t("admin.grs.all")}</option>
            {[
              "PAY_COMMISSION",
              "PENSION",
              "PENSION_REVISION",
              "DR",
              "FAMILY_PENSION",
              "COMMUTATION",
              "GRATUITY",
              "OTHER",
            ].map((x) => (
              <option key={x} value={x}>
                {t(`admin.grs.types.${x}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field compact label={t("admin.status")} className="w-56">
          <Select value={state} onChange={(e) => setState(e.target.value)}>
            <option value="">{t("admin.grs.all")}</option>
            {Object.keys(STATE_TONE).map((x) => (
              <option key={x} value={x}>
                {t(`admin.grs.states.${x}`)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grow" />
        {can("rules.edit") ? (
          <Button asChild>
            <Link href="/admin/grs/record">{t("admin.grs.record")}</Link>
          </Button>
        ) : null}
      </div>
      {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
      <DataTable columns={columns} data={rows} getRowId={(g) => g.id} labels={labels} />
      {open ? (
        <GrDetailDialog
          entry={open}
          catalogue={catalogue.data}
          onClose={() => setOpen(null)}
          onDone={(text) => {
            setOpen(null);
            setMsg({ kind: "ok", text });
            void list.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function RuleChangesTable({
  changes,
  catalogue,
}: {
  changes: RuleChangeView[];
  catalogue: RuleCatalogueEntry[] | null;
}) {
  const t = useTranslations();
  const { keyLabel, valueText } = useRuleText(catalogue);
  if (changes.length === 0) return <p className="text-ink-muted">{t("admin.grs.noChanges")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">{t("admin.grs.changes")}</caption>
        <thead>
          <tr className="border-b border-line text-sm text-ink-muted">
            <th className="py-2 pr-3">{t("admin.grs.rule")}</th>
            <th className="py-2 pr-3">{t("admin.grs.value")}</th>
            <th className="py-2 pr-3">{t("admin.grs.period")}</th>
            <th className="py-2">{t("admin.grs.confidence")}</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c, i) => (
            <tr key={i} className="border-b border-line align-top">
              <td className="py-2 pr-3">
                {keyLabel(c.ruleKey)}
                {c.category ? (
                  <span className="block text-sm text-ink-muted">
                    {t(`wf.category.${c.category}`)}
                  </span>
                ) : null}
              </td>
              <td className="py-2 pr-3 font-semibold">{valueText(c.ruleKey, c.value)}</td>
              <td className="py-2 pr-3 whitespace-nowrap">
                <DateText value={c.effectiveFrom} /> –{" "}
                {c.effectiveTo ? <DateText value={c.effectiveTo} /> : t("admin.grs.open_ended")}
              </td>
              <td className="py-2 text-sm">
                {c.confidence ? t(`admin.grs.conf.${c.confidence}`) : "—"}
                {c.note ? <span className="block text-ink-muted">{c.note}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GrDetailDialog({
  entry,
  catalogue,
  onClose,
  onDone,
}: {
  entry: GrRegisterEntry;
  catalogue: RuleCatalogueEntry[] | null;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const t = useTranslations();
  const name = useBilingual();
  const { can, call } = useAdmin();
  const errorText = useErrorText();
  const [adopting, setAdopting] = useState<"ADOPTED" | "DECLINED" | null>(null);
  const [rejecting, setRejecting] = useState<"reject" | "return" | "withdraw" | null>(null);
  const [amending, setAmending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = entry.pendingAdoption;
  const tgr = entry.tenantGr;

  async function post(path: string, body: unknown, ok: string) {
    setError(null);
    const r = await call(path, { method: "POST", body });
    if (r.ok) onDone(ok);
    else setError(errorText(r.body));
    return r;
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`${entry.grNo}`}
        description={name(entry.subjectEn, entry.subjectMr)}
        closeLabel={t("common.close")}
        className="max-h-[92vh] w-[min(96vw,48rem)] overflow-y-auto"
      >
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            <Info label={t("admin.grs.grDate")} value={<DateText value={entry.grDate} />} />
            <Info label={t("admin.grs.type")} value={t(`admin.grs.types.${entry.grType}`)} />
            <Info label={t("admin.grs.department")} value={entry.issuedBy ?? "—"} />
            <Info label={t("admin.grs.payCommission")} value={entry.payCommission ?? "—"} />
            <Info
              label={t("admin.grs.effective")}
              value={entry.effectiveFrom ? <DateText value={entry.effectiveFrom} /> : "—"}
            />
            <Info
              label={t("admin.status")}
              value={
                <StatusChip tone={STATE_TONE[entry.state] ?? "draft"}>
                  {t(`admin.grs.states.${entry.state}`)}
                </StatusChip>
              }
            />
            {entry.adoption ? (
              <Info
                label={t("admin.grs.adoptedFrom")}
                value={
                  <>
                    {entry.adoption.effectiveFrom ? (
                      <DateText value={entry.adoption.effectiveFrom} />
                    ) : (
                      "—"
                    )}
                    {entry.adoption.resolutionRef ? ` · ${entry.adoption.resolutionRef}` : ""}
                    {entry.adoption.source === "SEED" ? ` · ${t("admin.grs.sampleAdoption")}` : ""}
                  </>
                }
              />
            ) : null}
            {tgr ? (
              <>
                <Info
                  label={t("admin.grs.appliesTo")}
                  value={t(`admin.grs.appliesToValues.${tgr.appliesTo}`)}
                />
                <Info
                  label={t("admin.grs.categories")}
                  value={
                    tgr.appliesCategories.length
                      ? tgr.appliesCategories.map((c) => t(`wf.category.${c}`)).join(", ")
                      : t("admin.grs.allCategories")
                  }
                />
                {tgr.revisionMethod ? (
                  <Info
                    label={t("admin.grs.revisionMethod")}
                    value={`${t(`admin.grs.methods.${tgr.revisionMethod}`)}${tgr.revisionMultiplier ? ` × ${tgr.revisionMultiplier}` : ""}`}
                  />
                ) : null}
                {tgr.arrearsFrom ? (
                  <Info
                    label={t("admin.grs.arrearsFrom")}
                    value={<DateText value={tgr.arrearsFrom} />}
                  />
                ) : null}
                {tgr.decisionReason ? (
                  <Info label={t("admin.reason")} value={tgr.decisionReason} />
                ) : null}
              </>
            ) : null}
          </dl>
          {entry.confidence === "VERIFY" ? (
            <Notice kind="error">{t("admin.grs.verifyNote")}</Notice>
          ) : null}
          {entry.summaryEn ? <p>{entry.summaryEn}</p> : null}
          {entry.note ? <p className="text-sm text-ink-muted">{entry.note}</p> : null}
          <h3 className="font-semibold">{t("admin.grs.changes")}</h3>
          <RuleChangesTable changes={entry.ruleChanges} catalogue={catalogue} />
          {pending ? (
            <Notice kind="ok">
              {t(
                pending.decision === "ADOPTED"
                  ? "admin.grs.pendingAdopt"
                  : "admin.grs.pendingDecline",
                {
                  date: pending.effectiveFrom ? ddmmyyyy(pending.effectiveFrom) : "",
                },
              )}
              {pending.reason ? ` ${pending.reason}` : ""}
            </Notice>
          ) : null}
          {error ? <Notice kind="error">{error}</Notice> : null}
          <div className="flex flex-wrap justify-end gap-2">
            {entry.source === "STATE" &&
            !pending &&
            entry.state !== "NOT_STAGED" &&
            can("rules.edit") ? (
              <>
                <Button variant="outline" onClick={() => setAdopting("DECLINED")}>
                  {t("admin.grs.decline")}
                </Button>
                <Button onClick={() => setAdopting("ADOPTED")}>
                  {entry.state === "ADOPTED" ? t("admin.grs.changeDate") : t("admin.grs.adopt")}
                </Button>
              </>
            ) : null}
            {entry.source === "STATE" && pending && can("rules.activate") ? (
              <>
                <Button variant="outline" onClick={() => setRejecting("reject")}>
                  {t("admin.grs.reject")}
                </Button>
                <Button
                  onClick={() =>
                    void post(
                      `/rules/adoptions/${pending.id}/approve`,
                      { version: pending.version },
                      t("admin.grs.approved"),
                    )
                  }
                >
                  {t("admin.grs.approve")}
                </Button>
              </>
            ) : null}
            {tgr && tgr.status === "DRAFT" && can("rules.edit") ? (
              <>
                <Button variant="ghost" onClick={() => setRejecting("withdraw")}>
                  {t("admin.grs.withdraw")}
                </Button>
                <Button variant="outline" onClick={() => setEditing(true)}>
                  {t("admin.edit")}
                </Button>
                <Button
                  onClick={() =>
                    void post(
                      `/rules/tenant-grs/${tgr.id}/submit`,
                      { version: tgr.version },
                      t("admin.grs.submitted"),
                    )
                  }
                >
                  {t("admin.grs.submit")}
                </Button>
              </>
            ) : null}
            {tgr && tgr.status === "PENDING_APPROVAL" && can("rules.activate") ? (
              <>
                <Button variant="ghost" onClick={() => setRejecting("return")}>
                  {t("admin.grs.return")}
                </Button>
                <Button variant="outline" onClick={() => setRejecting("reject")}>
                  {t("admin.grs.reject")}
                </Button>
                <Button
                  onClick={() =>
                    void post(
                      `/rules/tenant-grs/${tgr.id}/approve`,
                      { version: tgr.version },
                      t("admin.grs.approvedTenant"),
                    )
                  }
                >
                  {t("admin.grs.approve")}
                </Button>
              </>
            ) : null}
            {tgr && tgr.status === "ACTIVE" && can("rules.edit") ? (
              <Button variant="outline" onClick={() => setAmending(true)}>
                {t("admin.grs.amend")}
              </Button>
            ) : null}
          </div>
        </div>
        {adopting ? (
          <AdoptDialog
            entry={entry}
            decision={adopting}
            onClose={() => setAdopting(null)}
            onDone={(text) => {
              setAdopting(null);
              onDone(text);
            }}
          />
        ) : null}
        <ReasonDialog
          open={rejecting !== null}
          onOpenChange={(o) => !o && setRejecting(null)}
          title={rejecting ? t(`admin.grs.${rejecting}`) : ""}
          confirmLabel={rejecting ? t(`admin.grs.${rejecting}`) : ""}
          danger={rejecting === "reject"}
          onConfirm={async (reason) => {
            const path =
              entry.source === "STATE"
                ? `/rules/adoptions/${pending?.id}/reject`
                : `/rules/tenant-grs/${tgr?.id}/${rejecting}`;
            const version = entry.source === "STATE" ? pending?.version : tgr?.version;
            const r = await call(path, { method: "POST", body: { version, reason } });
            if (r.ok) onDone(t("admin.grs.done"));
            return r;
          }}
        />
        {tgr ? (
          <TenantGrDialog
            open={amending || editing}
            onOpenChange={(o) => {
              if (!o) {
                setAmending(false);
                setEditing(false);
              }
            }}
            catalogue={catalogue ?? []}
            initial={tgr}
            mode={amending ? "amend" : "edit"}
            onSaved={(text) => {
              setAmending(false);
              setEditing(false);
              onDone(text);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function AdoptDialog({
  entry,
  decision,
  onClose,
  onDone,
}: {
  entry: GrRegisterEntry;
  decision: "ADOPTED" | "DECLINED";
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const t = useTranslations();
  const { call } = useAdmin();
  const errorText = useErrorText();
  const catalogue = useResource<RuleCatalogueEntry[]>("/rules/catalogue");
  const { keyLabel, valueText } = useRuleText(catalogue.data);
  const [date, setDate] = useState(entry.effectiveFrom ?? entry.grDate);
  const [ref, setRef] = useState("");
  const [refDate, setRefDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const impact = useResource<RuleDiffView[]>(
    `/rules/government-resolutions/${entry.id}/impact${decision === "ADOPTED" && date ? `?effectiveFrom=${date}` : ""}`,
  );

  async function submit() {
    setBusy(true);
    setError(null);
    const r = await call("/rules/adoptions", {
      method: "POST",
      body: {
        governmentResolutionId: entry.id,
        decision,
        ...(decision === "ADOPTED" ? { effectiveFrom: date } : {}),
        ...(ref ? { resolutionRef: ref } : {}),
        ...(refDate ? { resolutionDate: refDate } : {}),
        ...(reason ? { reason } : {}),
      },
    });
    setBusy(false);
    if (r.ok) onDone(t("admin.grs.proposed"));
    else setError(errorText(r.body));
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={decision === "ADOPTED" ? t("admin.grs.adoptTitle") : t("admin.grs.declineTitle")}
        description={t("admin.grs.adoptHint")}
        closeLabel={t("common.close")}
        className="max-h-[92vh] w-[min(96vw,40rem)] overflow-y-auto"
      >
        <div className="flex flex-col gap-4">
          {decision === "ADOPTED" ? (
            <Field label={t("admin.grs.ownDate")} hint={t("admin.grs.ownDateHint")} required>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("admin.grs.resolutionRef")}>
              <Input value={ref} onChange={(e) => setRef(e.target.value)} />
            </Field>
            <Field label={t("admin.grs.resolutionDate")}>
              <Input type="date" value={refDate} onChange={(e) => setRefDate(e.target.value)} />
            </Field>
          </div>
          <Field label={t("admin.reason")} required={decision === "DECLINED"}>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <h3 className="font-semibold">{t("admin.grs.impact")}</h3>
          {(impact.data ?? []).length === 0 ? (
            <p className="text-ink-muted">{t("admin.grs.noImpact")}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {(impact.data ?? []).map((d, i) => (
                <li key={i}>
                  {t("admin.grs.impactLine", {
                    rule: keyLabel(d.ruleKey),
                    date: ddmmyyyy(d.from),
                    before: valueText(d.ruleKey, d.before),
                    after: valueText(d.ruleKey, d.after),
                  })}
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-ink-muted">{t("admin.grs.impactPensioners")}</p>
          {error ? <Notice kind="error">{error}</Notice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              {t("admin.cancel")}
            </Button>
            <Button loading={busy} onClick={() => void submit()}>
              {t("admin.grs.sendForApproval")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function InForceTab() {
  const t = useTranslations();
  const [date, setDate] = useState(istToday());
  const [category, setCategory] = useState("");
  const catalogue = useResource<RuleCatalogueEntry[]>("/rules/catalogue");
  const { keyLabel, valueText } = useRuleText(catalogue.data);
  const list = useResource<RuleInForceView[]>(
    `/rules/in-force?date=${date}${category ? `&category=${category}` : ""}`,
  );
  const labels = useTableLabels(t("admin.grs.tabInForce"));
  const columns = useMemo<ColumnDef<RuleInForceView, unknown>[]>(
    () => [
      {
        id: "rule",
        header: t("admin.grs.rule"),
        accessorFn: (r) => keyLabel(r.ruleKey),
        enableHiding: false,
      },
      {
        id: "value",
        header: t("admin.grs.value"),
        accessorFn: (r) => valueText(r.ruleKey, r.value),
      },
      {
        id: "period",
        header: t("admin.grs.period"),
        enableSorting: false,
        cell: (c) => (
          <span className="whitespace-nowrap">
            <DateText value={c.row.original.effectiveFrom} /> –{" "}
            {c.row.original.effectiveTo ? (
              <DateText value={c.row.original.effectiveTo} />
            ) : (
              t("admin.grs.open_ended")
            )}
          </span>
        ),
        meta: { hideBelow: "md" },
      },
      {
        id: "gr",
        header: t("admin.grs.basis"),
        accessorFn: (r) => (r.gr ? `${r.gr.grNo}` : "—"),
        cell: (c) => {
          const g = c.row.original.gr;
          if (!g) return "—";
          return (
            <span className="text-sm">
              {g.kind === "BASE" && g.grNo.startsWith("BASELINE") ? null : (
                <span className="font-mono">{shorten(g.grNo)}</span>
              )}
              <span className="block text-ink-muted">{t(`admin.grs.basisKind.${g.kind}`)}</span>
            </span>
          );
        },
      },
      {
        id: "confidence",
        header: t("admin.grs.confidence"),
        accessorFn: (r) => (r.confidence ? t(`admin.grs.conf.${r.confidence}`) : "—"),
        meta: { hideBelow: "lg" },
      },
    ],
    [t, keyLabel, valueText],
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <Field compact label={t("admin.grs.eventDate")} className="w-56">
          <Input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </Field>
        <Field compact label={t("admin.grs.category")} className="w-64">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t("admin.grs.allCategories")}</option>
            {PENSION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`wf.category.${c}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <DataTable
        columns={columns}
        data={list.data ?? []}
        getRowId={(r) => `${r.ruleKey}|${r.category ?? ""}`}
        labels={labels}
      />
    </div>
  );
}
