"use client";

import {
  Button,
  DateText,
  Money,
  PageHeader,
  StatCard,
  StatusChip,
} from "@pp/ui";
import {
  ArrowRight,
  ChevronRight,
  Database,
  FilePlus2,
  Inbox,
  LayoutDashboard,
  ScrollText,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { BrandPanel } from "../../components/brand-panel";
import { ClerkIntakeActions } from "../../components/clerk-intake-cta";
import { slaTone } from "../../components/workflow/workflow-view";
import { call, useApiErrorText, useResource } from "../../lib/use-api";
import { CASE_TONE, type CaseItem } from "./cases/case-list";
import type { RollMonthItem } from "./roll/roll-list";

/** Home: what is waiting with me, the case pipeline and this month's roll, from live data. */
export function Dashboard({ permissions }: { permissions: string[] }) {
  const t = useTranslations("home");
  const tw = useTranslations("wf");
  const tr = useTranslations("roll");
  const errorText = useApiErrorText();
  const has = (p: string) => permissions.includes(p);
  const canCreate = has("case.create");
  const canImport = has("import.run");
  const queue = useResource<{ items: CaseItem[] }>(
    has("case.action.stage") ? "/cases?view=queue" : null,
  );
  const all = useResource<{ items: CaseItem[] }>(
    has("case.view.scope") || has("case.view.all") ? "/cases?view=all" : null,
  );
  const roll = useResource<{ items: RollMonthItem[]; activePensioners: number }>(
    has("roll.view") ? "/roll-months" : null,
  );
  const demo = useResource<{ demoCases: number; demoPensioners: number }>(
    has("config.import") ? "/demo" : null,
  );
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [demoMsg, setDemoMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const mine = queue.data?.items ?? [];
  const cases = all.data?.items ?? [];
  const overdue = mine.filter((c) => c.sla === "OVERDUE").length;
  const inProgress = cases.filter(
    (c) => !["PENSION_ACTIVE", "REJECTED", "WITHDRAWN"].includes(c.status),
  ).length;
  const month = roll.data?.items[0];

  const loadDemo = async () => {
    setLoadingDemo(true);
    setDemoMsg(null);
    const r = await call<{ cases: number; pensioners: number }>("/demo/load", { method: "POST" });
    setLoadingDemo(false);
    if (r.ok) {
      setDemoMsg({ ok: true, text: t("demoLoaded") });
      void demo.reload();
      void queue.reload();
      void all.reload();
      void roll.reload();
    } else setDemoMsg({ ok: false, text: errorText(r.body) });
  };

  const headerMeta = (
    <span className="flex flex-wrap items-center gap-2">
      {has("case.action.stage") && !queue.loading ? (
        <StatusChip tone={mine.length > 0 ? "in-progress" : "approved"}>
          {tw("needAction", { count: mine.length })}
        </StatusChip>
      ) : null}
      {has("roll.view") && month ? (
        <StatusChip tone="in-progress">{tr(`status_.${month.status}`)}</StatusChip>
      ) : null}
    </span>
  );

  const headerActions = (
    <span className="flex flex-wrap gap-2">
      {(canCreate || canImport) && has("case.action.stage") ? (
        <ClerkIntakeActions canCreate={canCreate} canImport={canImport} />
      ) : has("case.action.stage") ? (
        <Button asChild>
          <Link href="/cases">
            {t("openQueue")}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      ) : null}
    </span>
  );

  const showStats =
    has("case.action.stage") ||
    has("case.view.scope") ||
    has("case.view.all") ||
    has("roll.view");

  return (
    <div className="flex flex-col gap-4 p-3 sm:gap-5 sm:p-4 lg:gap-6 lg:p-5">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} meta={headerMeta} actions={headerActions} />

      {(canCreate || canImport) && (
        <BrandPanel icon={FilePlus2} title={t("clerkIntakeTitle")}>
          <p className="mb-4 max-w-3xl text-sm text-ink-muted sm:text-base">{t("clerkIntakeIntro")}</p>
          <ClerkIntakeActions canCreate={canCreate} canImport={canImport} />
        </BrandPanel>
      )}

      {showStats ? (
        <BrandPanel icon={LayoutDashboard} title={t("atGlance")}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
            {has("case.action.stage") ? (
              <StatCard
                className="border-line/80 bg-surface/95 shadow-sm"
                label={t("waitingWithMe")}
                value={<span className="tabular">{queue.loading ? "…" : mine.length}</span>}
              />
            ) : null}
            {has("case.action.stage") ? (
              <StatCard
                className="border-line/80 bg-surface/95 shadow-sm"
                label={t("overSla")}
                value={<span className="tabular">{queue.loading ? "…" : overdue}</span>}
                tone={overdue ? "bad" : "default"}
              />
            ) : null}
            {has("case.view.scope") || has("case.view.all") ? (
              <StatCard
                className="border-line/80 bg-surface/95 shadow-sm"
                label={t("casesInProgress")}
                value={<span className="tabular">{all.loading ? "…" : inProgress}</span>}
              />
            ) : null}
            {has("roll.view") ? (
              <StatCard
                className="border-line/80 bg-surface/95 shadow-sm"
                label={t("activePensioners")}
                value={<span className="tabular">{roll.loading ? "…" : (roll.data?.activePensioners ?? "…")}</span>}
              />
            ) : null}
            {has("roll.view") && month ? (
              <StatCard
                className="border-line/80 bg-surface/95 shadow-sm"
                label={t("monthNet", { month: month.month })}
                value={<Money amount={month.net} paise={false} />}
                hint={tr(`status_.${month.status}`)}
              />
            ) : null}
          </div>
        </BrandPanel>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,1fr)] lg:gap-6">
        {has("case.action.stage") ? (
          <BrandPanel
            icon={Inbox}
            title={t("waitingTitle")}
            actions={
              mine.length > 0 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/cases">
                    {t("viewAllQueue")}
                    <ChevronRight aria-hidden className="size-4" />
                  </Link>
                </Button>
              ) : null
            }
          >
            {mine.length === 0 ? (
              <div className="flex flex-col gap-3 rounded-lg border border-dashed border-line bg-surface/60 px-4 py-8 text-center">
                <p className="text-sm text-ink-muted">{queue.loading ? tw("loading") : tw("queueEmpty")}</p>
                {!queue.loading && (canCreate || canImport) ? (
                  <ClerkIntakeActions canCreate={canCreate} canImport={canImport} className="justify-center" />
                ) : !queue.loading ? (
                  <Button asChild variant="outline">
                    <Link href="/cases">{t("openQueue")}</Link>
                  </Button>
                ) : null}
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {mine.slice(0, 8).map((c) => (
                  <li key={c.id}>
                    <QueueRow caseItem={c} />
                  </li>
                ))}
              </ul>
            )}
          </BrandPanel>
        ) : null}

        <div className="flex flex-col gap-4 lg:gap-6">
          {has("roll.view") && month ? (
            <BrandPanel
              icon={ScrollText}
              title={t("rollTitle", { month: month.month })}
              actions={
                <Button asChild variant="outline" size="sm">
                  <Link href={`/roll/${month.id}`}>{t("openRoll")}</Link>
                </Button>
              }
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <StatusChip tone="in-progress">{month.stageName ?? tr(`status_.${month.status}`)}</StatusChip>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Metric label={tr("pensioners")} value={<span className="tabular">{month.pensionerCount}</span>} />
                <Metric
                  label={tr("gross")}
                  value={
                    <span className="text-lg font-semibold">
                      <Money amount={month.gross} />
                    </span>
                  }
                />
                <Metric
                  label={tr("net")}
                  value={
                    <span className="text-lg font-semibold">
                      <Money amount={month.net} />
                    </span>
                  }
                />
              </div>
            </BrandPanel>
          ) : null}

          {has("config.import") && demo.data && demo.data.demoCases === 0 ? (
            <BrandPanel icon={Database} title={t("demoTitle")}>
              <p className="mb-4 text-sm text-ink-muted">{t("demoIntro")}</p>
              <Button loading={loadingDemo} onClick={() => void loadDemo()}>
                {t("demoLoad")}
              </Button>
            </BrandPanel>
          ) : null}

          {has("config.import") && demo.data && demo.data.demoCases > 0 ? (
            <p className="rounded-lg border border-line bg-surface/80 px-4 py-3 text-sm text-ink-muted shadow-sm">
              {t("demoPresent", { cases: demo.data.demoCases, pensioners: demo.data.demoPensioners })}
            </p>
          ) : null}

          {has("config.view") ? (
            <BrandPanel icon={LayoutDashboard} title={t("setupTitle")} bodyClassName="!p-3 sm:!p-4">
              <div className="flex flex-wrap gap-2">
                <SetupLink href="/admin/workflows">{t("setupWorkflows")}</SetupLink>
                <SetupLink href="/admin/organisation">{t("setupOrganisation")}</SetupLink>
                {has("users.view") ? <SetupLink href="/admin/users">{t("setupUsers")}</SetupLink> : null}
                <SetupLink href="/admin">{t("setupAll")}</SetupLink>
              </div>
            </BrandPanel>
          ) : null}
        </div>
      </div>

      {demoMsg ? (
        <p
          role={demoMsg.ok ? "status" : "alert"}
          className={
            demoMsg.ok
              ? "rounded-lg border border-status-ok/30 bg-status-ok/10 px-4 py-2 text-sm text-status-ok"
              : "rounded-lg border border-status-bad/30 bg-status-bad/10 px-4 py-2 text-sm text-status-bad"
          }
        >
          {demoMsg.text}
        </p>
      ) : null}
    </div>
  );
}

function QueueRow({ caseItem: c }: { caseItem: CaseItem }) {
  const tw = useTranslations("wf");
  return (
    <Link
      href={`/cases/${c.id}`}
      className="group flex flex-col gap-2 rounded-lg border border-line/70 bg-surface/90 px-3 py-3 shadow-sm transition hover:border-brand/30 hover:bg-surface hover:shadow-md sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1"
    >
      <span className="tabular text-sm font-medium text-brand">{c.caseNo}</span>
      <span className="font-semibold text-ink group-hover:text-brand">{c.employeeName}</span>
      <StatusChip tone={CASE_TONE[c.status] ?? "draft"}>{tw(`caseStatus.${c.status}`)}</StatusChip>
      {c.stageName ? <span className="text-sm text-ink-muted">{c.stageName}</span> : null}
      {c.slaDueAt ? (
        <span className="sm:ml-auto">
          <StatusChip tone={slaTone(c.sla)}>
            {tw("due")} <DateText value={c.slaDueAt} />
          </StatusChip>
        </span>
      ) : null}
      <ChevronRight
        aria-hidden
        className="ml-auto hidden size-4 text-ink-muted opacity-0 transition group-hover:opacity-100 sm:block"
      />
    </Link>
  );
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-line/70 bg-surface/90 px-3 py-3 shadow-sm">
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-1 tabular text-xl font-semibold">{value}</p>
    </div>
  );
}

function SetupLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href}>{children}</Link>
    </Button>
  );
}