"use client";

import type { PermissionCode } from "@pp/shared";
import { AppShell, type NavSection } from "@pp/ui";
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  CalendarRange,
  ClipboardList,
  FilePlus2,
  FilePen,
  FileStack,
  GitBranch,
  Hash,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  MessageSquareWarning,
  Network,
  Palette,
  ReceiptIndianRupee,
  RefreshCw,
  Route,
  ScrollText,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { ADMIN_SECTIONS, adminSectionActive } from "../lib/admin-sections";
import { call } from "../lib/use-api";
import { navAllowed } from "../lib/nav-access";
import { LanguageToggle } from "./language-toggle";
import { SessionActions } from "./session-actions";

type NavKey =
  | "dashboard"
  | "myQueue"
  | "newCase"
  | "grievanceDesk"
  | "pipeline"
  | "cases"
  | "pensioners"
  | "lifeCertificates"
  | "monthlyBill"
  | "whatsappLog"
  | "reports"
  | "auditTrail"
  | "uiKit";

interface NavEntry {
  key: NavKey;
  href: string;
  icon: NavSection["items"][number]["icon"];
  /** Shown when the user holds any of these (null: every signed-in user). The API still enforces. */
  anyOf: PermissionCode[] | null;
}

/** Order matching the unified UI standard across Main, Records and Configuration. */
const NAV: { sectionKey: "sectionMain" | "sectionRecords"; items: NavEntry[] }[] = [
  {
    sectionKey: "sectionMain",
    items: [
      { key: "dashboard", href: "/", icon: LayoutDashboard, anyOf: null },
      { key: "myQueue", href: "/cases", icon: Inbox, anyOf: ["case.action.stage"] },
      { key: "newCase", href: "/cases/new", icon: FilePlus2, anyOf: ["case.create"] },
      {
        key: "grievanceDesk",
        href: "/requests",
        icon: MessageSquareWarning,
        anyOf: ["request.view"],
      },
      {
        key: "pipeline",
        href: "/pipeline",
        icon: Route,
        anyOf: ["case.create", "case.view.scope", "case.view.all"],
      },
    ],
  },
  {
    sectionKey: "sectionRecords",
    items: [
      {
        key: "cases",
        href: "/cases/all",
        icon: FileStack,
        anyOf: ["case.view.scope", "case.view.all"],
      },
      { key: "pensioners", href: "/pensioners", icon: Users, anyOf: ["pensioner.view"] },
      {
        key: "lifeCertificates",
        href: "/life-certificates",
        icon: ShieldCheck,
        anyOf: ["pensioner.view"],
      },
      { key: "monthlyBill", href: "/roll", icon: ReceiptIndianRupee, anyOf: ["roll.view"] },
      {
        key: "whatsappLog",
        href: "/notifications",
        icon: MessageSquare,
        anyOf: ["case.view.scope", "case.view.all", "pensioner.view", "request.view"],
      },
      { key: "reports", href: "/reports", icon: BarChart3, anyOf: ["report.view"] },
    ],
  },
];

const ADMIN_NAV_ICONS: Record<(typeof ADMIN_SECTIONS)[number]["key"], LucideIcon> = {
  overview: LayoutDashboard,
  profile: Building2,
  organisation: Network,
  users: Users,
  numberSeries: Hash,
  workflows: GitBranch,
  cycle: CalendarRange,
  intake: ClipboardList,
  cases: Trash2,
  grRegister: ScrollText,
  grRecord: FilePen,
  grInForce: CalendarRange,
  payCommissions: Table2,
};

export interface StaffShellProps {
  productName: string;
  logoSrc: string | undefined;
  environmentLabel?: string;
  queueCount?: number;
  lcPendingCount?: number;
  notificationCount?: number;
  tenantCode: string;
  user: { name: string; designation: string; role: string };
  /** The session's effective permissions, from GET /auth/me. */
  permissions: string[];
  children: ReactNode;
}

export function StaffShell({
  productName,
  logoSrc,
  environmentLabel,
  queueCount,
  lcPendingCount,
  notificationCount,
  tenantCode,
  user,
  permissions,
  children,
}: StaffShellProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [demoBusy, setDemoBusy] = useState(false);
  const canSearchCases = navAllowed(["case.view.scope", "case.view.all"], permissions);
  const canSearchPensioners = navAllowed(["pensioner.view"], permissions);
  const canSeedDemo = Boolean(environmentLabel) && navAllowed(["config.import"], permissions);

  const configItems: NavSection["items"] = [
    ...(navAllowed(["audit.view"], permissions)
      ? [
          {
            href: "/audit",
            label: t("nav.auditTrail"),
            icon: Activity,
            active: pathname.startsWith("/audit"),
          },
        ]
      : []),
    ...ADMIN_SECTIONS.filter((s) => navAllowed([s.perm], permissions)).map((s) => ({
      href: s.href,
      label: t(`admin.nav.${s.key}`),
      icon: ADMIN_NAV_ICONS[s.key],
      active: adminSectionActive(pathname, s.href),
    })),
    ...(navAllowed(["config.profile.edit"], permissions)
      ? [
          {
            href: "/ui-kit",
            label: t("nav.uiKit"),
            icon: Palette,
            active: pathname.startsWith("/ui-kit"),
          },
        ]
      : []),
  ];

  const nav: NavSection[] = [
    ...NAV.map((s) => ({
      label: t(`nav.${s.sectionKey}`),
      items: s.items
        .filter((i) => navAllowed(i.anyOf, permissions))
        .map((i) => ({
          href: i.href,
          label: t(`nav.${i.key}`),
          icon: i.icon,
          active: pathname === i.href,
          ...(i.key === "myQueue" && queueCount ? { count: queueCount } : {}),
          ...(i.key === "lifeCertificates" && lcPendingCount ? { count: lcPendingCount } : {}),
        })),
    })).filter((s) => s.items.length > 0),
    ...(configItems.length > 0
      ? [{ label: t("nav.configuration"), items: configItems } satisfies NavSection]
      : []),
  ];

  const headerSearch =
    canSearchCases || canSearchPensioners ? (
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const q = search.trim();
          if (canSearchCases) {
            router.push(q ? `/cases/all?q=${encodeURIComponent(q)}` : "/cases/all");
          } else {
            router.push("/pensioners");
          }
        }}
        className="relative"
      >
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("nav.searchPlaceholder")}
          aria-label={t("nav.searchPlaceholder")}
          className="h-10 w-full rounded-xl border border-line bg-[#FAF8F4] pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
        />
      </form>
    ) : undefined;

  const showQueueAlerts = navAllowed(["case.action.stage"], permissions);
  const showWhatsappLog = navAllowed(
    ["case.view.scope", "case.view.all", "pensioner.view", "request.view"],
    permissions,
  );

  const loadDemoData = async () => {
    setDemoBusy(true);
    try {
      await call("/demo/refresh", { method: "POST" });
      await call("/demo/seed-operations", { method: "POST" });
      router.refresh();
    } finally {
      setDemoBusy(false);
    }
  };

  const sidebarFooter = (
    <div className="flex flex-col gap-2">
      {environmentLabel ? (
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#FDF3D7] px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-[#7A5200]">
            {environmentLabel}
          </span>
          <span className="truncate text-xs text-on-brand/75">{t("common.fictionalData")}</span>
        </div>
      ) : null}
      <p className="text-[11px] leading-relaxed text-on-brand/65">
        {tenantCode} · {t("home.eyebrow")}
      </p>
      {canSeedDemo ? (
        <button
          type="button"
          disabled={demoBusy}
          onClick={() => void loadDemoData()}
          className="mt-0.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-2.5 text-xs font-medium text-on-brand/90 transition hover:bg-white/12 disabled:opacity-60"
        >
          <RefreshCw aria-hidden className={`size-3.5 ${demoBusy ? "animate-spin" : ""}`} />
          {demoBusy ? t("login.working") : t("home.seedDemoBtn")}
        </button>
      ) : null}
    </div>
  );

  return (
    <AppShell
      tenant={{ productName, subtitle: t("home.eyebrow"), logoSrc, logoAlt: "" }}
      {...(environmentLabel ? { environmentLabel } : {})}
      user={user}
      headerLeading={headerSearch}
      headerActions={
        <>
          <LanguageToggle />
          {showWhatsappLog ? (
            <Link
              href="/notifications"
              aria-label={t("nav.whatsappLog")}
              className="relative grid size-10 place-items-center rounded-xl border border-line bg-surface text-emerald-700 shadow-2xs transition-colors hover:bg-sunken"
            >
              <MessageSquare aria-hidden className="size-4" />
              {notificationCount ? (
                <span className="tabular absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-emerald-600 px-1 text-[11px] font-bold text-white">
                  {notificationCount > 99 ? "99+" : notificationCount}
                </span>
              ) : null}
            </Link>
          ) : null}
          {showQueueAlerts ? (
            <Link
              href="/cases"
              aria-label={t("nav.myQueue")}
              className="relative grid size-10 place-items-center rounded-xl border border-line bg-surface text-ink shadow-2xs transition-colors hover:bg-sunken"
            >
              <Bell aria-hidden className="size-4" />
              {queueCount ? (
                <span className="tabular absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-status-bad px-1 text-[11px] font-bold text-white">
                  {queueCount > 99 ? "99+" : queueCount}
                </span>
              ) : null}
            </Link>
          ) : null}
          <SessionActions tenantCode={tenantCode} />
        </>
      }
      sidebarFooter={sidebarFooter}
      nav={nav}
      navLabel={t("common.mainNav")}
      openMenuLabel={t("common.openMenu")}
      skipToContentLabel={t("common.skipToContent")}
      linkComponent={Link}
    >
      {children}
    </AppShell>
  );
}
