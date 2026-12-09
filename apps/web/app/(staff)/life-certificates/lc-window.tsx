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
  DateText,
  PageHeader,
  StatCard,
  StatusChip,
  Tabs,
  TabsList,
  TabsTrigger,
  type StatusTone,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { CheckCircle2, Clock, Eye, ShieldAlert, ShieldCheck, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { call, useApiErrorText, useResource } from "../../../lib/use-api";
import { ensureLegacyPensioner } from "../pensioners/ensure-legacy-pensioner";
import { canRecordLcForRow } from "../pensioners/lc-action-eligibility";
import { usePensionerLcActions } from "../pensioners/pensioner-lc-dialogs";
import { usePensionerLocalPatches } from "../pensioners/pensioner-local-patches";

const LC_TONE: Record<string, StatusTone> = {
  RECEIVED: "approved",
  PENDING: "held",
  EXEMPT: "imported",
};

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function LcWindow({ canRecordLc }: { canRecordLc: boolean }) {
  const t = useTranslations("pensioners");
  const tl = useTranslations("lcWindow");
  const errText = useApiErrorText();
  const { data, loading, error, reload } = useResource<PensionersListView>("/pensioners");
  const catalogPreview = useResource<PensionerCatalogPreviewView>("/demo/legacy-catalog-preview");
  const reloadCatalog = catalogPreview.reload;

  const [tab, setTab] = useState<"pending" | "not_submitted" | "held" | "verified">("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { applyPatch, patches } = usePensionerLocalPatches();
  const refreshAll = useCallback(async () => {
    await Promise.all([reload(), reloadCatalog()]);
  }, [reload, reloadCatalog]);

  const { openUploadDlc, openUploadDlcLocal, dialogs } = usePensionerLcActions({
    onDone: refreshAll,
    onLocalDlc: (no, patch) => applyPatch(no, patch),
    onLocalHold: (no, patch) => applyPatch(no, patch),
  });

  const merged = useMemo(() => {
    const reg = data?.items ?? [];
    const cat = catalogPreview.data?.items ?? [];
    const regNos = new Set(reg.map((r) => r.pensionerNo));
    return [...reg, ...cat.filter((c) => !regNos.has(c.pensionerNo))]
      .map((r) => (patches[r.pensionerNo] ? { ...r, ...patches[r.pensionerNo] } : r))
      .sort((a, b) => a.name.localeCompare(b.name, "en"));
  }, [data, catalogPreview.data, patches]);

  const counts = useMemo(() => {
    const total = merged.length;
    const verified = merged.filter((r) => r.lcStatus === "RECEIVED" || r.lcStatus === "EXEMPT");
    const provider = merged.filter((r) => r.lcSource === "PROVIDER");
    const pending = merged.filter((r) => r.lcStatus === "PENDING" && r.payStatus === "ACTIVE");
    const held = merged.filter((r) => r.payStatus === "DETACHED");
    const pct = total > 0 ? ((verified.length / total) * 100).toFixed(1) : "0.0";
    return {
      total,
      verifiedCount: verified.length,
      providerCount: provider.length,
      pendingCount: pending.length,
      heldCount: held.length,
      pct,
    };
  }, [merged]);

  const rows = useMemo(() => {
    if (tab === "verified") {
      return merged.filter((r) => r.lcStatus === "RECEIVED" || r.lcStatus === "EXEMPT");
    }
    if (tab === "held") return merged.filter((r) => r.payStatus === "DETACHED");
    if (tab === "not_submitted") {
      return merged.filter((r) => r.lcStatus === "PENDING" && !r.lcReceivedOn);
    }
    return merged.filter((r) => r.lcStatus === "PENDING");
  }, [merged, tab]);

  const cycleYear = data?.cycleYear ?? new Date().getFullYear();

  const onReview = useCallback(
    async (row: PensionerListItem) => {
      setActionError(null);
      setBusyId(row.id);
      const year = row.lcCycleYear || cycleYear;
      try {
        if (row.rowKind === "catalog") {
          try {
            const ens = await ensureLegacyPensioner(row.pensionerNo);
            const detail = await call<PensionerDetailView>(`/pensioners/${ens.id}`);
            openUploadDlc(ens.id, detail.ok ? detail.body!.lcCycleYear : year);
            return;
          } catch {
            openUploadDlcLocal(row.pensionerNo, year);
            return;
          }
        }
        const detail = await call<PensionerDetailView>(`/pensioners/${row.id}`);
        openUploadDlc(row.id, detail.ok ? detail.body!.lcCycleYear : year);
      } catch (ex) {
        setActionError(ex instanceof Error ? ex.message : errText(ex));
      } finally {
        setBusyId(null);
      }
    },
    [cycleYear, errText, openUploadDlc, openUploadDlcLocal],
  );

  const columns = useMemo<ColumnDef<PensionerListItem, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: tl("colPensioner"),
        enableHiding: false,
        cell: (c) => {
          const r = c.row.original;
          return (
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand"
              >
                {initialsOf(r.name)}
              </span>
              <div>
                <p className="font-semibold text-ink">{r.name}</p>
                <p className="tabular text-xs text-ink-muted">{r.ppoNo ?? r.pensionerNo}</p>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "lcSource",
        header: tl("colSource"),
        cell: (c) => (c.getValue<string | null>() ? t(`lcSource.${c.getValue<string>()}`) : "—"),
      },
      {
        accessorKey: "lcReceivedOn",
        header: tl("colReceived"),
        cell: (c) =>
          c.getValue<string | null>() ? <DateText value={c.getValue<string>()} /> : "—",
      },
      {
        accessorKey: "lcStatus",
        header: t("filterLc"),
        cell: (c) => {
          const s = c.getValue<string>();
          return <StatusChip tone={LC_TONE[s] ?? "draft"}>{t(`lcStatus.${s}`)}</StatusChip>;
        },
      },
      ...(canRecordLc
        ? [
            {
              id: "action",
              header: tl("colAction"),
              cell: (c) => {
                const r = c.row.original;
                if (!canRecordLcForRow(r)) return null;
                return (
                  <Button size="sm" loading={busyId === r.id} onClick={() => void onReview(r)}>
                    <Eye aria-hidden className="size-3.5" />
                    {tl("review")}
                  </Button>
                );
              },
            } satisfies ColumnDef<PensionerListItem, unknown>,
          ]
        : []),
    ],
    [t, tl, canRecordLc, busyId, onReview],
  );

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={tl("title")}
        titleClassName="font-serif text-[1.75rem] font-bold sm:text-[2rem]"
      />
      <p className="-mt-3 text-sm text-ink-muted">{tl("intro", { year: cycleYear })}</p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={tl("kpiCoverage")}
          value={<span className="tabular">{loading ? "…" : `${counts.pct}%`}</span>}
          hint={tl("kpiCoverageHint", {
            verified: counts.verifiedCount,
            total: counts.total,
          })}
          hintTone="ok"
          icon={<ShieldCheck className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={tl("kpiProvider")}
          value={<span className="tabular">{loading ? "…" : counts.providerCount}</span>}
          hint={tl("kpiProviderHint")}
          icon={<Smartphone className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={tl("kpiPending")}
          value={<span className="tabular">{loading ? "…" : counts.pendingCount}</span>}
          hint={tl("kpiPendingHint")}
          icon={<Clock className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={tl("kpiHeld")}
          value={<span className="tabular">{loading ? "…" : counts.heldCount}</span>}
          hint={tl("kpiHeldHint")}
          hintTone={counts.heldCount > 0 ? "bad" : "default"}
          icon={<ShieldAlert className="size-4" />}
          iconTone="amber"
        />
      </div>

      {actionError || error ? (
        <p role="alert" className="text-sm text-status-bad">
          {actionError ?? t("loadFailed")}
        </p>
      ) : null}

      <Card className="overflow-hidden">
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList className="px-4 pt-2">
            <TabsTrigger value="pending" count={counts.pendingCount}>
              {tl("tabs.pending")}
            </TabsTrigger>
            <TabsTrigger value="not_submitted" count={counts.pendingCount}>
              {tl("tabs.notSubmitted")}
            </TabsTrigger>
            <TabsTrigger value="held" count={counts.heldCount}>
              {tl("tabs.held")}
            </TabsTrigger>
            <TabsTrigger value="verified" count={counts.verifiedCount}>
              {tl("tabs.verified")}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <DataTable
          columns={columns}
          data={rows}
          getRowId={(r) => r.id}
          columnChooser={false}
          className="rounded-none border-0 shadow-none"
          labels={{
            caption: tl("title"),
            empty: loading ? tl("loading") : tl("empty"),
            columns: tl("columns"),
            sortAscending: tl("sortAsc"),
            sortDescending: tl("sortDesc"),
          }}
        />
      </Card>

      <Card className="border-[#E2DCF5] bg-[#F7F5FD]">
        <CardHeader borderless className="justify-between bg-transparent pb-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 aria-hidden className="size-4 text-[#5B48B8]" />
            <CardTitle className="text-base">{tl("assistanceTitle")}</CardTitle>
          </div>
          <span className="rounded-full border border-[#DDD6F3] bg-surface px-2.5 py-0.5 text-xs font-medium text-[#5B48B8]">
            {tl("assistanceBadge")}
          </span>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="tabular text-2xl font-bold text-ink">{counts.pendingCount}</p>
            <p className="text-sm font-semibold text-ink">{tl("assistPendingLabel")}</p>
            <p className="text-xs text-ink-muted">{tl("assistPendingHint")}</p>
          </div>
          <div>
            <p className="tabular text-2xl font-bold text-ink">
              {merged.filter((r) => r.lcSource === "OFFICE").length}
            </p>
            <p className="text-sm font-semibold text-ink">{tl("assistOfficeLabel")}</p>
            <p className="text-xs text-ink-muted">{tl("assistOfficeHint")}</p>
          </div>
          <div>
            <p className="tabular text-2xl font-bold text-ink">{counts.heldCount}</p>
            <p className="text-sm font-semibold text-ink">{tl("assistHeldLabel")}</p>
            <p className="text-xs text-ink-muted">{tl("assistHeldHint")}</p>
          </div>
        </CardContent>
      </Card>

      {dialogs}
    </div>
  );
}
