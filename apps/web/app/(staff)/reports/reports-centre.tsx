"use client";

import type { GrievancesListView, PensionersListView } from "@pp/shared";
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  PageHeader,
  StatCard,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@pp/ui";
import {
  BarChart3,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  ReceiptIndianRupee,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useResource } from "../../../lib/use-api";
import type { CaseItem } from "../cases/case-list";
import type { RollMonthItem } from "../roll/roll-list";

interface ReportDef {
  id: string;
  group: "standard" | "statutory";
  titleKey: string;
  descKey: string;
  cadenceKey: string;
  count: number;
  rows: Record<string, string | number | null>[];
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(rows: Record<string, string | number | null>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]!);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join(
    "\n",
  );
}

export function ReportsCentre({ permissions }: { permissions: string[] }) {
  const t = useTranslations("reportsCentre");
  const tc = useTranslations("common");
  const has = (p: string) => permissions.includes(p);
  const canExport = has("report.export") || has("report.view");

  const cases = useResource<{ items: CaseItem[] }>(
    has("case.view.scope") || has("case.view.all") ? "/cases?view=all" : null,
  );
  const pensioners = useResource<PensionersListView>(has("pensioner.view") ? "/pensioners" : null);
  const rolls = useResource<{ items: RollMonthItem[]; activePensioners: number }>(
    has("roll.view") ? "/roll-months" : null,
  );
  const requests = useResource<GrievancesListView>(has("request.view") ? "/requests" : null);

  const [tab, setTab] = useState<"library" | "statutory">("library");
  const [preview, setPreview] = useState<ReportDef | null>(null);

  const reports = useMemo<ReportDef[]>(() => {
    const caseRows = (cases.data?.items ?? []).map((c) => ({
      caseNo: c.caseNo,
      employeeName: c.employeeName,
      department: c.departmentName,
      category: c.category,
      status: c.status,
      eventDate: c.eventDate,
      basicPension: c.calc?.basic_pension ?? "",
    }));
    const pensRows = (pensioners.data?.items ?? []).map((p) => ({
      pensionerNo: p.pensionerNo,
      ppoNo: p.ppoNo ?? "",
      name: p.name,
      category: p.category,
      payStatus: p.payStatus,
      basicPension: p.basicPension,
      lcStatus: p.lcStatus,
    }));
    const rollRows = (rolls.data?.items ?? []).map((r) => ({
      month: r.month,
      status: r.status,
      pensioners: r.pensionerCount,
      gross: r.gross,
      deductions: r.deductions,
      net: r.net,
      billNo: r.billNo ?? "",
    }));
    const grvRows = (requests.data?.items ?? []).map((g) => ({
      requestNo: g.requestNo,
      pensioner: g.pensionerName,
      category: g.category,
      channel: g.channel,
      status: g.status,
      targetDate: g.targetDate,
    }));

    return [
      {
        id: "monthly-bill-register",
        group: "standard",
        titleKey: "r.billRegisterTitle",
        descKey: "r.billRegisterDesc",
        cadenceKey: "cadence.monthly",
        count: rollRows.length,
        rows: rollRows,
      },
      {
        id: "lc-status-register",
        group: "standard",
        titleKey: "r.lcStatusTitle",
        descKey: "r.lcStatusDesc",
        cadenceKey: "cadence.seasonal",
        count: pensRows.length,
        rows: pensRows,
      },
      {
        id: "grievance-register",
        group: "standard",
        titleKey: "r.grievanceTitle",
        descKey: "r.grievanceDesc",
        cadenceKey: "cadence.onDemand",
        count: grvRows.length,
        rows: grvRows,
      },
      {
        id: "ppo-case-register",
        group: "statutory",
        titleKey: "r.ppoRegisterTitle",
        descKey: "r.ppoRegisterDesc",
        cadenceKey: "cadence.onDemand",
        count: caseRows.length,
        rows: caseRows,
      },
      {
        id: "held-stoppage-register",
        group: "statutory",
        titleKey: "r.heldTitle",
        descKey: "r.heldDesc",
        cadenceKey: "cadence.monthly",
        count: pensRows.filter((p) => p.payStatus !== "ACTIVE").length,
        rows: pensRows.filter((p) => p.payStatus !== "ACTIVE"),
      },
    ];
  }, [cases.data, pensioners.data, rolls.data, requests.data]);

  const standard = reports.filter((r) => r.group === "standard");
  const statutory = reports.filter((r) => r.group === "statutory");
  const shownStandard = tab === "library" ? standard : [];

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        titleClassName="font-serif text-[1.75rem] font-bold sm:text-[2rem]"
      />
      <p className="-mt-3 text-sm text-ink-muted">{t("intro")}</p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("kpiStandard")}
          value={<span className="tabular">{standard.length}</span>}
          hint={t("kpiStandardHint")}
          icon={<FileText className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiStatutory")}
          value={<span className="tabular">{statutory.length}</span>}
          hint={t("kpiStatutoryHint")}
          icon={<ShieldCheck className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiPensioners")}
          value={<span className="tabular">{pensioners.data?.items.length ?? 0}</span>}
          hint={t("kpiPensionersHint")}
          icon={<BarChart3 className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiRolls")}
          value={<span className="tabular">{rolls.data?.items.length ?? 0}</span>}
          hint={t("kpiRollsHint")}
          icon={<Clock className="size-4" />}
          iconTone="amber"
        />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="library" count={reports.length}>
            {t("tabs.library")}
          </TabsTrigger>
          <TabsTrigger value="statutory" count={statutory.length}>
            {t("tabs.statutory")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {shownStandard.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink-muted uppercase tracking-wider">
            {t("groupStandard")}
          </h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shownStandard.map((r) => (
              <ReportCard
                key={r.id}
                report={r}
                canExport={canExport}
                onPreview={() => setPreview(r)}
                t={t}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink-muted uppercase tracking-wider">
          {t("groupStatutory")}
        </h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {statutory.map((r) => (
            <ReportCard
              key={r.id}
              report={r}
              canExport={canExport}
              onPreview={() => setPreview(r)}
              t={t}
            />
          ))}
        </div>
      </section>

      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent title={preview ? t(preview.titleKey) : ""} closeLabel={tc("close")}>
          {preview ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-ink-muted">{t(preview.descKey)}</p>
              {preview.rows.length === 0 ? (
                <p className="rounded-lg border border-line bg-sunken/40 p-4 text-sm text-ink-muted">
                  {t("emptyRows")}
                </p>
              ) : (
                <div className="max-h-80 overflow-auto rounded-lg border border-line">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-sunken/60">
                      <tr>
                        {Object.keys(preview.rows[0]!).map((k) => (
                          <th key={k} className="border-b border-line px-2.5 py-2 font-semibold">
                            {k}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.slice(0, 20).map((row, idx) => (
                        <tr key={idx} className="border-b border-line/60 last:border-none">
                          {Object.values(row).map((val, j) => (
                            <td key={j} className="px-2.5 py-1.5 whitespace-nowrap">
                              {String(val ?? "—")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ReportCard({
  report,
  canExport,
  onPreview,
  t,
}: {
  report: ReportDef;
  canExport: boolean;
  onPreview: () => void;
  t: (k: string, values?: Record<string, string | number>) => string;
}) {
  return (
    <Card className="flex flex-col justify-between p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-amber-200/80 bg-amber-50 text-amber-700">
          <ReceiptIndianRupee aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-ink">{t(report.titleKey)}</h3>
          <p className="mt-0.5 text-xs text-ink-muted">{t(report.descKey)}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span className="rounded-full border border-line bg-sunken/60 px-2.5 py-0.5 font-medium text-ink">
          {t(report.cadenceKey)}
        </span>
        <span className="tabular">{t("rowCount", { count: report.count })}</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
        <Button size="sm" variant="outline" onClick={onPreview}>
          <Eye aria-hidden className="size-3.5" />
          {t("preview")}
        </Button>
        {canExport ? (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={report.rows.length === 0}
              onClick={() =>
                downloadFile(`${report.id}.csv`, toCsv(report.rows), "text/csv;charset=utf-8")
              }
            >
              <FileSpreadsheet aria-hidden className="size-3.5" />
              {t("csv")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={report.rows.length === 0}
              onClick={() =>
                downloadFile(
                  `${report.id}.json`,
                  JSON.stringify(report.rows, null, 2),
                  "application/json",
                )
              }
            >
              <Download aria-hidden className="size-3.5" />
              {t("json")}
            </Button>
          </>
        ) : null}
      </div>
    </Card>
  );
}
