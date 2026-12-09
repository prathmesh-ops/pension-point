"use client";

import type { PlatformMeResponse } from "@pp/shared";
import { AppShell, Skeleton } from "@pp/ui";
import { Building2, LogOut, PlusCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { platformApi, toPlatformLogin } from "../lib/platform-api";
import { LanguageToggle } from "./language-toggle";

const MeContext = createContext<PlatformMeResponse | null>(null);

/** The signed-in onPoint staff member (inside the console shell). */
export function usePlatformMe(): PlatformMeResponse | null {
  return useContext(MeContext);
}

/**
 * Console chrome. The platform session cookie is scoped to /api/v1/platform, so the session is
 * checked from the browser (GET /platform/auth/me), not in a server layout. Signed-out visitors
 * go to /platform/login; the API checks every call regardless.
 */
export function PlatformShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const isLogin = pathname === "/platform/login";
  const [me, setMe] = useState<PlatformMeResponse | null>(null);

  useEffect(() => {
    if (isLogin) return;
    let cancelled = false;
    void platformApi<PlatformMeResponse>("/auth/me").then((r) => {
      if (cancelled) return;
      if (r.ok) setMe(r.body);
      else toPlatformLogin();
    });
    return () => {
      cancelled = true;
    };
  }, [isLogin]);

  if (isLogin) {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between gap-4 bg-brand px-4 py-3 text-on-brand sm:px-6">
          <span className="text-lg font-semibold">{t("platformConsole.productName")}</span>
          <LanguageToggle variant="dark" />
        </header>
        <main className="flex flex-1 items-start justify-center px-4 py-10 sm:py-16">
          <div className="w-full max-w-md rounded-lg border border-line bg-surface p-6 shadow-sm sm:p-8">
            {children}
          </div>
        </main>
      </div>
    );
  }

  const signOut = async () => {
    await platformApi("/auth/logout", { method: "POST" });
    window.location.assign("/platform/login");
  };

  const onList = pathname === "/platform" || /^\/platform\/tenants\/(?!new)/.test(pathname);
  return (
    <AppShell
      tenant={{ productName: t("platformConsole.productName"), logoAlt: "" }}
      environmentLabel={t("platformConsole.operator")}
      {...(me ? { user: { name: me.user.username, role: t("platformConsole.operator") } } : {})}
      headerActions={
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label={t("platformConsole.signOut")}
            className="grid size-11 place-items-center rounded-md border border-line hover:bg-sunken"
          >
            <LogOut aria-hidden className="size-5" />
          </button>
        </div>
      }
      nav={[
        {
          items: [
            {
              href: "/platform",
              label: t("platformConsole.nav.corporations"),
              icon: Building2,
              active: onList,
            },
            {
              href: "/platform/tenants/new",
              label: t("platformConsole.nav.newCorporation"),
              icon: PlusCircle,
              active: pathname === "/platform/tenants/new",
            },
          ],
        },
      ]}
      navLabel={t("common.mainNav")}
      openMenuLabel={t("common.openMenu")}
      skipToContentLabel={t("common.skipToContent")}
      linkComponent={Link}
    >
      {me ? (
        <MeContext.Provider value={me}>{children}</MeContext.Provider>
      ) : (
        <div className="flex flex-col gap-4 p-4 sm:p-6" aria-busy>
          <span className="sr-only">{t("platformConsole.loading")}</span>
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}
    </AppShell>
  );
}
