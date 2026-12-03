"use client";

import type { LegacyPensionerLookupView, PensionerDetailView } from "@pp/shared";
import type { PensionerLocalPatch } from "./pensioner-local-patches";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  DateText,
  Money,
  PageHeader,
  Skeleton,
  StatusChip,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, CheckCircle2, FileCheck2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DetailRow } from "../../../components/detail-field";
import { call, useResource } from "../../../lib/use-api";
import { ensureLegacyPensioner } from "./ensure-legacy-pensioner";
import { canHoldPensionForRow, canRecordLcForRow } from "./lc-action-eligibility";
import { usePensionerLcActions } from "./pensioner-lc-dialogs";
import { usePensionerLocalPatches } from "./pensioner-local-patches";

function mergeLocalPatch(d: PensionerDetailView, patch?: PensionerLocalPatch): PensionerDetailView {
  if (!patch) return d;
  return {
    ...d,
    lcStatus: patch.lcStatus ?? d.lcStatus,
    lcReceivedOn: patch.lcReceivedOn !== undefined ? patch.lcReceivedOn : d.lcReceivedOn,
    lcSource: patch.lcSource !== undefined ? patch.lcSource : d.lcSource,
    payStatus: patch.payStatus ?? d.payStatus,
    lastBillMonth: patch.lastBillMonth !== undefined ? patch.lastBillMonth : d.lastBillMonth,
  };
}

const LC_TONE: Record<string, StatusTone> = {
  RECEIVED: "approved",
  PENDING: "held",
  EXEMPT: "imported",
};

const PAY_TONE: Record<string, StatusTone> = {
  ACTIVE: "approved",
  DETACHED: "rejected",
  SUSPENDED: "held",
};

export function PensionerDetail({
  id,
  pensionerNo,
  canRecordLc,
  canDetach,
}: {
  id?: string;
  pensionerNo?: string;
  canEnsureLegacy?: boolean;
  canRecordLc: boolean;
  canDetach: boolean;
}) {
  const t = useTranslations("pensioners");
  const tw = useTranslations("wf");
  const tr = useTranslations("roll");
  const router = useRouter();
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const register = useResource<PensionerDetailView>(id ? `/pensioners/${id}` : null);
  const legacy = useResource<LegacyPensionerLookupView>(
    pensionerNo ? `/demo/legacy-pensioner?no=${encodeURIComponent(pensionerNo)}` : null,
  );

  useEffect(() => {
    if (id || !pensionerNo) return;
    if (legacy.loading) return;
    if (legacy.data?.inRegister && legacy.data.registerId) {
      router.replace(`/pensioners/${legacy.data.registerId}`);
    }
  }, [id, pensionerNo, legacy.loading, legacy.data, router]);

  const loading = id ? register.loading : legacy.loading;
  const error = id ? register.error : legacy.error;
  const rawData = id ? register.data : legacy.data?.detail ?? null;
  const { applyPatch, patchFor, patches } = usePensionerLocalPatches();
  const data = useMemo(
    () => (rawData ? mergeLocalPatch(rawData, patchFor(rawData.pensionerNo)) : null),
    [rawData, patchFor, patches],
  );

  const refreshDetail = useCallback(async () => {
    if (id) await register.reload();
    else await legacy.reload();
  }, [id, register, legacy]);

  const { openUploadDlc, openUploadDlcLocal, openHold, openHoldLocal, dialogs } = usePensionerLcActions({
    onDone: refreshDetail,
    onLocalDlc: (no, patch) => applyPatch(no, patch),
    onLocalHold: (no, patch) => applyPatch(no, patch),
  });

  const resolveRegisterId = useCallback(async (): Promise<string> => {
    if (id) return id;
    if (legacy.data?.registerId) return legacy.data.registerId;
    if (pensionerNo) {
      const r = await ensureLegacyPensioner(pensionerNo);
      router.replace(`/pensioners/${r.id}`);
      return r.id;
    }
    throw new Error("missing pensioner");
  }, [id, legacy.data?.registerId, pensionerNo, router]);

  const historyCols = useMemo<ColumnDef<PensionerDetailView["pensionHistory"][0], unknown>[]>(
    () => [
      {
        accessorKey: "month",
        header: tr("month"),
        cell: (c) => <span className="tabular">{c.getValue<string>()}</span>,
      },
      {
        accessorKey: "rollStatus",
        header: tr("status"),
        cell: (c) => tr(`status_.${c.getValue<string>()}` as "status_.CLOSED"),
      },
      {
        accessorKey: "gross",
        header: tr("gross"),
        cell: (c) => <Money amount={c.getValue<string>()} paise={false} />,
        meta: { align: "right", hideBelow: "md" },
      },
      {
        accessorKey: "deductions",
        header: tr("deductions"),
        cell: (c) => <Money amount={c.getValue<string>()} paise={false} />,
        meta: { align: "right", hideBelow: "lg" },
      },
      {
        accessorKey: "net",
        header: tr("net"),
        cell: (c) => <Money amount={c.getValue<string>()} paise={false} />,
        meta: { align: "right" },
      },
      {
        accessorKey: "billNo",
        header: tr("billNo"),
        cell: (c) => c.getValue<string | null>() ?? "—",
        meta: { hideBelow: "xl" },
      },
    ],
    [tr],
  );

  const runUploadDlc = async () => {
    setActionError(null);
    setActionBusy(true);
    const year = data?.lcCycleYear ?? new Date().getFullYear();
    const catalogNo = data?.rowKind === "catalog" ? data.pensionerNo : pensionerNo;
    try {
      if (catalogNo && !id) {
        try {
          const regId = await resolveRegisterId();
          const detail = await call<PensionerDetailView>(`/pensioners/${regId}`);
          const cy = detail.ok ? detail.body!.lcCycleYear : year;
          openUploadDlc(regId, cy);
          return;
        } catch {
          openUploadDlcLocal(catalogNo, year);
          return;
        }
      }
      const regId = await resolveRegisterId();
      const detail = await call<PensionerDetailView>(`/pensioners/${regId}`);
      const cy = detail.ok ? detail.body!.lcCycleYear : year;
      openUploadDlc(regId, cy);
    } catch (ex) {
      setActionError(ex instanceof Error ? ex.message : t("loadFailed"));
    } finally {
      setActionBusy(false);
    }
  };

  const runHold = async () => {
    setActionError(null);
    setActionBusy(true);
    const catalogNo = data?.rowKind === "catalog" ? data.pensionerNo : pensionerNo;
    try {
      if (catalogNo && !id) {
        try {
          const regId = await resolveRegisterId();
          openHold(regId);
          return;
        } catch {
          openHoldLocal(catalogNo);
          return;
        }
      }
      const regId = await resolveRegisterId();
      openHold(regId);
    } catch (ex) {
      setActionError(ex instanceof Error ? ex.message : t("loadFailed"));
    } finally {
      setActionBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-3 p-4 sm:p-6">
        <Skeleton className="mb-6 h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <PageHeader title={t("title")} />
        <p role="alert" className="text-status-bad">
          {t("detailNotFound")}
        </p>
        <Link className="underline" href="/pensioners">
          {t("backToList")}
        </Link>
      </div>
    );
  }

  const p = data;
  const lcAttention = p.lcStatus === "PENDING" && p.payStatus === "ACTIVE";
  const fromCatalog = p.rowKind === "catalog";

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      {fromCatalog ? (
        <p className="rounded-md border border-brand/30 bg-brand/5 px-3 py-2 text-sm text-ink-muted">{t("catalogDetailHint")}</p>
      ) : null}
      <PageHeader
        eyebrow={
          <Link href="/pensioners" className="hover:underline">
            {t("eyebrow")} · <span className="tabular">{p.pensionerNo}</span>
          </Link>
        }
        title={p.name}
        meta={
          <>
            <StatusChip tone={PAY_TONE[p.payStatus] ?? "draft"}>
              {t(`payStatus.${p.payStatus}`)}
            </StatusChip>
            <StatusChip tone={LC_TONE[p.lcStatus] ?? "draft"}>
              {t(`lcStatus.${p.lcStatus}`)}
            </StatusChip>
            <StatusChip tone="manual">{tw(`category.${p.category}`)}</StatusChip>
            {p.source === "DEMO" ? <StatusChip tone="imported">{tw("demoData")}</StatusChip> : null}
          </>
        }
        actions={
          p.caseId ? (
            <Button asChild variant="outline">
              <Link href={`/cases/${p.caseId}`}>{t("openCase")}</Link>
            </Button>
          ) : undefined
        }
      />

      {lcAttention ? (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3 pt-5">
            <AlertTriangle aria-hidden className="size-5 text-status-warn" />
            <p className="flex-1 text-sm">
              <span className="font-semibold">{t("lcAttentionTitle")}: </span>
              {t("lcAttentionBody", { year: p.lcCycleYear })}
            </p>
          </CardContent>
        </Card>
      ) : p.lcStatus === "RECEIVED" ? (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3 pt-5">
            <CheckCircle2 aria-hidden className="size-5 text-status-ok" />
            <p className="flex-1 text-sm">
              <span className="font-semibold">{t("lcOkTitle")}: </span>
              {t("lcOkBody", { year: p.lcCycleYear })}
            </p>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("tabProfile")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <DetailRow label={t("ppo")}>
                  <span className="tabular">{p.ppoNo ?? "—"}</span>
                </DetailRow>
                <DetailRow label={tw("pensionType")}>{tw(`category.${p.category}`)}</DetailRow>
                <DetailRow label={t("detail.dob")}>
                  <DateText value={p.dateOfBirth} />
                </DetailRow>
                <DetailRow label={t("detail.commencement")}>
                  <DateText value={p.commencementDate} />
                </DetailRow>
                <DetailRow label={t("basic")}>
                  <Money amount={p.basicPension} paise={false} />
                </DetailRow>
                <DetailRow label={t("lastPaid")}>{p.lastBillMonth ?? "—"}</DetailRow>
                <DetailRow label={t("detail.cvp")}>
                  {Number(p.cvpAmount) > 0 ? <Money amount={p.cvpAmount} paise={false} /> : "—"}
                </DetailRow>
                {p.cvpFrom ? (
                  <DetailRow label={t("detail.cvpFrom")}>
                    <DateText value={p.cvpFrom} />
                  </DetailRow>
                ) : null}
                <DetailRow label={t("detail.bank")}>
                  {p.bankAccountLast4 ? (
                    <span className="tabular">••{p.bankAccountLast4}</span>
                  ) : (
                    "—"
                  )}
                </DetailRow>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <ShieldCheck aria-hidden className="size-5 text-brand" />
              <CardTitle>{t("tabCertificate")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <DetailRow label={t("currentCycle")}>{String(p.lcCycleYear)}</DetailRow>
                <DetailRow label={t("filterLc")}>
                  <StatusChip tone={LC_TONE[p.lcStatus] ?? "draft"}>
                    {t(`lcStatus.${p.lcStatus}`)}
                  </StatusChip>
                </DetailRow>
                <DetailRow label={t("receivedOn")}>
                  {p.lcReceivedOn ? <DateText value={p.lcReceivedOn} /> : "—"}
                </DetailRow>
                <DetailRow label={t("source")}>
                  {p.lcSource ? t(`lcSource.${p.lcSource}`) : "—"}
                </DetailRow>
              </dl>
              {p.lcCycles.length > 0 ? (
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {p.lcCycles.map((c) => (
                    <li
                      key={c.cycleYear}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                    >
                      <span className="font-semibold tabular">{c.cycleYear}</span>
                      <StatusChip tone={LC_TONE[c.status] ?? "draft"}>
                        {t(`lcStatus.${c.status}`)}
                      </StatusChip>
                      <span className="text-ink-muted">
                        {c.receivedOn ? <DateText value={c.receivedOn} /> : "—"}
                        {c.source ? ` · ${t(`lcSource.${c.source}`)}` : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-muted">{t("noLcHistory")}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("tabHistory")}</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={historyCols}
                data={p.pensionHistory}
                getRowId={(r) => r.month}
                labels={{
                  caption: t("tabHistory"),
                  empty: t("noPaymentHistory"),
                  columns: t("columns"),
                  sortAscending: tw("sortAsc"),
                  sortDescending: tw("sortDesc"),
                }}
              />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          {(canRecordLc || canDetach) && (
            <Card>
              <CardHeader>
                <CardTitle>{t("sidebarActions")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {canRecordLc ? (
                  <Button
                    type="button"
                    className="w-full"
                    loading={actionBusy}
                    disabled={!data || !canRecordLcForRow(data)}
                    title={data && !canRecordLcForRow(data) ? t("uploadDlcAlready") : undefined}
                    onClick={() => void runUploadDlc()}
                  >
                    {t("uploadDlc")}
                  </Button>
                ) : null}
                {canDetach ? (
                  <Button
                    type="button"
                    variant="caution"
                    className="w-full"
                    loading={actionBusy}
                    disabled={!canHoldPensionForRow(p)}
                    title={!canHoldPensionForRow(p) ? t("holdNotActive") : undefined}
                    onClick={() => void runHold()}
                  >
                    {t("holdPension")}
                  </Button>
                ) : null}
                <p className="text-sm text-ink-muted">{t("sidebarActionsHint")}</p>
                {actionError ? (
                  <p className="text-sm text-status-bad" role="alert">
                    {actionError}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <FileCheck2 aria-hidden className="size-5 text-status-ok" />
              <CardTitle>{t("sidebarSummary")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col gap-3">
                <DetailRow label={t("filterPay")}>
                  <StatusChip tone={PAY_TONE[p.payStatus] ?? "draft"}>
                    {t(`payStatus.${p.payStatus}`)}
                  </StatusChip>
                </DetailRow>
                <DetailRow label={t("filterLc")}>
                  <StatusChip tone={LC_TONE[p.lcStatus] ?? "draft"}>
                    {t(`lcStatus.${p.lcStatus}`)} ({p.lcCycleYear})
                  </StatusChip>
                </DetailRow>
                <DetailRow label={t("basic")}>
                  <Money amount={p.basicPension} paise={false} />
                </DetailRow>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      {dialogs}
    </div>
  );
}