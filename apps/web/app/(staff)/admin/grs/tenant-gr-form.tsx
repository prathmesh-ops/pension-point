"use client";

/**
 * Record a GR (old or new) with the rules it changes (brief Part 3 §3.1). Saved as a draft; the
 * maker submits it and a second user approves. Each rule change picks a key from the engine's
 * catalogue, so every value has the right shape: a rate, an amount, an option, a table.
 */
import {
  GR_TYPES,
  PENSION_CATEGORIES,
  REVISION_METHODS,
  type PayCommissionView,
  type RuleCatalogueEntry,
  type TenantGrView,
} from "@pp/shared";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
} from "@pp/ui";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Notice, useAdmin, useErrorText, useResource } from "../admin-kit";

interface ChangeRow {
  ruleKey: string;
  category: string;
  value: string;
  effectiveFrom: string;
  effectiveTo: string;
}

const emptyRow = (): ChangeRow => ({
  ruleKey: "",
  category: "",
  value: "",
  effectiveFrom: "",
  effectiveTo: "",
});

function toText(v: unknown, kind: string | undefined): string {
  if (v === null || v === undefined) return "";
  if (kind === "RATE") return String(Number((Number(v) * 100).toFixed(6)));
  if (typeof v === "object") return JSON.stringify(v, null, 1);
  return String(v);
}

function fromText(text: string, kind: string | undefined): unknown {
  const s = text.trim();
  if (s === "") return null;
  switch (kind) {
    case "RATE":
      return Number(s) / 100;
    case "AMOUNT":
    case "NUMBER":
      return Number(s);
    case "BOOLEAN":
      return s === "true";
    case "TABLE":
    case "JSON":
      try {
        return JSON.parse(s);
      } catch {
        return s;
      }
    default:
      return s;
  }
}

const fieldProps = { compact: true as const };

export function TenantGrForm({
  active,
  catalogue,
  initial,
  mode = "create",
  variant = "dialog",
  onCancel,
  onSaved,
}: {
  active: boolean;
  catalogue: RuleCatalogueEntry[];
  initial?: TenantGrView;
  mode?: "create" | "edit" | "amend";
  /** Page layout uses cards; dialog stays compact inside the modal. */
  variant?: "page" | "dialog";
  onCancel: () => void;
  onSaved: (text: string) => void;
}) {
  const t = useTranslations();
  const payList = useResource<PayCommissionView[]>("/pay-commissions");
  const payCodes = [...new Set((payList.data ?? []).map((p) => p.code))];
  const { call } = useAdmin();
  const errorText = useErrorText();
  const byKey = useMemo(() => new Map(catalogue.map((c) => [c.key, c])), [catalogue]);
  const keyLabel = (key: string) =>
    t.has(`admin.grs.key.${key}`) ? t(`admin.grs.key.${key}`) : key.replace(/_/g, " ");

  const [f, setF] = useState({
    kind: "STATE_GR",
    grNo: "",
    grDate: "",
    subjectEn: "",
    subjectMr: "",
    issuingAuthority: "",
    grType: "DR",
    payCommission: "",
    effectiveFrom: "",
    effectiveTo: "",
    resolutionRef: "",
    resolutionDate: "",
    summaryEn: "",
    appliesTo: "NEW_CASES_AND_EXISTING",
    appliesCategories: [] as string[],
    revisionMethod: "",
    revisionMultiplier: "",
    arrearsFrom: "",
    revisedPpo: false,
  });
  const [rows, setRows] = useState<ChangeRow[]>([emptyRow()]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!active) return;
    setError(null);
    if (initial) {
      setF({
        kind: initial.kind,
        grNo: initial.grNo,
        grDate: initial.grDate,
        subjectEn: initial.subjectEn,
        subjectMr: initial.subjectMr ?? "",
        issuingAuthority: initial.issuingAuthority ?? "",
        grType: initial.grType,
        payCommission: initial.payCommission ?? "",
        effectiveFrom: initial.effectiveFrom,
        effectiveTo: initial.effectiveTo ?? "",
        resolutionRef: initial.resolutionRef ?? "",
        resolutionDate: initial.resolutionDate ?? "",
        summaryEn: initial.summaryEn ?? "",
        appliesTo: initial.appliesTo,
        appliesCategories: initial.appliesCategories,
        revisionMethod: initial.revisionMethod ?? "",
        revisionMultiplier: initial.revisionMultiplier ?? "",
        arrearsFrom: initial.arrearsFrom ?? "",
        revisedPpo: initial.revisedPpo,
      });
      setRows(
        initial.ruleChanges.length
          ? initial.ruleChanges.map((c) => ({
              ruleKey: c.ruleKey,
              category: c.category ?? "",
              value: toText(c.value, byKey.get(c.ruleKey)?.kind),
              effectiveFrom: c.effectiveFrom ?? "",
              effectiveTo: c.effectiveTo ?? "",
            }))
          : [emptyRow()],
      );
    } else {
      setRows([emptyRow()]);
    }
  }, [active, initial, byKey]);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const setRow = (i: number, patch: Partial<ChangeRow>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function save() {
    setBusy(true);
    setError(null);
    const body = {
      kind: f.kind,
      grNo: f.grNo,
      grDate: f.grDate,
      subjectEn: f.subjectEn,
      ...(f.subjectMr ? { subjectMr: f.subjectMr } : {}),
      ...(f.issuingAuthority ? { issuingAuthority: f.issuingAuthority } : {}),
      grType: f.grType,
      payCommission: f.payCommission || null,
      effectiveFrom: f.effectiveFrom,
      effectiveTo: f.effectiveTo || null,
      ...(f.resolutionRef ? { resolutionRef: f.resolutionRef } : {}),
      resolutionDate: f.resolutionDate || null,
      ...(f.summaryEn ? { summaryEn: f.summaryEn } : {}),
      appliesTo: f.appliesTo,
      appliesCategories: f.appliesCategories,
      revisionMethod: f.revisionMethod || null,
      revisionMultiplier: f.revisionMultiplier ? Number(f.revisionMultiplier) : null,
      arrearsFrom: f.arrearsFrom || null,
      revisedPpo: f.revisedPpo,
      ruleChanges: rows
        .filter((r) => r.ruleKey)
        .map((r) => ({
          ruleKey: r.ruleKey,
          ...(r.category ? { category: r.category } : {}),
          value: fromText(r.value, byKey.get(r.ruleKey)?.kind),
          ...(r.effectiveFrom ? { effectiveFrom: r.effectiveFrom } : {}),
          ...(r.effectiveTo ? { effectiveTo: r.effectiveTo } : {}),
        })),
      ...(mode === "edit" && initial ? { version: initial.version } : {}),
    };
    const r =
      mode === "edit" && initial
        ? await call(`/rules/tenant-grs/${initial.id}`, { method: "PUT", body })
        : mode === "amend" && initial
          ? await call(`/rules/tenant-grs/${initial.id}/amend`, { method: "POST", body })
          : await call("/rules/tenant-grs", { method: "POST", body });
    setBusy(false);
    if (r.ok) onSaved(t("admin.grs.savedDraft"));
    else setError(errorText(r.body));
  }

  const groups = useMemo(() => {
    const m = new Map<string, RuleCatalogueEntry[]>();
    for (const c of catalogue) m.set(c.group, [...(m.get(c.group) ?? []), c]);
    return [...m.entries()];
  }, [catalogue]);

  if (!active) return null;

  const shell = (inner: ReactNode) => (
    <div
      className={
        variant === "page" ? "mx-auto flex w-full max-w-4xl flex-col gap-4" : "flex flex-col gap-4"
      }
    >
      {inner}
    </div>
  );

  const section = (title: string, body: ReactNode, hint?: string) =>
    variant === "page" ? (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">{body}</CardContent>
      </Card>
    ) : (
      <fieldset className="flex flex-col gap-3 rounded-md border border-line p-3">
        <legend className="px-1 font-semibold">{title}</legend>
        {hint ? <p className="text-sm text-ink-muted">{hint}</p> : null}
        {body}
      </fieldset>
    );

  const details = (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field {...fieldProps} label={t("admin.grs.kind")} required>
              <Select value={f.kind} onChange={(e) => set("kind", e.target.value)}>
                <option value="STATE_GR">{t("admin.grs.kinds.STATE_GR")}</option>
                <option value="LOCAL_RESOLUTION">{t("admin.grs.kinds.LOCAL_RESOLUTION")}</option>
              </Select>
            </Field>
            <Field {...fieldProps} label={t("admin.grs.type")} required>
              <Select value={f.grType} onChange={(e) => set("grType", e.target.value)}>
                {GR_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {t(`admin.grs.types.${x}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field {...fieldProps} label={t("admin.grs.grNo")} required>
              <Input value={f.grNo} onChange={(e) => set("grNo", e.target.value)} />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.grDate")} required>
              <Input type="date" value={f.grDate} onChange={(e) => set("grDate", e.target.value)} />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.subject")} required className="sm:col-span-2">
              <Input value={f.subjectEn} onChange={(e) => set("subjectEn", e.target.value)} />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.subjectMr")} className="sm:col-span-2">
              <Input
                value={f.subjectMr}
                onChange={(e) => set("subjectMr", e.target.value)}
                lang="mr"
              />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.department")}>
              <Input
                value={f.issuingAuthority}
                onChange={(e) => set("issuingAuthority", e.target.value)}
              />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.payCommission")}>
              <Select
                value={f.payCommission}
                onChange={(e) => set("payCommission", e.target.value)}
              >
                <option value="">—</option>
                {payCodes.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </Select>
            </Field>
            <Field {...fieldProps} label={t("admin.grs.effective")} hint={t("admin.grs.effectiveHint")} required>
              <Input
                type="date"
                value={f.effectiveFrom}
                onChange={(e) => set("effectiveFrom", e.target.value)}
              />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.effectiveTo")}>
              <Input
                type="date"
                value={f.effectiveTo}
                onChange={(e) => set("effectiveTo", e.target.value)}
              />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.resolutionRef")}>
              <Input
                value={f.resolutionRef}
                onChange={(e) => set("resolutionRef", e.target.value)}
              />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.resolutionDate")}>
              <Input
                type="date"
                value={f.resolutionDate}
                onChange={(e) => set("resolutionDate", e.target.value)}
              />
            </Field>
            <Field {...fieldProps} label={t("admin.grs.summary")} className="sm:col-span-2">
              <Textarea
                className="!min-h-[5.5rem]"
                rows={2}
                value={f.summaryEn}
                onChange={(e) => set("summaryEn", e.target.value)}
              />
            </Field>
    </div>
  );

  const applicability = (
    <>
            <Field {...fieldProps} label={t("admin.grs.appliesTo")}>
              <Select value={f.appliesTo} onChange={(e) => set("appliesTo", e.target.value)}>
                <option value="NEW_CASES_AND_EXISTING">
                  {t("admin.grs.appliesToValues.NEW_CASES_AND_EXISTING")}
                </option>
                <option value="NEW_CASES_ONLY">
                  {t("admin.grs.appliesToValues.NEW_CASES_ONLY")}
                </option>
              </Select>
            </Field>
            <div>
              <p className="text-sm font-semibold">{t("admin.grs.categories")}</p>
              {variant === "dialog" ? (
                <p className="text-sm text-ink-muted">{t("admin.grs.categoriesHint")}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-3">
                {PENSION_CATEGORIES.map((c) => (
                  <label key={c} className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-5 w-5"
                      checked={f.appliesCategories.includes(c)}
                      onChange={(e) =>
                        set(
                          "appliesCategories",
                          e.target.checked
                            ? [...f.appliesCategories, c]
                            : f.appliesCategories.filter((x) => x !== c),
                        )
                      }
                    />
                    {t(`wf.category.${c}`)}
                  </label>
                ))}
              </div>
            </div>
            {f.appliesTo === "NEW_CASES_AND_EXISTING" ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field {...fieldProps} label={t("admin.grs.revisionMethod")} hint={t("admin.grs.revisionHint")}>
                  <Select
                    value={f.revisionMethod}
                    onChange={(e) => set("revisionMethod", e.target.value)}
                  >
                    <option value="">{t("admin.grs.methods.NONE")}</option>
                    {REVISION_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {t(`admin.grs.methods.${m}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field {...fieldProps} label={t("admin.grs.multiplier")} reserveHintSpace>
                  <Input
                    inputMode="decimal"
                    value={f.revisionMultiplier}
                    onChange={(e) => set("revisionMultiplier", e.target.value)}
                  />
                </Field>
                <Field {...fieldProps} label={t("admin.grs.arrearsFrom")} reserveHintSpace>
                  <Input
                    type="date"
                    value={f.arrearsFrom}
                    onChange={(e) => set("arrearsFrom", e.target.value)}
                  />
                </Field>
              </div>
            ) : null}
    </>
  );

  const changes = (
    <>
            {rows.map((r, i) => {
              const def = byKey.get(r.ruleKey);
              return (
                <div
                  key={i}
                  className="grid grid-cols-1 gap-3 border-b border-line pb-3 md:grid-cols-6"
                >
                  <Field {...fieldProps} label={t("admin.grs.rule")} className="md:col-span-2">
                    <Select
                      value={r.ruleKey}
                      onChange={(e) => setRow(i, { ruleKey: e.target.value, value: "" })}
                    >
                      <option value="">{t("admin.choose")}</option>
                      {groups.map(([g, items]) => (
                        <optgroup key={g} label={t(`admin.grs.groups.${g}`)}>
                          {items.map((c) => (
                            <option key={c.key} value={c.key}>
                              {keyLabel(c.key)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </Select>
                  </Field>
                  <Field
                    {...fieldProps}
                    label={t("admin.grs.value")}
                    hint={def ? t(`admin.grs.kindHint.${def.kind}`) : undefined}
                    className="md:col-span-2"
                  >
                    {def?.kind === "OPTION" ? (
                      <Select
                        value={r.value}
                        onChange={(e) => setRow(i, { value: e.target.value })}
                      >
                        <option value="">{t("admin.grs.notSet")}</option>
                        {def.options?.map((o) => (
                          <option key={o.code} value={o.code}>
                            {o.label}
                          </option>
                        ))}
                      </Select>
                    ) : def?.kind === "BOOLEAN" ? (
                      <Select
                        value={r.value}
                        onChange={(e) => setRow(i, { value: e.target.value })}
                      >
                        <option value="">{t("admin.grs.notSet")}</option>
                        <option value="true">{t("admin.yes")}</option>
                        <option value="false">{t("admin.no")}</option>
                      </Select>
                    ) : def?.kind === "TABLE" || def?.kind === "JSON" ? (
                      <Textarea
                        className="!min-h-[5.5rem]"
                        rows={3}
                        value={r.value}
                        onChange={(e) => setRow(i, { value: e.target.value })}
                      />
                    ) : (
                      <Input
                        inputMode="decimal"
                        value={r.value}
                        onChange={(e) => setRow(i, { value: e.target.value })}
                      />
                    )}
                  </Field>
                  <Field {...fieldProps} label={t("admin.grs.category")}>
                    <Select
                      value={r.category}
                      onChange={(e) => setRow(i, { category: e.target.value })}
                    >
                      <option value="">{t("admin.grs.asAbove")}</option>
                      {PENSION_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {t(`wf.category.${c}`)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="flex items-end">
                    <Button
                      variant="ghost"
                      onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                    >
                      {t("admin.grs.removeRow")}
                    </Button>
                  </div>
                  <Field
                    {...fieldProps}
                    label={t("admin.grs.changeFrom")}
                    hint={t("admin.grs.changeFromHint")}
                    className="md:col-span-2"
                  >
                    <Input
                      type="date"
                      value={r.effectiveFrom}
                      onChange={(e) => setRow(i, { effectiveFrom: e.target.value })}
                    />
                  </Field>
                  <Field {...fieldProps} label={t("admin.grs.changeTo")} className="md:col-span-2">
                    <Input
                      type="date"
                      value={r.effectiveTo}
                      onChange={(e) => setRow(i, { effectiveTo: e.target.value })}
                    />
                  </Field>
                </div>
              );
            })}
            <div>
              <Button variant="outline" onClick={() => setRows((rs) => [...rs, emptyRow()])}>
                {t("admin.grs.addRow")}
              </Button>
            </div>
    </>
  );

  return shell(
    <>
      {section(t("admin.grs.sectionDetails"), details)}
      {section(
        t("admin.grs.applicability"),
        applicability,
        variant === "page" ? t("admin.grs.categoriesHint") : undefined,
      )}
      {section(
        t("admin.grs.changes"),
        changes,
        variant === "page" ? t("admin.grs.changesHint") : undefined,
      )}
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="ghost" onClick={onCancel}>
          {t("admin.cancel")}
        </Button>
        <Button loading={busy} onClick={() => void save()}>
          {t("admin.grs.saveDraft")}
        </Button>
      </div>
    </>,
  );
}

export function TenantGrDialog({
  open,
  onOpenChange,
  catalogue,
  initial,
  mode = "create",
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  catalogue: RuleCatalogueEntry[];
  initial?: TenantGrView;
  mode?: "create" | "edit" | "amend";
  onSaved: (text: string) => void;
}) {
  const t = useTranslations();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={
          mode === "amend"
            ? t("admin.grs.amendTitle")
            : mode === "edit"
              ? t("admin.grs.editTitle")
              : t("admin.grs.recordTitle")
        }
        description={t("admin.grs.recordHint")}
        closeLabel={t("common.close")}
        className="max-h-[92vh] w-[min(96vw,60rem)] overflow-y-auto"
      >
        <TenantGrForm
          active={open}
          catalogue={catalogue}
          {...(initial ? { initial } : {})}
          mode={mode}
          onCancel={() => onOpenChange(false)}
          onSaved={onSaved}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Full-page record GR (sidebar route /admin/grs/record). */
export function TenantGrRecordScreen() {
  const t = useTranslations();
  const router = useRouter();
  const { can } = useAdmin();
  const catalogue = useResource<RuleCatalogueEntry[]>("/rules/catalogue");

  if (!can("rules.edit")) {
    return <p className="text-ink-muted">{t("admin.noAccess")}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow={t("admin.eyebrow")} title={t("admin.nav.grRecord")} />
      <p className="max-w-2xl text-sm text-ink-muted">{t("admin.grs.recordIntroShort")}</p>
      {catalogue.loading && !catalogue.data ? (
        <p className="text-ink-muted">{t("wf.loading")}</p>
      ) : catalogue.data ? (
        <TenantGrForm
          active
          variant="page"
          catalogue={catalogue.data}
          mode="create"
          onCancel={() => router.push("/admin/grs")}
          onSaved={() => router.push("/admin/grs?saved=draft")}
        />
      ) : (
        <Notice kind="error">{t("wf.loadFailed")}</Notice>
      )}
    </div>
  );
}
