"use client";

import { Menu } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { useState, type ComponentType, type ElementType, type ReactNode } from "react";
import { cn } from "../cn.js";

export interface NavItem {
  href: string;
  label: string;
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  /** Count badge, e.g. items waiting in My queue. */
  count?: number;
  active?: boolean;
}

export interface NavSection {
  /** Optional heading such as "Admin". */
  label?: string;
  items: NavItem[];
}

export interface AppShellProps {
  tenant: {
    /** Display name, e.g. "TMC – Pension Point". */
    productName: string;
    /** Optional short subtitle under the brand name in the sidebar. */
    subtitle?: string;
    logoSrc?: string;
    logoAlt: string;
  };
  /** UAT / DRAFT badge text; omitted when live. */
  environmentLabel?: string;
  user?: {
    name: string;
    designation?: string;
    /** Permission role(s), shown in the header. */
    role?: string;
  };
  /** Optional label above the role line in the header, e.g. "Role". */
  roleHeading?: string;
  /** Optional center/left header content (e.g. search bar). */
  headerLeading?: ReactNode;
  /** Right side of the header: language toggle, posting switcher, sign out. */
  headerActions?: ReactNode;
  /** Optional footer anchored at the bottom of the sidebar. */
  sidebarFooter?: ReactNode;
  nav: NavSection[];
  navLabel: string;
  openMenuLabel: string;
  skipToContentLabel: string;
  /** Next.js Link or similar; defaults to <a>. */
  linkComponent?: ElementType;
  children: ReactNode;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

/**
 * Staff layout: branded dark-surface left navigation sidebar paired with a clean light
 * utility header. Below 1024px the sidebar moves into a slide-in drawer.
 */
export function AppShell({
  tenant,
  environmentLabel,
  user,
  roleHeading,
  headerLeading,
  headerActions,
  sidebarFooter,
  nav,
  navLabel,
  openMenuLabel,
  skipToContentLabel,
  linkComponent: Link = "a",
  children,
}: AppShellProps) {
  const [open, setOpen] = useState(false);

  const brandBlock = (
    <div className="flex items-center gap-3 px-2 py-2">
      {tenant.logoSrc ? (
        <img
          src={tenant.logoSrc}
          alt={tenant.logoAlt}
          width={40}
          height={40}
          className="size-10 shrink-0 rounded-full bg-white object-contain p-0.5 shadow-xs"
        />
      ) : null}
      <div className="min-w-0">
        <p className="truncate text-[15px] font-bold leading-tight text-on-brand">
          {tenant.productName}
        </p>
        {tenant.subtitle ? (
          <p className="truncate text-xs text-on-brand/70">{tenant.subtitle}</p>
        ) : null}
      </div>
    </div>
  );

  const navList = (onNavigate?: () => void) => (
    <div className="flex flex-col gap-4">
      {nav.map((section, si) => (
        <div key={section.label ?? si} className="flex flex-col gap-0.5">
          {section.label ? (
            <p className="px-3 pt-1 pb-1 text-xs font-medium text-on-brand/55">{section.label}</p>
          ) : null}
          {section.items.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  "group relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-[14px] text-on-brand/85 transition-colors duration-150",
                  "hover:bg-white/10 hover:text-on-brand",
                  item.active && "bg-white/15 font-semibold text-on-brand",
                )}
              >
                {item.active ? (
                  <span
                    aria-hidden
                    className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-accent"
                  />
                ) : null}
                {Icon ? (
                  <Icon
                    aria-hidden
                    className={cn(
                      "size-[17px] shrink-0 transition-opacity",
                      item.active ? "opacity-100" : "opacity-75 group-hover:opacity-100",
                    )}
                  />
                ) : null}
                <span className="flex-1 py-1.5 leading-snug">{item.label}</span>
                {item.count ? (
                  <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-on-accent">
                    {item.count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-surface px-4 py-2 text-ink shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {skipToContentLabel}
      </a>

      <aside
        data-pp-chrome
        className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-brand/20 bg-brand text-on-brand lg:flex"
      >
        <div className="px-3 pt-3 pb-1">{brandBlock}</div>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <nav aria-label={navLabel}>{navList()}</nav>
        </div>
        {sidebarFooter ? (
          <div className="border-t border-white/12 px-4 py-3 text-xs text-on-brand/80">
            {sidebarFooter}
          </div>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-pp-chrome
          className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line/70 bg-surface px-4 text-ink sm:px-6"
        >
          <D.Root open={open} onOpenChange={setOpen}>
            <D.Trigger
              className="grid size-11 shrink-0 place-items-center rounded-md border border-line hover:bg-sunken lg:hidden"
              aria-label={openMenuLabel}
            >
              <Menu aria-hidden className="size-5" />
            </D.Trigger>
            <D.Portal>
              <D.Overlay className="fixed inset-0 z-40 bg-ink/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
              <D.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 left-0 z-50 flex w-[min(85vw,20rem)] flex-col bg-brand text-on-brand shadow-xl duration-200 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:animate-in data-[state=open]:slide-in-from-left"
              >
                <div className="border-b border-white/15 px-3 py-3">
                  <D.Title className="sr-only">{tenant.productName}</D.Title>
                  {brandBlock}
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  <nav aria-label={navLabel}>{navList(() => setOpen(false))}</nav>
                </div>
                {sidebarFooter ? (
                  <div className="border-t border-white/15 p-3 text-xs text-on-brand/80">
                    {sidebarFooter}
                  </div>
                ) : null}
              </D.Content>
            </D.Portal>
          </D.Root>

          {headerLeading ? (
            <div className="hidden min-w-0 flex-1 max-w-md md:block">{headerLeading}</div>
          ) : null}

          <span className="flex-1" />

          <div className="flex min-w-0 items-center gap-2 lg:sr-only">
            <span className="truncate text-sm font-semibold text-brand sm:text-base">
              {tenant.productName}
            </span>
            {environmentLabel ? (
              <span
                role="status"
                className="rounded-full bg-accent/90 px-2.5 py-0.5 text-[11px] font-bold tracking-wide whitespace-nowrap text-on-accent"
              >
                {environmentLabel}
              </span>
            ) : null}
          </div>

          {headerActions ? <div className="flex items-center gap-2">{headerActions}</div> : null}

          {user ? (
            <div className="hidden items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-1.5 shadow-2xs sm:flex">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-600 text-xs font-bold text-white"
              >
                {initialsOf(user.name)}
              </span>
              <span className="max-w-[12.5rem] text-left leading-tight">
                <span className="block truncate text-xs font-bold text-ink sm:text-[13px]">
                  {user.name}
                </span>
                {user.role || user.designation ? (
                  <span className="block truncate text-[11px] text-ink-muted">
                    {roleHeading ? `${roleHeading}: ` : ""}
                    {[user.role, user.designation].filter(Boolean).join(" · ")}
                  </span>
                ) : null}
              </span>
            </div>
          ) : null}
        </header>

        <main id="main" tabIndex={-1} className="min-w-0 flex-1 bg-canvas outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}

export interface PageHeaderProps {
  title: ReactNode;
  /** Breadcrumb or context line above the title. */
  eyebrow?: ReactNode;
  /** Chips beside the title (status, source). */
  meta?: ReactNode;
  actions?: ReactNode;
  /** Optional override for the h1 typography (e.g. editorial serif on Dashboard). */
  titleClassName?: string;
  className?: string;
}

export function PageHeader({
  title,
  eyebrow,
  meta,
  actions,
  titleClassName,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end gap-x-4 gap-y-2", className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {eyebrow ? <div className="text-sm text-ink-muted">{eyebrow}</div> : null}
        <div className="flex flex-wrap items-center gap-3">
          <h1
            className={cn(
              "text-2xl font-semibold tracking-tight sm:text-[1.75rem]",
              titleClassName,
            )}
          >
            {title}
          </h1>
          {meta}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
