"use client";

/**
 * The full pension case intake (story 1.10, PP-4-1..4-8): a multi-step form whose fields,
 * mandatory rules, labels and step order come from the tenant's intake configuration (D-19).
 * Every step saves a draft; live figures (qualifying service, average emoluments, estimate)
 * come from the rules engine through /cases/preview, and the review step lists what still
 * blocks submission.
 */
import {
  APPOINTMENT_NATURES,
  CASE_SOURCES,
  DEATH_TYPES,
  DOB_PROOF_TYPES,
  DUES_CERTIFICATE_TYPES,
  CHECK_STATUSES,
  EMPLOYEE_GROUPS,
  FIXATION_REASONS,
  MARITAL_STATUSES,
  PAY_COMMISSION_CODES,
  type PayCommissionCode,
  PENSIONER_TYPES,
  PENSION_SCHEMES,
  PROCEEDINGS_KINDS,
  RECOVERY_SOURCES,
  RECOVERY_TYPES,
  RELATIONS,
  SERVICE_BODY_TYPES,
  TRANSACTION_TYPES,
  INTAKE_STEPS,
  intakeStructuralIssues,
  isVisible,
  monthsEnding,
  payRowTotal,
  type Address,
  type CaseDetails,
  type PayConcordanceRowView,
  type DocumentCheck,
  type DuesCertificate,
  type FamilyMember,
  type IntakeConfig,
  type IntakeStep,
  type PayFixation,
  type PayMonth,
  type ReadinessCore,
  type ReadinessIssue,
  type Recovery,
  type ServiceBreak,
  type ServicePeriod,
} from "@pp/shared";
import { Button, Card, CardContent, DatePicker, ErrorSummary, Money, SelectMenu, cn } from "@pp/ui";
import { AlertTriangle, Calculator, CircleDot } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { call, useApiErrorText, useResource, type ApiErrorBody } from "../../../../lib/use-api";
import { PayConcordancePanel } from "./pay-concordance-panel";
import { formatBlockedCode, formatServicePeriod } from "../../../../components/calc/calc-display";
import { PayLevelFields } from "./pay-level-fields";
import { sanitizePayMonthRow } from "./pay-level-options";
import { suggestMarathiNameFromEnglish } from "./name-transliterate";
import { IntakeFormToolbar } from "./intake-form-toolbar";
import { IntakeStepHeader, IntakeStepNav, IntakeStepProgress } from "./intake-step-nav";
import { F, Group, IntakeContext, Rows, fid, useIssueText, type Column } from "./kit";

// ---------------------------------------------------------------- state

export interface Core {
  category: string;
  transactionType: string;
  departmentId: string;
  employeeNo: string;
  employeeName: string;
  designationName: string;
  gender: string;
  dateOfBirth: string;
  dateOfJoining: string;
  eventDate: string;
  commutationPct: string;
  commutationPaymentDate: string;
  deathType: string;
  bankIfsc: string;
  bankAccountLast4: string;
}

function todayIsoLocal(): string {
  const n = new Date();
  const y = n.getFullYear();
  const m = String(n.getMonth() + 1).padStart(2, "0");
  const d = String(n.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function nextIsoDay(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

const EMPTY_DETAILS: CaseDetails = {
  header: { scheme: "OPS", applicationDate: todayIsoLocal() },
};

const EMPTY_CORE: Core = {
  category: "SUPERANNUATION",
  transactionType: "NEW",
  departmentId: "",
  employeeNo: "",
  employeeName: "",
  designationName: "",
  gender: "",
  dateOfBirth: "",
  dateOfJoining: "",
  eventDate: "",
  commutationPct: "",
  commutationPaymentDate: "",
  deathType: "IN_SERVICE",
  bankIfsc: "",
  bankAccountLast4: "",
};

/** Loaded case (GET /cases/:id) in the shape the wizard needs. */
export interface LoadedCase {
  case: {
    id: string;
    caseNo: string;
    transactionType: string;
    category: string;
    departmentId: string;
    employeeNo: string | null;
    employeeName: string;
    designationName: string | null;
    gender: string | null;
    dateOfBirth: string;
    dateOfJoining: string;
    eventDate: string;
    commutationPct: number | null;
    commutationPaymentDate: string | null;
    deathType: string | null;
    bankIfsc: string | null;
    bankAccountLast4: string | null;
    version: number;
  };
  details: CaseDetails;
  canEdit: boolean;
  intake: { intake: IntakeConfig; issues: ReadinessIssue[]; documents: DocType[]; rules: Rules };
}

interface DocType {
  code: string;
  nameEn: string;
  nameMr: string | null;
  mandatory: boolean;
}
interface Rules {
  avgPayMonths: number | null;
  breakTypes: { code: string; label: string; qualifying: boolean }[];
  commutationMaxPct: number | null;
}
interface FormOptions {
  departments: { id: string; name_en: string; name_mr?: string | null }[];
  designations: { id: string; code: string; name_en: string; name_mr?: string | null }[];
  categories: string[];
  intake: IntakeConfig;
  rules: Rules;
  documents: DocType[];
}
interface Preview {
  status: "OK" | "BLOCKED";
  blockedCode: string | null;
  summary: Record<string, string | number | null>;
  qualifyingService: {
    gross_service: Ymd;
    non_qualifying: Ymd;
    qualifying_service: Ymd;
    half_year_units: number;
  } | null;
  issues: ReadinessIssue[];
  rules: Rules;
}
interface Ymd {
  years: number;
  months: number;
  days: number;
}

function coreFrom(c: LoadedCase["case"]): Core {
  return {
    category: c.category,
    transactionType: c.transactionType ?? "NEW",
    departmentId: c.departmentId,
    employeeNo: c.employeeNo ?? "",
    employeeName: c.employeeName,
    designationName: c.designationName ?? "",
    gender: c.gender ?? "",
    dateOfBirth: c.dateOfBirth,
    dateOfJoining: c.dateOfJoining,
    eventDate: c.eventDate,
    commutationPct: c.commutationPct ? String(Math.round(c.commutationPct * 10000) / 100) : "",
    commutationPaymentDate: c.commutationPaymentDate ?? "",
    deathType: c.deathType ?? "IN_SERVICE",
    bankIfsc: c.bankIfsc ?? "",
    bankAccountLast4: c.bankAccountLast4 ?? "",
  };
}

/** Removes nulls/empty strings so draft saves stay within the schema and small. */
function clean<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clean) as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      if (x === null || x === undefined || x === "") continue;
      out[k] = clean(x);
    }
    return out as T;
  }
  return v;
}

function readinessCore(core: Core): ReadinessCore {
  return {
    category: core.category,
    employeeNo: core.employeeNo || null,
    dateOfBirth: core.dateOfBirth,
    dateOfJoining: core.dateOfJoining,
    eventDate: core.eventDate,
    commutationPct:
      core.commutationPct && core.category !== "FAMILY" ? Number(core.commutationPct) / 100 : null,
    bankIfsc: core.bankIfsc || null,
    bankAccountLast4: core.bankAccountLast4 || null,
  };
}

function mergeIssues(...lists: ReadinessIssue[][]): ReadinessIssue[] {
  const map = new Map<string, ReadinessIssue>();
  for (const list of lists) {
    for (const i of list) map.set(`${i.field}:${i.code}:${i.severity}`, i);
  }
  return [...map.values()];
}

/** API body (core + details) from the wizard state. */
function body(core: Core, d: CaseDetails) {
  const family = core.category === "FAMILY";
  const claimant = d.family?.members?.find((m) => m.isClaimant);
  const retirementPay = payRowTotal(d.pay);
  const months = [...(d.pay?.months ?? [])].sort((a, b) => a.month.localeCompare(b.month));
  const commutationPct =
    !family && d.commutation?.opted !== false && core.commutationPct
      ? Number(core.commutationPct) / 100
      : null;
  return {
    category: core.category,
    transactionType: core.transactionType || "NEW",
    departmentId: core.departmentId,
    employeeNo: core.employeeNo || null,
    employeeName: core.employeeName,
    designationName: core.designationName || null,
    gender: core.gender || null,
    dateOfBirth: core.dateOfBirth,
    dateOfJoining: core.dateOfJoining,
    eventDate: core.eventDate,
    lastPay: retirementPay,
    monthlyPay: months.length === 10 ? months.map((m) => payRowTotal(m)) : null,
    commutationPct,
    commutationPaymentDate:
      commutationPct && core.commutationPaymentDate ? core.commutationPaymentDate : null,
    deathType: family ? core.deathType || "IN_SERVICE" : null,
    claimantName: family ? (claimant?.name ?? null) : null,
    bankIfsc: core.bankIfsc ? core.bankIfsc.toUpperCase() : null,
    bankAccountLast4: core.bankAccountLast4 || null,
    details: clean({
      ...d,
      family: { ...d.family, ...(family ? { deathType: core.deathType } : {}) },
    }),
  };
}

/** Readiness issue → wizard step. */
export function stepOf(i: ReadinessIssue): IntakeStep {
  if (i.field.startsWith("case.") || i.field.startsWith("header."))
    return i.field === "header.payCommissionCode" && i.section === "pay" ? "pay" : "employee";
  if (i.field.startsWith("personal."))
    return i.field === "personal.sevaarthId" || i.field === "personal.nameMr"
      ? "employee"
      : "personal";
  if (i.field.startsWith("gratuity.") || i.field.startsWith("commutation.")) return "commutation";
  if (i.field.startsWith("dues")) return "recoveries";
  const s = i.section as string;
  return (INTAKE_STEPS as readonly string[]).includes(s) ? (s as IntakeStep) : "employee";
}

const ymd = (p: Ymd | undefined, t: (k: string, v?: Record<string, number | string>) => string) =>
  formatServicePeriod(p, t);

// ---------------------------------------------------------------- component

export function IntakeWizard({
  loaded,
  initialStep,
  prefill,
}: {
  loaded?: LoadedCase;
  initialStep?: string;
  prefill?: Partial<Core> & { payCommissionCode?: string };
}) {
  const t = useTranslations("intake");
  const tw = useTranslations("wf");
  const locale = useLocale();
  const router = useRouter();
  const errorText = useApiErrorText();
  const opts = useResource<FormOptions>("/cases/form-options");
  const [caseId, setCaseId] = useState(loaded?.case.id ?? null);
  const [version, setVersion] = useState(loaded?.case.version ?? 0);
  const [core, setCore] = useState<Core>(
    loaded ? coreFrom(loaded.case) : { ...EMPTY_CORE, ...(prefill ?? {}) },
  );
  const [d, setD] = useState<CaseDetails>(
    loaded?.details ??
      (prefill?.payCommissionCode
        ? {
            ...EMPTY_DETAILS,
            header: {
              ...EMPTY_DETAILS.header,
              payCommissionCode: prefill.payCommissionCode as PayCommissionCode,
            },
          }
        : EMPTY_DETAILS),
  );
  const [issues, setIssues] = useState<ReadinessIssue[]>(loaded?.intake.issues ?? []);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ fieldId: string; message: string }[]>([]);
  const readOnly = loaded ? !loaded.canEdit : false;

  const config = loaded?.intake.intake ?? opts.data?.intake ?? null;
  const localStructural = useMemo(() => {
    if (!config) return [];
    const shown = (k: string) => isVisible(config, k);
    return intakeStructuralIssues(readinessCore(core), d, { shown });
  }, [config, core, d]);
  const displayIssues = useMemo(
    () => mergeIssues(localStructural, issues),
    [localStructural, issues],
  );
  const rules = preview?.rules ?? loaded?.intake.rules ?? opts.data?.rules ?? null;
  const documents = loaded?.intake.documents ?? opts.data?.documents ?? [];
  const steps: IntakeStep[] = useMemo(() => {
    const s = config?.steps ?? [...INTAKE_STEPS];
    return s.filter((x) => {
      if (x === "otherBenefits") return false;
      if (x === "recoveries")
        return !config || isVisible(config, "recoveries") || isVisible(config, "dues");
      if (x === "documents") return !config || isVisible(config, "documents");
      return true;
    });
  }, [config]);
  const [step, setStep] = useState<IntakeStep>(
    (steps as string[]).includes(initialStep ?? "") ? (initialStep as IntakeStep) : "employee",
  );
  const goStep = (s: IntakeStep) => {
    setStep(s);
    if (caseId) router.replace(`/cases/${caseId}/intake?step=${s}`, { scroll: false });
  };
  const family = core.category === "FAMILY";

  const pensionCommencementManual = useRef(
    Boolean(loaded?.details.header?.pensionCommencementDate),
  );

  const nameMrManual = useRef(
    Boolean(
      loaded?.details.personal?.nameMr &&
      loaded.details.personal.nameMr !==
        suggestMarathiNameFromEnglish(loaded.case.employeeName ?? ""),
    ),
  );

  const setC =
    <K extends keyof Core>(k: K) =>
    (v: string | number | boolean | null) => {
      setCore((x) => ({ ...x, [k]: v === null ? "" : String(v) }));
      setDirty(true);
    };

  const setEmployeeName = (v: string | number | boolean | null) => {
    const name = v === null ? "" : String(v);
    setCore((x) => ({ ...x, employeeName: name }));
    setDirty(true);
    if (nameMrManual.current) return;
    const suggested = suggestMarathiNameFromEnglish(name);
    setD((x) => ({
      ...x,
      personal: { ...(x.personal ?? {}), nameMr: suggested || null },
    }));
  };
  const setSec =
    <S extends keyof CaseDetails>(s: S) =>
    (k: string) =>
    (v: unknown) => {
      setD((x) => ({ ...x, [s]: { ...((x[s] as object) ?? {}), [k]: v } }));
      setDirty(true);
    };
  const setList =
    <S extends "recoveries" | "dues" | "documents">(s: S) =>
    (rows: NonNullable<CaseDetails[S]>) => {
      setD((x) => ({ ...x, [s]: rows }));
      setDirty(true);
    };
  const header = setSec("header");
  const personal = setSec("personal");
  const service = setSec("service");
  const pay = setSec("pay");
  const fam = setSec("family");
  const bank = setSec("bank");
  const comm = setSec("commutation");
  const grat = setSec("gratuity");
  const other = setSec("otherBenefits");

  // Live preview (debounced) once the dates that drive the rules are known.
  const canPreview = !!(
    core.dateOfBirth &&
    core.dateOfJoining &&
    core.eventDate &&
    core.departmentId
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (pensionCommencementManual.current || !core.eventDate) return;
    const next = nextIsoDay(core.eventDate);
    if (!next) return;
    const cur = d.header?.pensionCommencementDate;
    if (cur === next) return;
    setD((x) => ({
      ...x,
      header: { ...(x.header ?? {}), pensionCommencementDate: next },
    }));
  }, [core.eventDate, d.header?.pensionCommencementDate]);

  useEffect(() => {
    if (
      !canPreview ||
      core.dateOfJoining <= core.dateOfBirth ||
      core.eventDate < core.dateOfJoining
    )
      return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const b = body(core, d);
      const r = await call<Preview>(`/cases/preview${caseId ? `?caseId=${caseId}` : ""}`, {
        method: "POST",
        body: { ...b, employeeName: b.employeeName || "—" },
      });
      if (r.ok) {
        setPreview(r.body);
        setIssues(r.body.issues);
      }
    }, 600);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [core, d, caseId, canPreview]);

  const save = async (next?: IntakeStep) => {
    const missing: { fieldId: string; message: string }[] = [];
    const need: [keyof Core, string][] = [
      ["departmentId", "case.department"],
      ["employeeName", "case.employeeName"],
      ["dateOfBirth", "case.dateOfBirth"],
      ["dateOfJoining", "case.dateOfJoining"],
      ["eventDate", family ? "case.eventDateDeath" : "case.eventDate"],
    ];
    for (const [k, l] of need)
      if (!core[k])
        missing.push({
          fieldId: fid(`case.${k}`),
          message: t("ready.required", { field: t(`f.${l}`) }),
        });
    const rCore = readinessCore(core);
    for (const i of intakeStructuralIssues(rCore, d)) {
      if (i.field.startsWith("case.")) {
        missing.push({ fieldId: fid(i.field), message: t(`ready.${i.code}`) });
      }
    }
    setErrors(missing);
    if (missing.length) {
      goStep("employee");
      return;
    }
    setBusy(true);
    const b = body(core, d);
    const r = caseId
      ? await call<LoadedCase>(`/cases/${caseId}`, { method: "PUT", body: { data: b, version } })
      : await call<{ id: string }>("/cases", { method: "POST", body: b });
    setBusy(false);
    if (!r.ok) {
      const e = r.body as ApiErrorBody;
      setErrors(
        e.details?.fields?.map((f) => ({
          fieldId: fid(f.path),
          message: `${f.path}: ${f.message}`,
        })) ?? [{ fieldId: fid("case.employeeName"), message: errorText(e) }],
      );
      return;
    }
    setDirty(false);
    setSavedAt(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
    if (!caseId) {
      const id = (r.body as { id: string }).id;
      router.replace(`/cases/${id}/intake?step=${next ?? "personal"}`);
      setCaseId(id);
      setVersion(1);
      return;
    }
    const v = r.body as LoadedCase;
    setVersion(v.case.version);
    setIssues(v.intake.issues);
    if (next) goStep(next);
  };

  const idx = steps.indexOf(step);
  const nextStep = steps[idx + 1];
  const prevStep = steps[idx - 1];
  const errorsByStep = new Map<IntakeStep, number>();
  for (const i of displayIssues)
    if (i.severity === "error") errorsByStep.set(stepOf(i), (errorsByStep.get(stepOf(i)) ?? 0) + 1);
  const docNames = Object.fromEntries(documents.map((x) => [x.code, x.nameEn]));
  const ctx = { config, category: core.category, issues: displayIssues, readOnly, docNames };

  if (opts.loading && !loaded) return <p className="text-ink-muted">{tw("loading")}</p>;

  const deptLabels = Object.fromEntries(
    (opts.data?.departments ?? []).map((x) => [
      x.id,
      locale === "mr" && x.name_mr ? x.name_mr : x.name_en,
    ]),
  );
  const designationList = opts.data?.designations ?? [];
  const designationOptions = designationList.map((x) => x.code);
  const designationLabels = Object.fromEntries(
    designationList.map((x) => [x.code, locale === "mr" && x.name_mr ? x.name_mr : x.name_en]),
  );
  const designationSelectValue =
    designationList.find((x) => x.name_en === core.designationName)?.code ??
    designationList.find((x) => x.code === core.designationName)?.code ??
    "";

  return (
    <IntakeContext.Provider value={ctx}>
      <div className="flex flex-col gap-3 sm:gap-4">
        <IntakeStepProgress steps={steps} step={step} />

        <IntakeStepNav
          steps={steps}
          step={step}
          onStep={goStep}
          errorsByStep={errorsByStep}
          caseId={caseId}
          layout="horizontal"
          showProgress={false}
        />

        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_16rem] xl:gap-5">
          <div className="flex min-w-0 flex-col gap-2 sm:gap-3">
            <IntakeFormToolbar
              caseId={caseId}
              dirty={dirty}
              savedAt={savedAt}
              busy={busy}
              caseNo={loaded?.case.caseNo}
            />
            {readOnly ? (
              <p className="rounded-md border border-line bg-sunken p-3">{t("readOnly")}</p>
            ) : null}
            <ErrorSummary title={tw("f.fix")} errors={errors} />
            <p className="text-[11px] text-ink-muted sm:text-xs">
              <span className="font-semibold text-status-bad" aria-hidden>
                *
              </span>{" "}
              {t("mandatoryLegend")}
            </p>
            <Card className="overflow-hidden border-line shadow-md ring-1 ring-brand/10">
              <CardContent className="flex flex-col gap-3 px-3 pb-3 pt-3 text-sm sm:gap-3.5 sm:px-4 sm:pb-4 sm:pt-4">
                <IntakeStepHeader step={step} index={idx} />
                {step === "employee" ? (
                  <>
                    <Group title={t("sections.case")}>
                      <F
                        k="case.category"
                        required
                        kind="select"
                        value={core.category}
                        onChange={setC("category")}
                        options={opts.data?.categories ?? ["SUPERANNUATION"]}
                        optionLabels="wf.category"
                      />
                      <F
                        k="case.transactionType"
                        required
                        kind="select"
                        value={core.transactionType}
                        onChange={setC("transactionType")}
                        options={TRANSACTION_TYPES}
                        optionLabels="intake.enum.TRANSACTION"
                      />
                      <F
                        k="case.department"
                        required
                        kind="select"
                        value={core.departmentId}
                        onChange={setC("departmentId")}
                        options={(opts.data?.departments ?? []).map((x) => x.id)}
                        optionText={deptLabels}
                      />
                      <F
                        k="header.pensionerType"
                        kind="select"
                        value={d.header?.pensionerType ?? (family ? "FAMILY" : "SELF")}
                        onChange={header("pensionerType")}
                        options={PENSIONER_TYPES}
                        optionLabels="intake.enum.PENSIONER"
                      />
                      <F
                        k="header.scheme"
                        kind="select"
                        value={d.header?.scheme}
                        onChange={header("scheme")}
                        options={PENSION_SCHEMES}
                        optionLabels="intake.enum.SCHEME"
                      />
                      <F
                        k="header.payCommissionCode"
                        kind="select"
                        value={d.header?.payCommissionCode}
                        onChange={header("payCommissionCode")}
                        options={PAY_COMMISSION_CODES}
                        optionLabels="intake.enum.PC"
                      />
                      <F
                        k="header.caseSource"
                        kind="select"
                        value={d.header?.caseSource}
                        onChange={header("caseSource")}
                        options={CASE_SOURCES}
                        optionLabels="intake.enum.SOURCE"
                      />
                      <F
                        k="header.inwardNo"
                        value={d.header?.inwardNo}
                        onChange={header("inwardNo")}
                      />
                      <F
                        k="header.inwardDate"
                        kind="date"
                        value={d.header?.inwardDate}
                        onChange={header("inwardDate")}
                      />
                      <F
                        k="header.applicationDate"
                        kind="date"
                        value={d.header?.applicationDate}
                        onChange={header("applicationDate")}
                      />
                    </Group>
                    <Group title={tw("f.employeeSection")} hint={tw("f.syntheticHint")}>
                      <F
                        k="case.employeeNo"
                        value={core.employeeNo}
                        onChange={setC("employeeNo")}
                      />
                      <F
                        k="personal.sevaarthId"
                        value={d.personal?.sevaarthId}
                        onChange={personal("sevaarthId")}
                      />
                      <F
                        k="case.employeeName"
                        required
                        value={core.employeeName}
                        onChange={setEmployeeName}
                      />
                      <F
                        k="personal.nameMr"
                        value={d.personal?.nameMr}
                        hint={t("nameMrAutoHint")}
                        onChange={(v) => {
                          const s = v === null ? null : String(v);
                          nameMrManual.current = Boolean(s?.trim());
                          personal("nameMr")(s);
                        }}
                      />
                      {designationOptions.length > 0 ? (
                        <F
                          k="case.designation"
                          kind="select"
                          value={designationSelectValue}
                          onChange={(code) => {
                            const v = code === null ? null : String(code);
                            const row = designationList.find((x) => x.code === v);
                            setC("designationName")(row?.name_en ?? v);
                          }}
                          options={designationOptions}
                          optionText={designationLabels}
                        />
                      ) : (
                        <F
                          k="case.designation"
                          value={core.designationName}
                          onChange={setC("designationName")}
                        />
                      )}
                      <F
                        k="case.gender"
                        kind="select"
                        value={core.gender}
                        onChange={setC("gender")}
                        options={["F", "M", "O"]}
                        optionLabels="intake.enum.GENDER"
                      />
                      <F
                        k="case.dateOfBirth"
                        required
                        kind="date"
                        value={core.dateOfBirth}
                        onChange={setC("dateOfBirth")}
                      />
                      <F
                        k="case.dateOfJoining"
                        required
                        kind="date"
                        value={core.dateOfJoining}
                        onChange={setC("dateOfJoining")}
                      />
                      <F
                        k="case.eventDate"
                        labelKey={family ? "case.eventDateDeath" : undefined}
                        required
                        kind="date"
                        value={core.eventDate}
                        onChange={setC("eventDate")}
                        hint={tw("f.eventHint")}
                      />
                      <F
                        k="header.pensionCommencementDate"
                        kind="date"
                        value={d.header?.pensionCommencementDate}
                        onChange={(v) => {
                          pensionCommencementManual.current = true;
                          header("pensionCommencementDate")(v);
                        }}
                        hint={t("pensionCommencementHint")}
                      />
                    </Group>
                  </>
                ) : null}

                {step === "personal" ? (
                  <>
                    <Group title={t("sections.personal")}>
                      <F
                        k="personal.fatherOrHusbandName"
                        value={d.personal?.fatherOrHusbandName}
                        onChange={personal("fatherOrHusbandName")}
                      />
                      <F
                        k="personal.dobProofType"
                        kind="select"
                        value={d.personal?.dobProofType}
                        onChange={personal("dobProofType")}
                        options={DOB_PROOF_TYPES}
                        optionLabels="intake.enum.DOB_PROOF"
                      />
                      <F
                        k="personal.aadhaarLast4"
                        value={d.personal?.aadhaarLast4}
                        onChange={personal("aadhaarLast4")}
                        maxLength={4}
                        inputMode="numeric"
                      />
                      <F
                        k="personal.pan"
                        value={d.personal?.pan}
                        onChange={(v) =>
                          personal("pan")(typeof v === "string" ? v.toUpperCase() : v)
                        }
                        maxLength={10}
                      />
                      <F
                        k="personal.heightCm"
                        kind="number"
                        value={d.personal?.heightCm}
                        onChange={personal("heightCm")}
                        inputMode="numeric"
                      />
                      <F
                        k="personal.identificationMark1"
                        value={d.personal?.identificationMark1}
                        onChange={personal("identificationMark1")}
                      />
                      <F
                        k="personal.identificationMark2"
                        value={d.personal?.identificationMark2}
                        onChange={personal("identificationMark2")}
                      />
                      <F
                        k="personal.bloodGroup"
                        value={d.personal?.bloodGroup}
                        onChange={personal("bloodGroup")}
                        maxLength={5}
                      />
                      <F
                        k="personal.mobile"
                        value={d.personal?.mobile}
                        onChange={personal("mobile")}
                        maxLength={10}
                        inputMode="tel"
                      />
                      <F
                        k="personal.email"
                        value={d.personal?.email}
                        onChange={personal("email")}
                        inputMode="email"
                      />
                    </Group>
                    <AddressFields
                      k="personal.presentAddress"
                      title={t("group.presentAddress")}
                      value={d.personal?.presentAddress}
                      onChange={personal("presentAddress")}
                    />
                    {isVisible(
                      config ?? ({ fields: {} } as never),
                      "personal.postRetirementAddress",
                    ) ? (
                      <div className="flex flex-col gap-3">
                        <label className="flex min-h-11 items-center gap-2">
                          <input
                            type="checkbox"
                            className="size-5 accent-brand"
                            disabled={readOnly}
                            checked={!!d.personal?.postRetirementSameAsPresent}
                            onChange={(e) =>
                              personal("postRetirementSameAsPresent")(e.target.checked)
                            }
                          />
                          {t("sameAddress")}
                        </label>
                        {!d.personal?.postRetirementSameAsPresent ? (
                          <AddressFields
                            k="personal.postRetirementAddress"
                            title={t("group.postAddress")}
                            value={d.personal?.postRetirementAddress}
                            onChange={personal("postRetirementAddress")}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </>
                ) : null}

                {step === "service" ? (
                  <>
                    <Group title={t("sections.service")}>
                      <F
                        k="service.dateOfFirstAppointment"
                        kind="date"
                        value={d.service?.dateOfFirstAppointment}
                        onChange={service("dateOfFirstAppointment")}
                      />
                      <F
                        k="service.appointmentNature"
                        kind="select"
                        value={d.service?.appointmentNature}
                        onChange={service("appointmentNature")}
                        options={APPOINTMENT_NATURES}
                        optionLabels="intake.enum.APPOINTMENT"
                      />
                      <F
                        k="service.regularisationDate"
                        kind="date"
                        value={d.service?.regularisationDate}
                        onChange={service("regularisationDate")}
                      />
                      <F
                        k="service.confirmationDate"
                        kind="date"
                        value={d.service?.confirmationDate}
                        onChange={service("confirmationDate")}
                      />
                      <F
                        k="service.group"
                        kind="select"
                        value={d.service?.group}
                        onChange={service("group")}
                        options={EMPLOYEE_GROUPS}
                        optionLabels="intake.enum.GROUP"
                      />
                      <F
                        k="service.officeName"
                        value={d.service?.officeName}
                        onChange={service("officeName")}
                      />
                      <F
                        k="service.wardName"
                        value={d.service?.wardName}
                        onChange={service("wardName")}
                      />
                      {family ? (
                        <F
                          k="service.placeOfDeath"
                          value={d.service?.placeOfDeath}
                          onChange={service("placeOfDeath")}
                        />
                      ) : null}
                    </Group>
                    {!family && core.category !== "SUPERANNUATION" ? (
                      <Group title={t("group.exit")}>
                        <F
                          k="service.exitOrderNo"
                          value={d.service?.exitOrderNo}
                          onChange={service("exitOrderNo")}
                        />
                        <F
                          k="service.exitOrderDate"
                          kind="date"
                          value={d.service?.exitOrderDate}
                          onChange={service("exitOrderDate")}
                        />
                        {core.category === "RETIRING" ? (
                          <F
                            k="service.vrsNoticeDate"
                            kind="date"
                            value={d.service?.vrsNoticeDate}
                            onChange={service("vrsNoticeDate")}
                          />
                        ) : null}
                        {core.category === "INVALID" ? (
                          <>
                            <F
                              k="service.medicalBoardCertNo"
                              value={d.service?.medicalBoardCertNo}
                              onChange={service("medicalBoardCertNo")}
                            />
                            <F
                              k="service.medicalBoardDate"
                              kind="date"
                              value={d.service?.medicalBoardDate}
                              onChange={service("medicalBoardDate")}
                            />
                          </>
                        ) : null}
                      </Group>
                    ) : null}
                    <Rows<ServicePeriod & Record<string, unknown>>
                      k="service.periods"
                      title={t("group.periods")}
                      hint={t("group.periodsHint")}
                      rows={
                        (d.service?.periods ?? []) as (ServicePeriod & Record<string, unknown>)[]
                      }
                      onChange={(rows) => service("periods")(rows)}
                      blank={() =>
                        ({
                          fromDate: core.dateOfJoining,
                          toDate: core.eventDate,
                          bodyType: "THIS_BODY",
                          qualifying: true,
                        }) as ServicePeriod & Record<string, unknown>
                      }
                      columns={[
                        { name: "fromDate", kind: "date", required: true },
                        { name: "toDate", kind: "date", required: true },
                        { name: "post" },
                        {
                          name: "bodyType",
                          kind: "select",
                          options: SERVICE_BODY_TYPES,
                          optionLabels: "intake.enum.BODY",
                          width: "11rem",
                        },
                        { name: "bodyName" },
                        {
                          name: "payCommissionCode",
                          kind: "select",
                          options: PAY_COMMISSION_CODES,
                          width: "6rem",
                        },
                        { name: "qualifying", kind: "bool", width: "5rem" },
                        { name: "pensionContributionReceived", kind: "bool", width: "5rem" },
                        { name: "serviceBookRef" },
                      ]}
                    />
                    <Rows<ServiceBreak & Record<string, unknown>>
                      k="service.breaks"
                      title={t("group.breaks")}
                      hint={t("group.breaksHint")}
                      tableCtx={{
                        dateOfJoining: core.dateOfJoining,
                        eventDate: core.eventDate,
                      }}
                      rows={(d.service?.breaks ?? []) as (ServiceBreak & Record<string, unknown>)[]}
                      onChange={(rows) => service("breaks")(rows)}
                      blank={() =>
                        ({
                          fromDate: "",
                          toDate: "",
                          breakType: rules?.breakTypes[0]?.code ?? "",
                        }) as ServiceBreak & Record<string, unknown>
                      }
                      columns={[
                        { name: "fromDate", kind: "date", required: true },
                        { name: "toDate", kind: "date", required: true },
                        {
                          name: "breakType",
                          kind: "select",
                          width: "16rem",
                          required: true,
                          options: (rules?.breakTypes ?? []).map((b) => b.code),
                          optionText: Object.fromEntries(
                            (rules?.breakTypes ?? []).map((b) => [b.code, b.label]),
                          ),
                        },
                        { name: "orderRef" },
                        { name: "condoned", kind: "bool", width: "5rem" },
                        { name: "condonationOrderRef" },
                        { name: "remarks" },
                      ]}
                    />
                    <Group
                      title={t("group.added")}
                      show={!config || isVisible(config, "service.addedService")}
                    >
                      <F
                        k="service.addedYears"
                        showKey="service.addedService"
                        kind="number"
                        value={d.service?.addedYears}
                        onChange={service("addedYears")}
                        required={false}
                      />
                      <F
                        k="service.addedMonths"
                        showKey="service.addedService"
                        kind="number"
                        value={d.service?.addedMonths}
                        onChange={service("addedMonths")}
                        required={false}
                      />
                      <F
                        k="service.addedDays"
                        showKey="service.addedService"
                        kind="number"
                        value={d.service?.addedDays}
                        onChange={service("addedDays")}
                        required={false}
                      />
                      <F
                        k="service.addedServiceOrderRef"
                        showKey="service.addedService"
                        value={d.service?.addedServiceOrderRef}
                        onChange={service("addedServiceOrderRef")}
                      />
                    </Group>
                    <Group
                      title={t("group.proceedings")}
                      show={!config || isVisible(config, "service.proceedings")}
                    >
                      <F
                        k="service.proceedings"
                        kind="bool"
                        value={d.service?.proceedingsPending}
                        onChange={service("proceedingsPending")}
                      />
                      {d.service?.proceedingsPending ? (
                        <>
                          <F
                            k="service.proceedingsKind"
                            showKey="service.proceedings"
                            kind="select"
                            value={d.service?.proceedingsKind}
                            onChange={service("proceedingsKind")}
                            options={PROCEEDINGS_KINDS}
                            optionLabels="intake.enum.PROCEEDINGS"
                            required
                          />
                          <F
                            k="service.proceedingsOrderRef"
                            showKey="service.proceedings"
                            value={d.service?.proceedingsOrderRef}
                            onChange={service("proceedingsOrderRef")}
                            required={false}
                          />
                          <F
                            k="service.proceedingsRemarks"
                            showKey="service.proceedings"
                            kind="textarea"
                            value={d.service?.proceedingsRemarks}
                            onChange={service("proceedingsRemarks")}
                            required={false}
                          />
                        </>
                      ) : null}
                    </Group>
                  </>
                ) : null}

                {step === "pay" ? (
                  <PayStep core={core} d={d} pay={pay} avgMonths={rules?.avgPayMonths ?? 10} />
                ) : null}

                {step === "family" ? (
                  <>
                    {family ? (
                      <Group title={t("sections.family")}>
                        <F
                          k="family.deathType"
                          required
                          kind="select"
                          value={core.deathType}
                          onChange={setC("deathType")}
                          options={DEATH_TYPES}
                          optionLabels="intake.enum.DEATH"
                        />
                      </Group>
                    ) : null}
                    <Rows<FamilyMember & Record<string, unknown>>
                      k="family.members"
                      title={t("group.members")}
                      hint={t("group.membersHint")}
                      rows={(d.family?.members ?? []) as (FamilyMember & Record<string, unknown>)[]}
                      onChange={(rows) => fam("members")(rows)}
                      blank={() =>
                        ({ name: "", relation: "SPOUSE" }) as FamilyMember & Record<string, unknown>
                      }
                      footer={<NominationTotal members={d.family?.members ?? []} />}
                      columns={[
                        { name: "name", width: "12rem", required: true },
                        {
                          name: "relation",
                          kind: "select",
                          options: RELATIONS,
                          optionLabels: "intake.enum.RELATION",
                          required: true,
                        },
                        {
                          name: "gender",
                          kind: "select",
                          options: ["F", "M", "O"],
                          optionLabels: "intake.enum.GENDER",
                          width: "6rem",
                        },
                        { name: "dateOfBirth", kind: "date" },
                        {
                          name: "maritalStatus",
                          kind: "select",
                          options: MARITAL_STATUSES,
                          optionLabels: "intake.enum.MARITAL",
                        },
                        { name: "dateOfMarriage", kind: "date" },
                        { name: "isDisabled", kind: "bool", width: "5rem" },
                        { name: "isDependent", kind: "bool", width: "5rem" },
                        { name: "isGovtEmployeeOrPensioner", kind: "bool", width: "6rem" },
                        { name: "guardianName" },
                        { name: "dateOfDeath", kind: "date" },
                        ...(family
                          ? [{ name: "isClaimant" as const, kind: "bool" as const, width: "5rem" }]
                          : [
                              {
                                name: "nominationPct" as const,
                                kind: "number" as const,
                                width: "6rem",
                              },
                            ]),
                      ]}
                    />
                  </>
                ) : null}

                {step === "bank" ? (
                  <Group title={t("sections.bank")}>
                    <F k="bank.bankName" value={d.bank?.bankName} onChange={bank("bankName")} />
                    <F k="bank.branch" value={d.bank?.branch} onChange={bank("branch")} />
                    <F
                      k="bank.ifsc"
                      value={core.bankIfsc}
                      onChange={(v) =>
                        setC("bankIfsc")(typeof v === "string" ? v.toUpperCase() : v)
                      }
                      maxLength={11}
                    />
                    <F
                      k="bank.accountLast4"
                      value={core.bankAccountLast4}
                      onChange={setC("bankAccountLast4")}
                      maxLength={4}
                      inputMode="numeric"
                      hint={tw("f.last4Hint")}
                    />
                    <F
                      k="bank.jointWithSpouse"
                      kind="bool"
                      value={d.bank?.jointWithSpouse}
                      onChange={bank("jointWithSpouse")}
                    />
                    <F
                      k="bank.treasuryName"
                      value={d.bank?.treasuryName}
                      onChange={bank("treasuryName")}
                    />
                  </Group>
                ) : null}

                {step === "commutation" ? (
                  <>
                    {!family ? (
                      <Group title={t("group.commutation")}>
                        <F
                          k="commutation.opted"
                          kind="bool"
                          value={d.commutation?.opted}
                          onChange={comm("opted")}
                        />
                        {d.commutation?.opted ? (
                          <>
                            <F
                              k="case.commutationPct"
                              showKey="commutation.opted"
                              required
                              kind="text"
                              inputMode="decimal"
                              value={core.commutationPct}
                              onChange={setC("commutationPct")}
                              hint={
                                rules?.commutationMaxPct
                                  ? `≤ ${Math.round(rules.commutationMaxPct * 100)}%`
                                  : undefined
                              }
                            />
                            <F
                              k="commutation.applicationDate"
                              kind="date"
                              value={d.commutation?.applicationDate}
                              onChange={comm("applicationDate")}
                            />
                            <F
                              k="case.commutationPaymentDate"
                              showKey="commutation.opted"
                              required={false}
                              kind="date"
                              value={core.commutationPaymentDate}
                              onChange={setC("commutationPaymentDate")}
                            />
                          </>
                        ) : null}
                      </Group>
                    ) : null}
                    <Group title={t("group.gratuity")}>
                      <F
                        k="gratuity.provisionalPaidAmount"
                        showKey="gratuity.provisional"
                        kind="number"
                        value={d.gratuity?.provisionalPaidAmount}
                        onChange={grat("provisionalPaidAmount")}
                      />
                      <F
                        k="gratuity.provisionalOrderNo"
                        showKey="gratuity.provisional"
                        value={d.gratuity?.provisionalOrderNo}
                        onChange={grat("provisionalOrderNo")}
                        required={false}
                      />
                      <F
                        k="gratuity.provisionalVoucherNo"
                        showKey="gratuity.provisional"
                        value={d.gratuity?.provisionalVoucherNo}
                        onChange={grat("provisionalVoucherNo")}
                        required={false}
                      />
                      <F
                        k="gratuity.provisionalPaidOn"
                        showKey="gratuity.provisional"
                        kind="date"
                        value={d.gratuity?.provisionalPaidOn}
                        onChange={grat("provisionalPaidOn")}
                        required={false}
                      />
                      <F
                        k="gratuity.withheldAmount"
                        showKey="gratuity.withheld"
                        kind="number"
                        value={d.gratuity?.withheldAmount}
                        onChange={grat("withheldAmount")}
                      />
                      <F
                        k="gratuity.withheldReason"
                        showKey="gratuity.withheld"
                        value={d.gratuity?.withheldReason}
                        onChange={grat("withheldReason")}
                        required={false}
                      />
                    </Group>
                  </>
                ) : null}

                {step === "recoveries" ? (
                  <>
                    <Rows<Recovery & Record<string, unknown>>
                      k="recoveries"
                      title={t("group.recoveries")}
                      rows={(d.recoveries ?? []) as (Recovery & Record<string, unknown>)[]}
                      onChange={(rows) => setList("recoveries")(rows)}
                      blank={() =>
                        ({ type: "HBA", fromSource: "GRATUITY", balanceAmount: 0 }) as Recovery &
                          Record<string, unknown>
                      }
                      columns={[
                        {
                          name: "type",
                          kind: "select",
                          options: RECOVERY_TYPES,
                          optionLabels: "intake.enum.RECOVERY",
                          width: "12rem",
                          required: true,
                        },
                        {
                          name: "fromSource",
                          kind: "select",
                          options: RECOVERY_SOURCES,
                          optionLabels: "intake.enum.RECOVERY_FROM",
                          required: true,
                        },
                        { name: "sanctionAmount", kind: "number" },
                        { name: "fromDate", kind: "date" },
                        { name: "toDate", kind: "date" },
                        { name: "instalmentsTotal", kind: "number", width: "5rem" },
                        { name: "instalmentsPaid", kind: "number", width: "5rem" },
                        { name: "instalmentAmount", kind: "number" },
                        { name: "balanceAmount", kind: "number", required: true },
                        { name: "orderRef" },
                      ]}
                    />
                    <Rows<DuesCertificate & Record<string, unknown>>
                      k="dues"
                      title={t("group.dues")}
                      rows={(d.dues ?? []) as (DuesCertificate & Record<string, unknown>)[]}
                      onChange={(rows) => setList("dues")(rows)}
                      blank={() =>
                        ({
                          certificateType: "NO_DUES_ACCOUNTS",
                          status: "PENDING",
                        }) as DuesCertificate & Record<string, unknown>
                      }
                      columns={[
                        {
                          name: "certificateType",
                          kind: "select",
                          options: DUES_CERTIFICATE_TYPES,
                          optionLabels: "intake.enum.DUES",
                          width: "14rem",
                          required: true,
                        },
                        {
                          name: "status",
                          kind: "select",
                          options: CHECK_STATUSES,
                          optionLabels: "intake.enum.CHECK",
                          required: true,
                        },
                        { name: "issuingAuthority" },
                        { name: "certificateNo" },
                        { name: "issuedOn", kind: "date" },
                        { name: "quartersVacatedOn", kind: "date" },
                      ]}
                    />
                  </>
                ) : null}

                {step === "otherBenefits" ? (
                  <Group title={t("f.otherBenefits.self")} hint={t("otherBenefitsNote")}>
                    <F
                      k="otherBenefits.leaveEncashmentDays"
                      showKey="otherBenefits"
                      kind="number"
                      value={d.otherBenefits?.leaveEncashmentDays}
                      onChange={other("leaveEncashmentDays")}
                      required={false}
                    />
                    <F
                      k="otherBenefits.leaveEncashmentAmount"
                      showKey="otherBenefits"
                      kind="number"
                      value={d.otherBenefits?.leaveEncashmentAmount}
                      onChange={other("leaveEncashmentAmount")}
                      required={false}
                    />
                    <F
                      k="otherBenefits.gisAmount"
                      showKey="otherBenefits"
                      kind="number"
                      value={d.otherBenefits?.gisAmount}
                      onChange={other("gisAmount")}
                      required={false}
                    />
                    <F
                      k="otherBenefits.gpfAccountNo"
                      showKey="otherBenefits"
                      value={d.otherBenefits?.gpfAccountNo}
                      onChange={other("gpfAccountNo")}
                      required={false}
                    />
                    <F
                      k="otherBenefits.gpfFinalAmount"
                      showKey="otherBenefits"
                      kind="number"
                      value={d.otherBenefits?.gpfFinalAmount}
                      onChange={other("gpfFinalAmount")}
                      required={false}
                    />
                    <F
                      k="otherBenefits.remarks"
                      showKey="otherBenefits"
                      kind="textarea"
                      value={d.otherBenefits?.remarks}
                      onChange={other("remarks")}
                      required={false}
                    />
                  </Group>
                ) : null}

                {step === "documents" ? (
                  <DocumentsStep
                    documents={documents}
                    rows={d.documents ?? []}
                    onChange={setList("documents")}
                  />
                ) : null}

                {step === "review" ? (
                  <Review issues={displayIssues} onGo={goStep} caseId={caseId} />
                ) : null}

                <div className="mt-2 flex flex-wrap items-center gap-2 border-t-2 border-brand/15 bg-gradient-to-r from-sunken to-brand/[0.03] px-3 py-3 sm:px-4 sm:py-4">
                  {prevStep ? (
                    <Button type="button" variant="outline" onClick={() => goStep(prevStep)}>
                      {t("back")}
                    </Button>
                  ) : null}
                  <span className="flex-1 text-sm text-ink-muted" aria-live="polite">
                    {dirty ? t("unsaved") : savedAt ? t("saved", { time: savedAt }) : null}
                  </span>
                  {!readOnly ? (
                    <>
                      {caseId ? (
                        <Button
                          type="button"
                          variant="outline"
                          loading={busy}
                          onClick={() => void save()}
                        >
                          {t("saveDraft")}
                        </Button>
                      ) : null}
                      {nextStep ? (
                        <Button type="button" loading={busy} onClick={() => void save(nextStep)}>
                          {caseId ? t("saveNext") : t("createNext")}
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                  {caseId ? (
                    <Button asChild variant="ghost">
                      <Link href={`/cases/${caseId}`}>{t("openCase")}</Link>
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </div>

          <LivePanel preview={preview} family={family} issues={displayIssues} />
        </div>
      </div>
    </IntakeContext.Provider>
  );
}

// ---------------------------------------------------------------- steps and panels

function AddressFields({
  k,
  title,
  value,
  onChange,
}: {
  k: string;
  title: string;
  value: Address | null | undefined;
  onChange: (v: unknown) => void;
}) {
  const set = (f: keyof Address) => (v: string | number | boolean | null) =>
    onChange({ ...(value ?? {}), [f]: v });
  const t = useTranslations("intake");
  return (
    <fieldset className="flex flex-col gap-2" id={fid(k)}>
      <legend className="mb-0.5 text-base font-semibold">{title}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <F
          k={`${k}.line1`}
          showKey={k}
          labelKey="addr.line1"
          value={value?.line1}
          onChange={set("line1")}
          required={undefined}
        />
        <F
          k={`${k}.line2`}
          showKey={k}
          labelKey="addr.line2"
          value={value?.line2}
          onChange={set("line2")}
          required={false}
        />
        <F
          k={`${k}.city`}
          showKey={k}
          labelKey="addr.city"
          value={value?.city}
          onChange={set("city")}
          required={false}
        />
        <F
          k={`${k}.district`}
          showKey={k}
          labelKey="addr.district"
          value={value?.district}
          onChange={set("district")}
          required={false}
        />
        <F
          k={`${k}.pin`}
          showKey={k}
          labelKey="addr.pin"
          value={value?.pin}
          onChange={set("pin")}
          maxLength={6}
          inputMode="numeric"
          required={false}
        />
      </div>
      <span className="sr-only">{t("required")}</span>
    </fieldset>
  );
}

function PayStep({
  core,
  d,
  pay,
  avgMonths,
}: {
  core: Core;
  d: CaseDetails;
  pay: (k: string) => (v: unknown) => void;
  avgMonths: number;
}) {
  const t = useTranslations("intake");
  const p = d.pay ?? {};
  const pc = p.payCommissionCode ?? d.header?.payCommissionCode ?? null;
  const concordance = useResource<PayConcordanceRowView[]>(
    pc ? "/pay-commissions/concordance-matrix" : null,
  );
  const months = [...(p.months ?? [])].sort((a, b) => a.month.localeCompare(b.month));
  const rowPc = (code: PayCommissionCode | null | undefined) =>
    (code ?? pc) as (typeof PAY_COMMISSION_CODES)[number] | undefined;
  const parts = (x: typeof p) => {
    const c = rowPc(x.payCommissionCode ?? pc);
    return {
      payCommissionCode: x.payCommissionCode ?? pc ?? undefined,
      levelCode: x.levelCode ?? undefined,
      basicPay: x.basicPay ?? undefined,
      gradePay: c === "6PC" ? (x.gradePay ?? undefined) : undefined,
      dearnessPay: c === "4PC" || c === "5PC" ? (x.dearnessPay ?? undefined) : undefined,
      npa: x.npa ?? undefined,
      otherPensionable: x.otherPensionable ?? undefined,
    };
  };
  const monthNeedsGradePay = (m: PayMonth) => rowPc(m.payCommissionCode) === "6PC";
  const monthNeedsDearness = (m: PayMonth) => {
    const c = rowPc(m.payCommissionCode);
    return c === "4PC" || c === "5PC";
  };
  const showGradePayCol = pc === "6PC" || months.some(monthNeedsGradePay);
  const showDearnessCol = pc === "4PC" || pc === "5PC" || months.some(monthNeedsDearness);
  useEffect(() => {
    if (pc && pc !== "6PC" && p.gradePay != null) pay("gradePay")(null);
  }, [pc, pay, p.gradePay]);
  useEffect(() => {
    const raw = p.months;
    if (!raw?.length) return;
    let dirty = false;
    const cleaned = raw.map((m) => {
      const n = sanitizePayMonthRow(m, pc);
      if (n.gradePay !== m.gradePay || n.dearnessPay !== m.dearnessPay || n.payCell !== m.payCell) {
        dirty = true;
      }
      return n;
    });
    if (dirty) pay("months")(cleaned);
  }, [p.months, pc, pay]);
  const fill = () => {
    if (!core.eventDate) return;
    const have = new Map(months.map((m) => [m.month, m]));
    pay("months")(
      monthsEnding(core.eventDate, avgMonths).map(
        (m) => have.get(m) ?? clean({ month: m, ...parts(p) }),
      ),
    );
  };
  const copy = () => pay("months")(months.map((m) => clean({ ...m, ...parts(p) })));
  const avg = months.length ? months.reduce((a, m) => a + payRowTotal(m), 0) / months.length : 0;
  const pcCols: Column<PayMonth & Record<string, unknown>>[] = [
    { name: "payCommissionCode", kind: "select", options: PAY_COMMISSION_CODES, width: "6rem" },
    { name: "levelCode", width: "9rem" },
    { name: "basicPay", kind: "number", required: true },
    ...(showGradePayCol ? [{ name: "gradePay" as const, kind: "number" as const }] : []),
    ...(showDearnessCol ? [{ name: "dearnessPay" as const, kind: "number" as const }] : []),
    { name: "npa", kind: "number" },
    { name: "otherPensionable", kind: "number" },
  ];
  return (
    <>
      <Group title={t("group.payAtRetirement")}>
        <F
          k="pay.payCommissionCode"
          showKey="pay.levelCode"
          kind="select"
          value={pc}
          onChange={pay("payCommissionCode")}
          options={PAY_COMMISSION_CODES}
          optionLabels="intake.enum.PC"
          required
        />
        <PayLevelFields
          pc={pc}
          levelCode={p.levelCode}
          gradePay={p.gradePay}
          onLevelCode={(v) => pay("levelCode")(v)}
          onGradePay={(v) => pay("gradePay")(v)}
        />
        {concordance.data?.length ? (
          <PayConcordancePanel
            rows={concordance.data}
            payCommission={pc}
            levelCode={p.levelCode}
            onPickLevel={(code) => {
              pay("levelCode")(code);
              if (pc === "6PC") {
                const row = concordance.data!.find((r) => r.levelByCommission["6PC"] === code);
                if (row?.pc6GradePay != null) pay("gradePay")(row.pc6GradePay);
              }
            }}
          />
        ) : null}
        {pc === "7PC" ? (
          <F
            k="pay.payCell"
            showKey="pay.levelCode"
            kind="number"
            value={p.payCell}
            onChange={pay("payCell")}
            required={false}
          />
        ) : null}
        <F k="pay.basicPay" kind="number" value={p.basicPay} onChange={pay("basicPay")} />
        {pc === "5PC" || pc === "4PC" ? (
          <F
            k="pay.dearnessPay"
            showKey="pay.basicPay"
            kind="number"
            value={p.dearnessPay}
            onChange={pay("dearnessPay")}
            required={false}
          />
        ) : null}
        <F k="pay.npa" kind="number" value={p.npa} onChange={pay("npa")} />
        <F k="pay.specialPay" kind="number" value={p.specialPay} onChange={pay("specialPay")} />
        <F
          k="pay.otherPensionable"
          kind="number"
          value={p.otherPensionable}
          onChange={pay("otherPensionable")}
        />
        <F k="pay.daAmount" kind="number" value={p.daAmount} onChange={pay("daAmount")} />
        <F k="pay.lpcNo" value={p.lpcNo} onChange={pay("lpcNo")} />
        <F k="pay.lpcDate" kind="date" value={p.lpcDate} onChange={pay("lpcDate")} />
        <F
          k="pay.notionalIncrementDate"
          kind="date"
          value={p.notionalIncrementDate}
          onChange={pay("notionalIncrementDate")}
        />
      </Group>
      <p className="-mt-4 text-sm">
        {t("monthTotal")}: <Money amount={String(payRowTotal(p))} paise={false} />
      </p>
      <Rows<PayMonth & Record<string, unknown>>
        k="pay.months"
        title={t("group.months")}
        hint={t("group.monthsHint")}
        rows={months as (PayMonth & Record<string, unknown>)[]}
        onChange={(rows) => pay("months")(rows.map((r) => sanitizePayMonthRow(r as PayMonth, pc)))}
        blank={() =>
          ({
            month: core.eventDate ? `${core.eventDate.slice(0, 8)}01` : "",
            ...parts(p),
          }) as PayMonth & Record<string, unknown>
        }
        actions={
          <>
            <Button type="button" variant="outline" onClick={fill} disabled={!core.eventDate}>
              {t("fillMonths", { count: avgMonths })}
            </Button>
            {months.length ? (
              <Button type="button" variant="ghost" onClick={copy}>
                {t("copyRetirementPay")}
              </Button>
            ) : null}
          </>
        }
        columns={[
          { name: "month", kind: "month", required: true, width: "9rem" },
          ...pcCols,
          { name: "eolDays", kind: "number", width: "5rem" },
        ]}
        footer={
          months.length ? (
            <p className="text-sm">
              {t("avgPay")}: <Money amount={(Math.round(avg * 100) / 100).toFixed(2)} />
            </p>
          ) : null
        }
      />
      <Rows<PayFixation & Record<string, unknown>>
        k="pay.fixations"
        title={t("group.fixations")}
        hint={t("group.fixationsHint")}
        rows={(p.fixations ?? []) as (PayFixation & Record<string, unknown>)[]}
        onChange={(rows) => pay("fixations")(rows)}
        blank={() =>
          ({
            effectiveDate: "",
            reason: "ANNUAL_INCREMENT",
            payCommissionCode: pc ?? undefined,
          }) as PayFixation & Record<string, unknown>
        }
        columns={[
          { name: "effectiveDate", kind: "date", required: true },
          {
            name: "reason",
            kind: "select",
            options: FIXATION_REASONS,
            optionLabels: "intake.enum.FIXATION",
            width: "12rem",
            required: true,
          },
          { name: "orderNo" },
          ...(pcCols as unknown as Column<PayFixation & Record<string, unknown>>[]),
        ]}
      />
    </>
  );
}

function NominationTotal({ members }: { members: FamilyMember[] }) {
  const t = useTranslations("intake");
  const total = members.reduce((a, m) => a + (m.nominationPct ?? 0), 0);
  if (!members.some((m) => m.nominationPct)) return null;
  return (
    <p
      className={cn(
        "text-sm font-medium",
        Math.round(total * 100) === 10000 ? "text-status-good" : "text-status-bad",
      )}
    >
      {t("col.nominationPct")}: {total}%
    </p>
  );
}

function DocumentsStep({
  documents,
  rows,
  onChange,
}: {
  documents: DocType[];
  rows: DocumentCheck[];
  onChange: (r: DocumentCheck[]) => void;
}) {
  const t = useTranslations("intake");
  const { readOnly, issues } = useIntakeCtx();
  const byCode = new Map(rows.map((r) => [r.documentTypeCode, r]));
  const set = (code: string, patch: Partial<DocumentCheck>) => {
    const cur = byCode.get(code) ?? { documentTypeCode: code, status: "PENDING" as const };
    const next = { ...cur, ...patch };
    onChange([...rows.filter((r) => r.documentTypeCode !== code), next]);
  };
  const sorted = [...documents].sort((a, b) => Number(b.mandatory) - Number(a.mandatory));
  return (
    <section className="flex flex-col gap-3" id={fid("documents")}>
      <h3 className="text-lg font-semibold">{t("f.documents")}</h3>
      <p className="text-sm text-ink-muted">{t("documentsNote")}</p>
      <div className="overflow-x-auto rounded-lg border border-line shadow-sm">
        <table className="w-full min-w-max text-sm">
          <thead className="bg-gradient-to-r from-brand/[0.12] to-sunken text-left text-xs font-bold uppercase tracking-wide text-ink">
            <tr>
              <th className="px-3 py-2.5">{t("col.document")}</th>
              <th className="px-3 py-2.5">{t("col.status")}</th>
              <th className="px-3 py-2.5">{t("col.receivedOn")}</th>
              <th className="px-3 py-2.5">{t("col.remarks")}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((doc, rowIdx) => {
              const r = byCode.get(doc.code);
              const missing = issues.some(
                (i) => i.field === `documents.${doc.code}` && i.severity === "error",
              );
              return (
                <tr
                  key={doc.code}
                  className={cn(
                    "border-t border-line transition-colors hover:bg-brand/[0.03]",
                    rowIdx % 2 === 1 && "bg-sunken/40",
                  )}
                >
                  <td className="px-3 py-2.5">
                    {doc.nameEn}
                    {doc.mandatory ? (
                      <span
                        className={cn(
                          "ml-2 rounded px-1.5 text-xs font-semibold",
                          missing ? "bg-status-bad/15 text-status-bad" : "bg-sunken",
                        )}
                      >
                        {t("mandatory")}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-1 py-1">
                    <SelectMenu
                      aria-label={`${t("col.status")}: ${doc.nameEn}`}
                      size="sm"
                      className="min-w-[10rem]"
                      value={r?.status ?? "PENDING"}
                      disabled={readOnly}
                      options={CHECK_STATUSES.map((s) => ({
                        value: s,
                        label: t(`enum.CHECK.${s}`),
                      }))}
                      onChange={(v) =>
                        set(doc.code, { status: (v || "PENDING") as DocumentCheck["status"] })
                      }
                    />
                  </td>
                  <td className="px-1 py-1">
                    <DatePicker
                      aria-label={`${t("col.receivedOn")}: ${doc.nameEn}`}
                      className="min-w-[11rem]"
                      value={r?.receivedOn ?? ""}
                      disabled={readOnly}
                      onChange={(iso) => set(doc.code, { receivedOn: iso })}
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      aria-label={`${t("col.remarks")}: ${doc.nameEn}`}
                      readOnly={readOnly}
                      className="h-10 w-56 rounded-md border border-line-strong bg-surface px-2"
                      value={r?.remarks ?? ""}
                      onChange={(e) => set(doc.code, { remarks: e.target.value || null })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function useIntakeCtx() {
  return useContext(IntakeContext);
}

function Review({
  issues,
  onGo,
  caseId,
}: {
  issues: ReadinessIssue[];
  onGo: (s: IntakeStep) => void;
  caseId: string | null;
}) {
  const t = useTranslations("intake");
  const text = useIssueText();
  const errs = issues.filter((i) => i.severity === "error");
  const warns = issues.filter((i) => i.severity === "warning");
  return (
    <section className="flex flex-col gap-4">
      <p>{errs.length ? t("reviewIntro") : t("readyToSubmit")}</p>
      {warns.length && !errs.length ? (
        <p className="text-sm text-ink-muted">{t("warningsDoNotBlock")}</p>
      ) : null}
      {[errs, warns].map((list, n) =>
        list.length ? (
          <div key={n} className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 font-semibold">
              {n === 0 ? (
                <CircleDot aria-hidden className="size-4 text-status-bad" />
              ) : (
                <AlertTriangle aria-hidden className="size-4 text-status-warn" />
              )}
              {n === 0
                ? t("issuesCount", { count: list.length })
                : t("warningsCount", { count: list.length })}
            </h3>
            <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
              {list.map((i, k) => (
                <li
                  key={`${i.field}-${i.code}-${k}`}
                  className="flex flex-wrap items-center gap-2 px-3 py-2"
                >
                  <span className="text-sm text-ink-muted">{t(`step.${stepOf(i)}`)}</span>
                  <span className="flex-1">{text(i)}</span>
                  <Button type="button" variant="ghost" onClick={() => onGo(stepOf(i))}>
                    {t("goToStep")}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
      {caseId && !errs.length ? (
        <Button asChild className="self-start">
          <Link href={`/cases/${caseId}`}>{t("openCase")}</Link>
        </Button>
      ) : null}
    </section>
  );
}

function LivePanel({
  preview,
  family,
  issues,
}: {
  preview: Preview | null;
  family: boolean;
  issues: ReadinessIssue[];
}) {
  const t = useTranslations("intake");
  const tw = useTranslations("wf");
  const s = preview?.summary ?? {};
  const q = preview?.qualifyingService;
  const errs = issues.filter((i) => i.severity === "error").length;
  const amount = (v: unknown) =>
    v === null || v === undefined ? "—" : <Money amount={String(v)} paise={false} />;
  return (
    <aside
      className="flex flex-col gap-3 xl:sticky xl:top-4 xl:self-start"
      aria-labelledby="live-title"
    >
      <Card className="overflow-hidden border-brand/25 shadow-md ring-1 ring-brand/10">
        <div className="border-b border-line bg-gradient-to-br from-brand/[0.14] to-brand/[0.05] px-4 py-3">
          <div className="flex items-start gap-2">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand text-white shadow-sm">
              <Calculator className="size-5" aria-hidden />
            </span>
            <div>
              <h2 id="live-title" className="text-sm font-bold uppercase tracking-wide text-brand">
                {t("live")}
              </h2>
              <p className="mt-0.5 text-xs leading-snug text-ink-muted">{t("liveHint")}</p>
            </div>
          </div>
        </div>
        <CardContent className="flex flex-col gap-3 pt-4">
          <dl className="grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2" aria-live="polite">
            {(
              [
                ["grossService", ymd(q?.gross_service, t)],
                ["nonQualifying", ymd(q?.non_qualifying, t)],
                ["qs", ymd(q?.qualifying_service, t), true],
                ["halfYears", q?.half_year_units ?? "—"],
                ["pensionablePay", amount(s.pensionable_pay)],
              ] as const
            ).map(([key, val, highlight]) => (
              <div
                key={key}
                className={
                  highlight
                    ? "col-span-1 rounded-md border border-brand/20 bg-brand/10 px-2.5 py-2 sm:col-span-2"
                    : "rounded-md border border-line/60 bg-sunken/50 px-2.5 py-2"
                }
              >
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  {t(key)}
                </dt>
                <dd
                  className={
                    highlight
                      ? "mt-0.5 text-base font-bold tabular text-brand"
                      : "mt-0.5 font-medium tabular-nums"
                  }
                >
                  {val}
                </dd>
              </div>
            ))}
            <div className="col-span-1 rounded-md border border-line bg-surface px-2.5 py-2 sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {family ? t("estFamily") : t("estPension")}
              </dt>
              <dd className="mt-0.5 text-base font-bold">
                {family
                  ? amount(s.enhanced_family_pension ?? s.ordinary_family_pension)
                  : amount(s.basic_pension)}
              </dd>
            </div>
            <div className="rounded-md border border-line/60 bg-sunken/50 px-2.5 py-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {t("estGratuity")}
              </dt>
              <dd className="mt-0.5 font-medium">{amount(s.gratuity)}</dd>
            </div>
            {s.net_gratuity !== s.gratuity ? (
              <div className="rounded-md border border-line/60 bg-sunken/50 px-2.5 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  {t("netGratuity")}
                </dt>
                <dd className="mt-0.5 font-medium">{amount(s.net_gratuity)}</dd>
              </div>
            ) : null}
          </dl>
          {preview?.status === "BLOCKED" ? (
            <p className="rounded-md border border-status-warn/30 bg-status-warn/10 px-3 py-2 text-sm text-status-warn">
              {t("calcBlocked", {
                code: formatBlockedCode(preview.blockedCode, tw, tw.has),
              })}
            </p>
          ) : null}
          <div
            className={cn(
              "rounded-md border px-3 py-2.5 text-sm font-medium",
              errs
                ? "border-status-bad/30 bg-status-bad/10 text-status-bad"
                : "border-status-good/30 bg-status-good/10 text-status-good",
            )}
          >
            {t("issuesCount", { count: errs })}
          </div>
        </CardContent>
      </Card>
    </aside>
  );
}
