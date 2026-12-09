"use client";

import type { EmployeeView, PensionersListView } from "@pp/shared";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DateText,
  Money,
  PageHeader,
  StatCard,
  StatusChip,
} from "@pp/ui";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  CornerUpLeft,
  Database,
  FileCheck2,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  Plus,
  ReceiptIndianRupee,
  ScrollText,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { BrandPanel } from "../../components/brand-panel";
import { ClerkIntakeActions } from "../../components/clerk-intake-cta";
import { call, useApiErrorText, useResource } from "../../lib/use-api";
import { CASE_TONE, type CaseItem } from "./cases/case-list";
import { initiateHrefForEmployee } from "./pipeline/retirement-pipeline";
import type { RollMonthItem } from "./roll/roll-list";

function cleanDisplayName(name: string): string {
  return name.replace(/\s*\(synthetic\)\s*$/i, "").trim();
}

function firstNameOf(name: string): string {
  const first = cleanDisplayName(name).split(/\s+/)[0];
  return first || name;
}

function initialsOf(name: string): string {
  const parts = cleanDisplayName(name).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function monthWordOf(ym: string, locale: string): string {
  const d = new Date(`${ym}-01T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return ym;
  return new Intl.DateTimeFormat(locale === "mr" ? "mr-IN" : "en-IN", {
    month: "long",
    timeZone: "UTC",
  }).format(d);
}

function daysUntilIso(isoDate: string): number {
  const target = Date.parse(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  if (Number.isNaN(target)) return 0;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - todayUtc) / 86_400_000);
}

type GreetingKey = "greeting" | "greetingMorning" | "greetingAfternoon" | "greetingEvening";

/** Home: greeting, 5-card KPI strip, rich work queue, monthly roll/LC card, and rule-based alerts. */
export function Dashboard({
  permissions,
  userName = "",
}: {
  permissions: string[];
  userName?: string;
}) {
  const t = useTranslations("home");
  const tw = useTranslations("wf");
  const tr = useTranslations("roll");
  const locale = useLocale();
  const errorText = useApiErrorText();
  const has = (p: string) => permissions.includes(p);
  const canCreate = has("case.create");
  const canImport = has("import.run");
  const canViewPensioners = has("pensioner.view");

  const [greetingKey, setGreetingKey] = useState<GreetingKey>("greeting");
  const [dateLine, setDateLine] = useState<string | null>(null);
  useEffect(() => {
    const now = new Date();
    const h = now.getHours();
    if (h < 12) setGreetingKey("greetingMorning");
    else if (h < 17) setGreetingKey("greetingAfternoon");
    else setGreetingKey("greetingEvening");
    setDateLine(
      new Intl.DateTimeFormat(locale === "mr" ? "mr-IN" : "en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(now),
    );
  }, [locale]);

  const queue = useResource<{ items: CaseItem[] }>(
    has("case.action.stage") ? "/cases?view=queue" : null,
  );
  const all = useResource<{ items: CaseItem[] }>(
    has("case.view.scope") || has("case.view.all") ? "/cases?view=all" : null,
  );
  const roll = useResource<{ items: RollMonthItem[]; activePensioners: number }>(
    has("roll.view") ? "/roll-months" : null,
  );
  const pensioners = useResource<PensionersListView>(canViewPensioners ? "/pensioners" : null);
  const pipeline = useResource<{ items: EmployeeView[] }>(
    canCreate || has("case.view.scope") || has("case.view.all") ? "/employees?view=pipeline" : null,
  );
  const demo = useResource<{ demoCases: number; demoPensioners: number }>(
    has("config.import") ? "/demo" : null,
  );
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [demoMsg, setDemoMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const mine = queue.data?.items ?? [];
  const cases = all.data?.items ?? [];
  const draftCount = mine.filter((c) => c.status === "DRAFT" && !c.calc).length;
  const reviewCount = Math.max(0, mine.length - draftCount);
  const returnedCount = mine.filter((c) => c.status === "RETURNED").length;
  const overdue = mine.filter((c) => c.sla === "OVERDUE").length;
  const docsToVerifyCount = mine.reduce((sum, c) => sum + (c.docCheckCount ?? 4), 0);
  const month = roll.data?.items[0];
  const billMonthWord = month ? monthWordOf(month.month, locale) : "";
  const billFlagCount = month?.flaggedCount ?? 0;
  const lcCounts = pensioners.data?.counts;
  const todayIso = new Date().toISOString().slice(0, 10);

  const loadDemo = async () => {
    setLoadingDemo(true);
    setDemoMsg(null);
    const r = await call<{ cases: number; pensioners: number }>("/demo/refresh", {
      method: "POST",
    });
    setLoadingDemo(false);
    if (r.ok) {
      await call("/demo/seed-operations", { method: "POST" });
      setDemoMsg({ ok: true, text: t("demoLoaded") });
      void demo.reload();
      void queue.reload();
      void all.reload();
      void roll.reload();
      void pensioners.reload();
      void pipeline.reload();
    } else setDemoMsg({ ok: false, text: errorText(r.body) });
  };

  const titleText = userName.trim()
    ? t(greetingKey, { name: firstNameOf(userName) })
    : t("greetingGeneric");

  const headerSubtitle = (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>{dateLine ?? <DateText value={todayIso} />}</span>
      {has("case.action.stage") && !queue.loading ? (
        <>
          <span aria-hidden>·</span>
          <span>{t("summaryLine", { queueCount: mine.length, returnedCount })}</span>
        </>
      ) : null}
    </span>
  );

  const headerActions = (
    <span className="flex flex-wrap items-center gap-2">
      {canViewPensioners ? (
        <Button asChild variant="outline">
          <Link href="/life-certificates">
            <ShieldCheck aria-hidden className="size-4" />
            {t("verifyLc")}
          </Link>
        </Button>
      ) : null}
      {canCreate ? (
        <Button asChild>
          <Link href="/cases/new">
            <Plus aria-hidden className="size-4" />
            {t("newPensionCase")}
          </Link>
        </Button>
      ) : canImport ? (
        <ClerkIntakeActions canCreate={false} canImport />
      ) : has("case.action.stage") ? (
        <Button asChild>
          <Link href="/cases">
            {t("openQueue")}
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        </Button>
      ) : null}
    </span>
  );

  const showStats =
    has("case.action.stage") ||
    has("case.view.scope") ||
    has("case.view.all") ||
    has("roll.view") ||
    canViewPensioners;

  const alerts: {
    key: string;
    tone: "bad" | "warn" | "info";
    title: string;
    body: string;
    href: string;
  }[] = [];

  const fileCheckCandidate = mine.find((c) => c.status === "DRAFT" && Boolean(c.calc)) ?? mine[0];
  if (fileCheckCandidate) {
    alerts.push({
      key: `check-${fileCheckCandidate.id}`,
      tone: "bad",
      title: t("suggestionMissingDocsTitle", {
        name: cleanDisplayName(fileCheckCandidate.employeeName),
      }),
      body: t("suggestionMissingDocsBody"),
      href: `/cases/${fileCheckCandidate.id}`,
    });
  }

  const mineIds = new Set(mine.map((c) => c.id));
  const approachingOther = cases
    .filter(
      (c) => !mineIds.has(c.id) && !["PENSION_ACTIVE", "REJECTED", "WITHDRAWN"].includes(c.status),
    )
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0];
  if (approachingOther) {
    const retiredFmt = new Intl.DateTimeFormat(locale === "mr" ? "mr-IN" : "en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${approachingOther.eventDate}T00:00:00Z`));
    alerts.push({
      key: `retire-${approachingOther.id}`,
      tone: "warn",
      title: t("suggestionRetireTitle", {
        name: cleanDisplayName(approachingOther.employeeName),
        date: retiredFmt,
      }),
      body: t("suggestionRetireBody", {
        stage: approachingOther.stageName ?? tw(`caseStatus.${approachingOther.status}`),
      }),
      href: `/cases/${approachingOther.id}`,
    });
  }

  if (alerts.length < 2 && returnedCount > 0) {
    alerts.push({
      key: "returned",
      tone: "bad",
      title: t("alertReturnedTitle", { count: returnedCount }),
      body: t("alertReturnedBody"),
      href: "/cases",
    });
  }
  if (overdue > 0) {
    alerts.push({
      key: "overdue",
      tone: "bad",
      title: t("alertOverdueTitle", { count: overdue }),
      body: t("alertOverdueBody"),
      href: "/cases",
    });
  }
  if (alerts.length < 2 && lcCounts && lcCounts.lcPending > 0) {
    alerts.push({
      key: "lcPending",
      tone: "warn",
      title: t("alertLcTitle", { count: lcCounts.lcPending }),
      body: t("alertLcBody"),
      href: "/life-certificates",
    });
  }
  if (alerts.length < 2 && month && month.status !== "CLOSED") {
    alerts.push({
      key: "roll",
      tone: "info",
      title: t("alertRollOpenTitle", {
        month: month.month,
        status: tr(`status_.${month.status}`),
      }),
      body: t("alertRollOpenBody"),
      href: `/roll/${month.id}`,
    });
  }

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        eyebrow={headerSubtitle}
        title={titleText}
        titleClassName="font-serif text-[1.75rem] font-bold sm:text-[2rem]"
        actions={headerActions}
      />

      {showStats ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {has("case.action.stage") ? (
            <Link href="/cases" className="block rounded-xl focus-visible:outline-none">
              <StatCard
                className="h-full transition hover:border-brand/40 hover:shadow-md"
                label={t("waitingWithMe")}
                value={<span className="tabular">{queue.loading ? "…" : mine.length}</span>}
                icon={<FolderKanban className="size-4" />}
                iconTone="amber"
                hint={
                  queue.loading
                    ? undefined
                    : t("draftReviewHint", { drafts: draftCount, reviewing: reviewCount })
                }
              />
            </Link>
          ) : null}

          {has("case.action.stage") ? (
            <Link href="/cases" className="block rounded-xl focus-visible:outline-none">
              <StatCard
                className="h-full transition hover:border-brand/40 hover:shadow-md"
                label={returnedCount > 0 ? t("returnedWithMe") : t("overSla")}
                value={
                  <span className="tabular">
                    {queue.loading ? "…" : returnedCount > 0 ? returnedCount : overdue}
                  </span>
                }
                icon={
                  returnedCount > 0 ? (
                    <CornerUpLeft className="size-4" />
                  ) : (
                    <Clock className="size-4" />
                  )
                }
                iconTone="amber"
                hint={
                  queue.loading
                    ? undefined
                    : returnedCount > 0
                      ? t("returnedHint")
                      : t("overdueHint", { count: overdue })
                }
                hintTone={returnedCount > 0 || overdue > 0 ? "bad" : "default"}
              />
            </Link>
          ) : null}

          {has("case.action.stage") ? (
            <Link href="/cases" className="block rounded-xl focus-visible:outline-none">
              <StatCard
                className="h-full transition hover:border-brand/40 hover:shadow-md"
                label={t("docsToVerify")}
                value={<span className="tabular">{queue.loading ? "…" : docsToVerifyCount}</span>}
                icon={<FileCheck2 className="size-4" />}
                iconTone="amber"
                hint={t("docsToVerifyHint")}
              />
            </Link>
          ) : null}

          {canViewPensioners ? (
            <Link href="/life-certificates" className="block rounded-xl focus-visible:outline-none">
              <StatCard
                className="h-full transition hover:border-brand/40 hover:shadow-md"
                label={t("lcToVerify")}
                value={
                  <span className="tabular">
                    {pensioners.loading ? "…" : (lcCounts?.lcPending ?? "…")}
                  </span>
                }
                icon={<ShieldCheck className="size-4" />}
                iconTone="amber"
                hint={t("lcJeevanHint")}
              />
            </Link>
          ) : has("roll.view") ? (
            <Link href="/pensioners" className="block rounded-xl focus-visible:outline-none">
              <StatCard
                className="h-full transition hover:border-brand/40 hover:shadow-md"
                label={t("activePensioners")}
                value={
                  <span className="tabular">
                    {roll.loading ? "…" : (roll.data?.activePensioners ?? "…")}
                  </span>
                }
                icon={<Users className="size-4" />}
                iconTone="amber"
                hint={t("pensionersHint")}
              />
            </Link>
          ) : null}

          {has("roll.view") ? (
            <Link
              href={month ? `/roll/${month.id}` : "/roll"}
              className="block rounded-xl focus-visible:outline-none"
            >
              <StatCard
                className="h-full transition hover:border-brand/40 hover:shadow-md"
                label={
                  month ? t("billMonthLabel", { month: billMonthWord }) : t("rollCardEmptyLabel")
                }
                value={
                  month ? (
                    <span className="text-xl font-bold">
                      {month.status === "PREPARE"
                        ? t("billPrepValue")
                        : (month.stageName ?? tr(`status_.${month.status}`))}
                    </span>
                  ) : (
                    <span className="text-xl font-bold text-ink-muted">
                      {roll.loading ? "…" : t("rollCardNotOpened")}
                    </span>
                  )
                }
                icon={<ReceiptIndianRupee className="size-4" />}
                iconTone="amber"
                hint={
                  month ? (
                    billFlagCount > 0 ? (
                      t("billFlagsHint", { count: billFlagCount })
                    ) : (
                      <Money amount={month.net} paise={false} />
                    )
                  ) : (
                    t("rollCardOpenHint")
                  )
                }
                hintTone={month?.status === "CLOSED" ? "ok" : billFlagCount > 0 ? "bad" : "default"}
              />
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,1fr)]">
        {has("case.action.stage") ? (
          <Card className="overflow-hidden">
            <CardHeader borderless className="justify-between bg-surface pb-3">
              <div className="flex items-center gap-2.5">
                <CardTitle>{t("waitingTitle")}</CardTitle>
                {!queue.loading ? (
                  <span className="tabular rounded-full bg-[#F2EFE7] px-2.5 py-0.5 text-xs font-semibold text-ink-muted">
                    {mine.length}
                  </span>
                ) : null}
              </div>
              {mine.length > 0 ? (
                <Button asChild variant="outline" size="sm" className="rounded-lg">
                  <Link href="/cases">
                    {t("viewAllQueue")}
                    <ChevronRight aria-hidden className="size-4" />
                  </Link>
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="p-0">
              {mine.length === 0 ? (
                <div className="m-4 flex flex-col gap-3 rounded-lg border border-dashed border-line bg-sunken/40 px-4 py-10 text-center">
                  <p className="text-sm text-ink-muted">
                    {queue.loading ? tw("loading") : tw("queueEmpty")}
                  </p>
                  {!queue.loading && (canCreate || canImport) ? (
                    <ClerkIntakeActions
                      canCreate={canCreate}
                      canImport={canImport}
                      className="justify-center"
                    />
                  ) : !queue.loading ? (
                    <Button asChild variant="outline" className="mx-auto">
                      <Link href="/cases">{t("openQueue")}</Link>
                    </Button>
                  ) : null}
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {mine.slice(0, 8).map((c) => (
                    <li key={c.id}>
                      <QueueRow caseItem={c} locale={locale} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}

        <div className="flex flex-col gap-5">
          {(pipeline.data?.items.length ?? 0) > 0 ? (
            <Card className="overflow-hidden">
              <CardHeader borderless className="justify-between bg-surface pb-2">
                <CardTitle className="text-base">{t("retiringSoonTitle")}</CardTitle>
                <Link
                  href="/pipeline"
                  className="rounded-full border border-[#F0DFA8] bg-[#FDF6E2] px-2.5 py-0.5 text-xs font-semibold text-[#855800] hover:bg-[#FAF0D0]"
                >
                  {t("retiringSoonBadge")}
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-line/70 p-0">
                {pipeline.data!.items.slice(0, 3).map((emp) => (
                  <div key={emp.id} className="flex items-center gap-3 px-5 py-3">
                    <span
                      aria-hidden
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand"
                    >
                      {initialsOf(emp.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">
                        {cleanDisplayName(emp.name)}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {emp.designationName} · {emp.departmentName} ·{" "}
                        <DateText value={emp.expectedRetirementDate} />
                      </p>
                    </div>
                    {canCreate ? (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-lg px-3 text-xs font-medium"
                      >
                        <Link href={initiateHrefForEmployee(emp)}>{t("initiateBtn")}</Link>
                      </Button>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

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
                <StatusChip tone="in-progress">
                  {month.stageName ?? tr(`status_.${month.status}`)}
                </StatusChip>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Metric
                  label={tr("pensioners")}
                  value={<span className="tabular">{month.pensionerCount}</span>}
                />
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
          ) : canViewPensioners && lcCounts ? (
            <BrandPanel
              icon={ShieldCheck}
              title={t("lcSummaryTitle")}
              actions={
                <Button asChild variant="outline" size="sm">
                  <Link href="/pensioners">{t("lcSummaryAction")}</Link>
                </Button>
              }
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <Metric
                  label={t("lcSummaryPending")}
                  value={<span className="tabular text-status-warn">{lcCounts.lcPending}</span>}
                />
                <Metric
                  label={t("lcSummaryReceived")}
                  value={<span className="tabular text-status-ok">{lcCounts.lcReceived}</span>}
                />
                <Metric
                  label={t("lcSummaryDetached")}
                  value={<span className="tabular text-status-bad">{lcCounts.detached}</span>}
                />
              </div>
            </BrandPanel>
          ) : null}

          <Card className="overflow-hidden border-[#E2DCF5] bg-[#F7F5FD]">
            <CardHeader borderless className="justify-between bg-transparent pb-2">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base">{t("alertsTitle")}</CardTitle>
              </div>
              <span className="rounded-full border border-[#DDD6F3] bg-surface px-2.5 py-0.5 text-xs font-medium text-[#5B48B8]">
                {t("alertsSubtitle")}
              </span>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5 px-5 pt-2 pb-4">
              {alerts.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-[#EAE6F4] bg-surface px-3.5 py-3 text-sm text-ink-muted">
                  <CheckCircle2 aria-hidden className="size-4 shrink-0 text-status-ok" />
                  <span>{t("alertAllClear")}</span>
                </div>
              ) : (
                alerts.map((a) => (
                  <Link
                    key={a.key}
                    href={a.href}
                    className="flex items-start gap-3 rounded-xl border border-[#EAE6F4] bg-surface p-3.5 transition hover:border-[#C9BCEE] hover:shadow-xs"
                  >
                    <span
                      aria-hidden
                      className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg ${
                        a.tone === "bad"
                          ? "bg-status-bad/10 text-status-bad"
                          : a.tone === "warn"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-sky-50 text-status-info"
                      }`}
                    >
                      {a.tone === "bad" ? (
                        <AlertTriangle className="size-4" />
                      ) : a.tone === "warn" ? (
                        <Clock className="size-4" />
                      ) : (
                        <ScrollText className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{a.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{a.body}</p>
                    </div>
                  </Link>
                ))
              )}
              <p className="rounded-xl bg-[#EFEBF9] px-3.5 py-2.5 text-xs leading-relaxed text-[#554B7A]">
                {t("alertsDisclaimer")}
              </p>
            </CardContent>
          </Card>

          {has("config.import") && demo.data && demo.data.demoCases === 0 ? (
            <BrandPanel icon={Database} title={t("demoTitle")}>
              <p className="mb-4 text-sm text-ink-muted">{t("demoIntro")}</p>
              <Button loading={loadingDemo} onClick={() => void loadDemo()}>
                {t("demoLoad")}
              </Button>
            </BrandPanel>
          ) : null}

          {has("config.import") && demo.data && demo.data.demoCases > 0 ? (
            <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-muted shadow-xs">
              {t("demoPresent", {
                cases: demo.data.demoCases,
                pensioners: demo.data.demoPensioners,
              })}
            </p>
          ) : null}

          {has("config.view") ? (
            <BrandPanel icon={LayoutDashboard} title={t("setupTitle")} bodyClassName="!p-3 sm:!p-4">
              <div className="flex flex-wrap gap-2">
                <SetupLink href="/admin/workflows">{t("setupWorkflows")}</SetupLink>
                <SetupLink href="/admin/organisation">{t("setupOrganisation")}</SetupLink>
                {has("users.view") ? (
                  <SetupLink href="/admin/users">{t("setupUsers")}</SetupLink>
                ) : null}
                <SetupLink href="/admin">{t("setupAll")}</SetupLink>
              </div>
            </BrandPanel>
          ) : null}

          {(canCreate || canImport) && !has("case.action.stage") ? (
            <BrandPanel icon={FilePlus2} title={t("clerkIntakeTitle")}>
              <p className="mb-4 text-sm text-ink-muted">{t("clerkIntakeIntro")}</p>
              <ClerkIntakeActions canCreate={canCreate} canImport={canImport} />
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

function QueueRow({ caseItem: c, locale }: { caseItem: CaseItem; locale: string }) {
  const tw = useTranslations("wf");
  const t = useTranslations("home");
  const isPureDraft = c.status === "DRAFT" && !c.calc;
  const days = c.slaDueAt && !isPureDraft ? daysUntilIso(c.slaDueAt) : null;
  const barPct =
    days === null
      ? 0
      : days <= 0
        ? 100
        : Math.max(15, Math.min(95, Math.round((1 - Math.min(days, 15) / 15) * 100)));
  const barTone =
    c.sla === "OVERDUE"
      ? "bg-status-bad"
      : c.sla === "DUE_SOON"
        ? "bg-status-warn"
        : "bg-status-ok";

  const chipTone =
    c.status === "RETURNED"
      ? "returned"
      : c.status === "DRAFT" && !isPureDraft
        ? "in-progress"
        : (CASE_TONE[c.status] ?? "draft");
  const chipLabel =
    c.status === "RETURNED"
      ? t("chipReturnedByHod")
      : c.status === "DRAFT" && !isPureDraft
        ? t("chipWithClerk")
        : tw(`caseStatus.${c.status}`);

  return (
    <Link
      href={`/cases/${c.id}`}
      className={`group flex flex-col gap-2 px-5 py-3.5 transition sm:flex-row sm:items-center sm:gap-4 ${
        c.status === "RETURNED" ? "bg-[#FEF9EC] hover:bg-[#FDF3D7]" : "hover:bg-[#FAF8F4]/90"
      }`}
    >
      <span
        aria-hidden
        className="hidden size-10 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand sm:grid"
      >
        {initialsOf(c.employeeName)}
      </span>

      <div className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink group-hover:text-brand">
          {cleanDisplayName(c.employeeName)}
        </span>
        <p className="mt-0.5 truncate text-xs text-ink-muted">
          <span className="tabular font-medium text-ink/80">{c.caseNo}</span>
          {" · "}
          {c.departmentName}
          {" · "}
          {tw(`category.${c.category}`)}
        </p>
        {c.status === "RETURNED" ? (
          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-status-bad">
            <CornerUpLeft aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">
              {c.lastRemark
                ? c.lastRemark
                : c.pendingFromStageName
                  ? t("returnedFromHint", { stage: c.pendingFromStageName })
                  : t("returnedRowHint")}
            </span>
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-1.5">
        <StatusChip tone={chipTone}>{chipLabel}</StatusChip>
        {days !== null && c.slaDueAt ? (
          <div className="flex flex-col items-end gap-1">
            <span
              className={`tabular text-xs font-medium ${c.sla === "OVERDUE" ? "text-status-bad" : "text-ink-muted"}`}
            >
              {days < 0 ? (
                t("daysOverdue", { count: Math.abs(days) })
              ) : days <= 30 ? (
                t("daysLeft", { count: days })
              ) : (
                <DateText value={c.slaDueAt} />
              )}
            </span>
            <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-line">
              <span
                className={`block h-full rounded-full ${barTone}`}
                style={{ width: `${barPct}%` }}
              />
            </span>
          </div>
        ) : (
          <span className="text-xs text-ink-muted" lang={locale}>
            —
          </span>
        )}
      </div>
    </Link>
  );
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-line/70 bg-sunken/40 px-3 py-3">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-1 tabular text-lg font-semibold">{value}</p>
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
