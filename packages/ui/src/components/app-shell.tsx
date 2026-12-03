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
  /** Right side of the header: language toggle, posting switcher, sign out. */
  headerActions?: ReactNode;
  nav: NavSection[];
  navLabel: string;
  openMenuLabel: string;
  skipToContentLabel: string;
  /** Next.js Link or similar; defaults to <a>. */
  linkComponent?: ElementType;
  children: ReactNode;
}

/**
 * Staff layout (docs/11 §2): branded header, left navigation by role, main content.
 * Below 1024px the nav moves into a slide-in drawer.
 */
export function AppShell({
  tenant,
  environmentLabel,
  user,
  roleHeading,
  headerActions,
  nav,
  navLabel,
  openMenuLabel,
  skipToContentLabel,
  linkComponent: Link = "a",
  children,
}: AppShellProps) {
  const [open, setOpen] = useState(false);

  const navList = (onNavigate?: () => void) => (
    <div className="flex flex-col gap-4">
      {nav.map((section, si) => (
        <div key={section.label ?? si} className="flex flex-col gap-0.5">
          {section.label ? (
            <p className="px-3 pt-2 pb-1 text-sm font-semibold text-ink-muted">{section.label}</p>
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
                  "group relative flex min-h-11 items-center gap-3 rounded-md px-3 text-base text-ink transition-colors duration-150",
                  "hover:bg-brand/6",
                  item.active && "bg-brand/10 font-semibold text-brand",
                )}
              >
                {item.active ? (
                  <span
                    aria-hidden
                    className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-brand"
                  />
                ) : null}
                {Icon ? <Icon aria-hidden className="size-5 shrink-0 opacity-80" /> : null}
                <span className="flex-1 py-2 leading-snug">{item.label}</span>
                {item.count ? (
                  <span className="tabular rounded-full bg-accent-2 px-2 text-sm font-semibold text-on-accent-2">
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
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-surface px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {skipToContentLabel}
      </a>
      <header
        data-pp-chrome
        className="sticky top-0 z-40 flex min-h-16 items-center gap-3 bg-brand px-3 text-on-brand shadow-sm sm:px-4"
      >
        <D.Root open={open} onOpenChange={setOpen}>
          <D.Trigger
            className="grid size-11 place-items-center rounded-md hover:bg-white/10 lg:hidden"
            aria-label={openMenuLabel}
          >
            <Menu aria-hidden className="size-6" />
          </D.Trigger>
          <D.Portal>
            <D.Overlay className="fixed inset-0 z-40 bg-ink/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
            <D.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 left-0 z-50 w-[min(85vw,20rem)] overflow-y-auto bg-surface p-3 shadow-xl duration-200 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:animate-in data-[state=open]:slide-in-from-left"
            >
              <D.Title className="px-3 py-2 font-semibold">{tenant.productName}</D.Title>
              <nav aria-label={navLabel}>{navList()}</nav>
            </D.Content>
          </D.Portal>
        </D.Root>

        {tenant.logoSrc ? (
          <img
            src={tenant.logoSrc}
            alt={tenant.logoAlt}
            width={40}
            height={40}
            className="size-10 rounded-md bg-white object-contain p-0.5"
          />
        ) : null}
        <span className="min-w-0 truncate text-base font-semibold sm:text-lg">
          {tenant.productName}
        </span>
        {environmentLabel ? (
          <span
            role="status"
            className="hidden rounded-full bg-accent px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap text-on-accent sm:inline-block"
          >
            {environmentLabel}
          </span>
        ) : null}
        <span className="flex-1" />
        {user ? (
          <span className="hidden max-w-[14rem] text-right leading-tight sm:block">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            {user.role ? (
              <>
                {roleHeading ? (
                  <span className="block text-xs font-semibold tracking-wide uppercase opacity-70">
                    {roleHeading}
                  </span>
                ) : null}
                <span className="block truncate text-sm font-semibold opacity-95">{user.role}</span>
              </>
            ) : null}
            {user.designation ? (
              <span className="block truncate text-sm opacity-80">{user.designation}</span>
            ) : null}
          </span>
        ) : null}
        {headerActions}
      </header>

      <div className="flex flex-1">
        <aside
          data-pp-chrome
          className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-line bg-surface p-3 lg:block"
        >
          <nav aria-label={navLabel}>{navList()}</nav>
        </aside>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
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
  className?: string;
}

export function PageHeader({ title, eyebrow, meta, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end gap-x-4 gap-y-2", className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {eyebrow ? <div className="text-sm text-ink-muted">{eyebrow}</div> : null}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">{title}</h1>
          {meta}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
