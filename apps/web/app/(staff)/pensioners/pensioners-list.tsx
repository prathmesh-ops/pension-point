"use client";

import type {
  PensionerCatalogPreviewView,
  PensionerDetailView,
  PensionerListItem,
  PensionersListView,
} from "@pp/shared";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  Input,
  Money,
  PageHeader,
  Select,
  StatCard,
  StatusChip,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { Database, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { call, useApiErrorText, useResource } from "../../../lib/use-api";
import { ensureLegacyPensioner } from "./ensure-legacy-pensioner";
import { canHoldPensionForRow, canRecordLcForRow } from "./lc-action-eligibility";
import { usePensionerLcActions } from "./pensioner-lc-dialogs";
import { usePensionerLocalPatches, type PensionerLocalPatch } from "./pensioner-local-patches";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function pensionerDetailHref(row: PensionerListItem) {
  if (row.rowKind === "register") return `/pensioners/${row.id}`;
  return `/pensioners/${encodeURIComponent(row.pensionerNo)}`;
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

export function PensionersList({
  canRecordLc,
  canDetach,
  canEditCycle,
  canLoadDemo,
}: {
  canRecordLc: boolean;
  canDetach: boolean;
  canEditCycle: boolean;
  canLoadDemo: boolean;
}) {
  const t = useTranslations("pensioners");
  const tw = useTranslations("wf");
  const errText = useApiErrorText();
  const router = useRouter();
  const { data, loading, error, reload } = useResource<PensionersListView>("/pensioners");
  const catalogPreview = useResource<PensionerCatalogPreviewView>("/demo/legacy-catalog-preview");
  const reloadCatalog = catalogPreview.reload;
  const demo = useResource<{
    demoPensioners: number;
    demoLcRows: number;
    demoLegacyLoaded: number;
    demoLegacyCatalog: number;
  }>(canLoadDemo ? "/demo" : null);
  const reloadDemo = demo.reload;
  const [searchQuery, setSearchQuery] = useState("");
  const [lcFilter, setLcFilter] = useState("");
  const [payFilter, setPayFilter] = useState("");
  const [seedBusy, setSeedBusy] = useState(false);
  const [rowActionBusy, setRowActionBusy] = useState<string | null>(null);
  const [demoMsg, setDemoMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    await Promise.all([reload(), reloadCatalog(), canLoadDemo ? reloadDemo() : Promise.resolve()]);
  }, [reload, reloadCatalog, reloadDemo, canLoadDemo]);

  const { applyPatch, patches } = usePensionerLocalPatches();

  const { openUploadDlc, openUploadDlcLocal, openHold, openHoldLocal, dialogs } =
    usePensionerLcActions({
      onDone: refreshAll,
      onLocalDlc: (no, patch) => applyPatch(no, patch),
      onLocalHold: (no, patch) => applyPatch(no, patch),
    });

  const resolveRegisterId = useCallback(async (row: PensionerListItem) => {
    if (row.rowKind === "register") return row.id;
    const r = await ensureLegacyPensioner(row.pensionerNo);
    return r.id;
  }, []);

  const monthName = data ? t(`months.${data.lcDueMonth}` as "months.11") : "";

  const registerCount = data?.items.length ?? 0;
  const catalogOnlyCount = catalogPreview.data?.items.length ?? 0;

  const applyLocalPatch = (
    row: PensionerListItem,
    patch: PensionerLocalPatch | undefined,
  ): PensionerListItem => (patch ? { ...row, ...patch } : row);

  const items = useMemo(() => {
    const register = data?.items ?? [];
    const catalog = catalogPreview.data?.items ?? [];
    const registerNos = new Set(register.map((r) => r.pensionerNo));
    const merged: PensionerListItem[] = [
      ...register,
      ...catalog.filter((c) => !registerNos.has(c.pensionerNo)),
    ]
      .map((r) => applyLocalPatch(r, patches[r.pensionerNo]))
      .sort((a, b) => a.name.localeCompare(b.name, "en"));
    return merged.filter((r) => {
      if (lcFilter && r.lcStatus !== lcFilter) return false;
      if (payFilter && r.payStatus !== payFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.pensionerNo.toLowerCase().includes(q) &&
        !(r.ppoNo?.toLowerCase().includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [data, catalogPreview.data, lcFilter, payFilter, searchQuery, patches]);

  const cycleYear = data?.cycleYear ?? new Date().getFullYear();
  const listLoading = loading || catalogPreview.loading;
  const mergedCount = registerCount + catalogOnlyCount;
  const isEmpty = !listLoading && mergedCount === 0;
  const catalogCount = demo.data?.demoLegacyCatalog ?? 0;
  const legacyLoaded = demo.data?.demoLegacyLoaded ?? catalogCount - catalogOnlyCount;
  const catalogRemaining = Math.max(0, catalogCount - legacyLoaded);
  const showAppendDemo = canLoadDemo && catalogRemaining > 0;
  const showMergedTable = listLoading || mergedCount > 0;

  const runUploadDlc = useCallback(
    async (row: PensionerListItem, e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setActionError(null);
      setRowActionBusy(row.id);
      const year = row.lcCycleYear || cycleYear;
      try {
        if (row.rowKind === "catalog") {
          try {
            const regId = await resolveRegisterId(row);
            const detail = await call<PensionerDetailView>(`/pensioners/${regId}`);
            const cy = detail.ok ? detail.body!.lcCycleYear : year;
            openUploadDlc(regId, cy);
            return;
          } catch {
            openUploadDlcLocal(row.pensionerNo, year);
            return;
          }
        }
        const regId = await resolveRegisterId(row);
        const detail = await call<PensionerDetailView>(`/pensioners/${regId}`);
        const cy = detail.ok ? detail.body!.lcCycleYear : year;
        openUploadDlc(regId, cy);
      } catch (ex) {
        setActionError(ex instanceof Error ? ex.message : errText(ex));
      } finally {
        setRowActionBusy(null);
      }
    },
    [resolveRegisterId, openUploadDlc, openUploadDlcLocal, cycleYear, errText],
  );

  const runHold = useCallback(
    async (row: PensionerListItem, e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setActionError(null);
      setRowActionBusy(row.id);
      try {
        if (row.rowKind === "catalog") {
          try {
            const regId = await resolveRegisterId(row);
            openHold(regId);
            return;
          } catch {
            openHoldLocal(row.pensionerNo);
            return;
          }
        }
        const regId = await resolveRegisterId(row);
        openHold(regId);
      } catch (ex) {
        setActionError(ex instanceof Error ? ex.message : errText(ex));
      } finally {
        setRowActionBusy(null);
      }
    },
    [resolveRegisterId, openHold, openHoldLocal, errText],
  );

  const columns = useMemo<ColumnDef<PensionerListItem, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: tw("employee"),
        enableHiding: false,
        cell: (c) => {
          const r = c.row.original;
          return (
            <Link
              href={pensionerDetailHref(r)}
              className="group flex items-center gap-2.5 font-semibold text-ink hover:text-brand"
            >
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand"
              >
                {initialsOf(r.name)}
              </span>
              <div>
                <span className="block group-hover:underline underline-offset-2">{r.name}</span>
                <span className="tabular block text-xs font-normal text-ink-muted">
                  {r.pensionerNo}
                </span>
              </div>
            </Link>
          );
        },
      },
      {
        accessorKey: "pensionerNo",
        header: t("pensionerNo"),
        cell: (c) => <span className="tabular text-sm">{c.getValue<string>()}</span>,
        meta: { hideBelow: "lg" },
      },
      {
        accessorKey: "ppoNo",
        header: t("ppo"),
        cell: (c) => c.getValue<string | null>() ?? "—",
      },
      {
        id: "pay",
        header: t("filterPay"),
        accessorFn: (r) => r.payStatus,
        cell: (c) => {
          const s = c.getValue<string>();
          return (
            <StatusChip tone={PAY_TONE[s] ?? "draft"}>
              {t(`payStatus.${s}` as "payStatus.ACTIVE")}
            </StatusChip>
          );
        },
      },
      {
        id: "lc",
        header: t("filterLc"),
        accessorFn: (r) => r.lcStatus,
        cell: (c) => {
          const s = c.getValue<string>();
          return (
            <StatusChip tone={LC_TONE[s] ?? "draft"}>
              {t(`lcStatus.${s}` as "lcStatus.PENDING")}
            </StatusChip>
          );
        },
      },
      {
        accessorKey: "lastBillMonth",
        header: t("lastPaid"),
        cell: (c) => c.getValue<string | null>() ?? "—",
        meta: { hideBelow: "md" },
      },
      {
        accessorKey: "basicPension",
        header: t("basic"),
        cell: (c) => <Money amount={c.getValue<string>()} paise={false} />,
        meta: { align: "right", hideBelow: "xl" },
      },
      {
        id: "actions",
        header: "",
        cell: (c) => {
          const r = c.row.original;
          if (!canRecordLc && !canDetach) return null;
          const busy = rowActionBusy === r.id;
          return (
            <div className="flex min-w-[6.5rem] flex-col items-stretch gap-1">
              {canRecordLc ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={busy}
                  disabled={!canRecordLcForRow(r)}
                  title={!canRecordLcForRow(r) ? t("uploadDlcAlready") : undefined}
                  onClick={(e) => void runUploadDlc(r, e)}
                >
                  {t("uploadDlc")}
                </Button>
              ) : null}
              {canDetach ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-status-bad disabled:text-ink-muted"
                  loading={busy}
                  disabled={!canHoldPensionForRow(r)}
                  title={!canHoldPensionForRow(r) ? t("holdNotActive") : undefined}
                  onClick={(e) => void runHold(r, e)}
                >
                  {t("holdPension")}
                </Button>
              ) : null}
            </div>
          );
        },
        meta: { align: "right" },
      },
    ],
    [t, tw, canRecordLc, canDetach, runUploadDlc, runHold, rowActionBusy],
  );

  const loadDemoPensioners = async () => {
    setSeedBusy(true);
    setDemoMsg(null);
    const r = await call<{
      added: number;
      legacyLoaded: number;
      catalog: number;
    }>("/demo/seed-pensioners", { method: "POST" });
    setSeedBusy(false);
    if (r.ok) {
      const body = r.body!;
      setDemoMsg(
        body.added > 0
          ? t("demoSeedSuccess", {
              added: body.added,
              legacy: body.legacyLoaded,
              catalog: body.catalog,
            })
          : t("demoSeedNoneAdded", { legacy: body.legacyLoaded, catalog: body.catalog }),
      );
      await reload();
      await reloadDemo();
      await reloadCatalog();
    } else {
      const code = (r.body as { code?: string })?.code;
      setDemoMsg(
        code === "demo.pensionersExist"
          ? t("demoCatalogComplete", { catalog: catalogCount })
          : tw("loadFailed"),
      );
    }
  };

  const seedLc = async () => {
    setSeedBusy(true);
    await call("/demo/seed-lc", { method: "POST" });
    setSeedBusy(false);
    await reload();
    await reloadDemo();
    await reloadCatalog();
  };

  const showSeedLc =
    canLoadDemo && (demo.data?.demoPensioners ?? 0) > 0 && (demo.data?.demoLcRows ?? 0) === 0;

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        meta={
          data ? (
            <StatusChip tone="in-progress">
              {t("cycleYear", { year: data.cycleYear })}
              {" · "}
              {t("dueIn", { month: monthName })}
            </StatusChip>
          ) : undefined
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {showAppendDemo || (canLoadDemo && registerCount === 0 && catalogOnlyCount > 0) ? (
              <Button
                type="button"
                variant="secondary"
                loading={seedBusy}
                onClick={loadDemoPensioners}
              >
                {registerCount === 0 && catalogOnlyCount > 0
                  ? t("demoLoadPensioners")
                  : t("demoAppendPensioners", {
                      count: catalogRemaining,
                      loaded: legacyLoaded,
                      catalog: catalogCount,
                    })}
              </Button>
            ) : null}
            {showSeedLc ? (
              <Button type="button" variant="secondary" loading={seedBusy} onClick={seedLc}>
                {t("seedLcSample")}
              </Button>
            ) : null}
            {canEditCycle ? (
              <Button asChild variant="outline">
                <Link href="/admin/cycle">{t("cycleSettings")}</Link>
              </Button>
            ) : null}
          </div>
        }
      />
      <p className="max-w-3xl text-ink-muted">{t("intro")}</p>
      {canLoadDemo ? (
        <p className="text-sm text-ink-muted">
          {catalogCount > 0
            ? t("demoCatalogProgress", {
                loaded: legacyLoaded,
                catalog: catalogCount,
                register: registerCount,
                preview: catalogOnlyCount,
              })
            : t("demoCatalogHint", { count: catalogCount })}
        </p>
      ) : null}
      {demoMsg ? (
        <p className="text-sm text-ink-muted" role="status">
          {demoMsg}
        </p>
      ) : null}
      {actionError ? (
        <p className="text-sm text-status-bad" role="alert">
          {actionError}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-status-bad">
          {t("loadFailed")}
        </p>
      ) : null}

      {isEmpty && canLoadDemo ? (
        <Card>
          <CardHeader>
            <Database aria-hidden className="size-5 text-brand" />
            <CardTitle>{t("demoEmptyTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="max-w-3xl text-ink-muted">
              {t("demoEmptyIntro", { count: catalogCount })}
            </p>
            <div>
              <Button loading={seedBusy} onClick={loadDemoPensioners}>
                {t("demoLoadPensioners")}
              </Button>
            </div>
            <p className="text-sm text-ink-muted">{t("demoLoadFullHint")}</p>
            {demoMsg ? (
              <p role="alert" className="text-sm text-status-bad">
                {demoMsg}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {showMergedTable ? (
        <>
          <p className="text-sm text-ink-muted">
            {t("mergedListHint", {
              register: registerCount,
              preview: catalogOnlyCount,
              total: mergedCount,
            })}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("stats.onBill")} value={data ? String(data.counts.active) : "—"} />
            <StatCard
              label={t("stats.held")}
              value={data ? String(data.counts.detached) : "—"}
              hintTone={data?.counts.detached ? "bad" : "default"}
            />
            <StatCard
              label={t("stats.lcReceived")}
              value={data ? String(data.counts.lcReceived) : "—"}
              hintTone="ok"
            />
            <StatCard
              label={t("stats.lcPending")}
              value={data ? String(data.counts.lcPending) : "—"}
            />
          </div>

          <div className="flex flex-col gap-3">
            <DataTable
              columns={columns}
              data={items}
              getRowId={(r) => r.id}
              columnChooser={false}
              onRowActivate={(r) => router.push(pensionerDetailHref(r))}
              toolbar={
                <div className="flex flex-1 flex-wrap items-center gap-2.5">
                  <div className="relative min-w-56 flex-1">
                    <Search
                      aria-hidden
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
                    />
                    <Input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t("searchPlaceholder")}
                      aria-label={t("searchPlaceholder")}
                      className="h-10 min-h-10 rounded-lg border-line bg-surface pl-9 text-sm shadow-2xs"
                    />
                  </div>
                  <Select
                    aria-label={t("filterLc")}
                    value={lcFilter}
                    onChange={(e) => setLcFilter(e.target.value)}
                    wrapperClassName="h-10 min-h-10 w-auto min-w-44"
                    className="text-sm"
                  >
                    <option value="">{t("filterLc")}</option>
                    {["RECEIVED", "PENDING", "EXEMPT"].map((s) => (
                      <option key={s} value={s}>
                        {t(`lcStatus.${s}` as "lcStatus.PENDING")}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label={t("filterPay")}
                    value={payFilter}
                    onChange={(e) => setPayFilter(e.target.value)}
                    wrapperClassName="h-10 min-h-10 w-auto min-w-44"
                    className="text-sm"
                  >
                    <option value="">{t("filterPay")}</option>
                    {["ACTIVE", "DETACHED", "SUSPENDED"].map((s) => (
                      <option key={s} value={s}>
                        {t(`payStatus.${s}` as "payStatus.ACTIVE")}
                      </option>
                    ))}
                  </Select>
                </div>
              }
              labels={{
                caption: t("title"),
                empty: listLoading ? tw("loading") : t("empty"),
                columns: t("columns"),
                sortAscending: tw("sortAsc"),
                sortDescending: tw("sortDesc"),
              }}
            />
            <p className="text-sm text-ink-muted">{t("openDetailHint")}</p>
          </div>
        </>
      ) : null}

      {dialogs}
    </div>
  );
}
