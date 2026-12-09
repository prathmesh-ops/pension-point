"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { api } from "../lib/api-client";

/** Refresh while the page is open (default access JWT is 1 h; poll well inside that). */
const REFRESH_EVERY_MS = 25 * 60_000;

/**
 * Sign-out button, plus a quiet keep-alive: the session is refreshed before the access token
 * expires, but only if the user typed, clicked or scrolled since the last refresh. An untouched
 * tab stops refreshing, so the 8-hour idle timeout (docs/08 §2) still applies; when the
 * session has ended the user is sent to sign in again.
 */
export function SessionActions({ tenantCode }: { tenantCode: string }) {
  const t = useTranslations("user");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const toLogin = () => {
      const next = window.location.pathname + window.location.search;
      window.location.assign(`/login?reason=expired&next=${encodeURIComponent(next)}`);
    };
    let active = false;
    const mark = () => {
      active = true;
    };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const tick = async () => {
      if (!active) return;
      active = false;
      try {
        const r = await api(tenantCode, "/auth/refresh", { method: "POST" });
        const code = (r.body as { code?: string } | null)?.code;
        if (r.ok || r.status === 204 || code === "auth.refreshRace") return;
        if (
          r.status === 403 &&
          (code === "auth.csrf" || (r.body as { message?: string })?.message === "errors.auth.csrf")
        ) {
          const retry = await api(tenantCode, "/auth/refresh", { method: "POST" });
          if (retry.ok || retry.status === 204) return;
        }
        if (r.status === 401) toLogin();
      } catch {
        /* offline: try again next tick */
      }
    };
    const id = window.setInterval(tick, REFRESH_EVERY_MS);
    return () => {
      window.clearInterval(id);
      events.forEach((e) => window.removeEventListener(e, mark));
    };
  }, [tenantCode]);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api(tenantCode, "/auth/logout", { method: "POST" });
        } finally {
          window.location.assign("/login");
        }
      }}
      aria-label={t("signOut")}
      title={t("signOut")}
      className="grid size-10 place-items-center rounded-xl border border-line bg-surface text-ink-muted shadow-2xs transition-colors hover:bg-sunken hover:text-ink"
    >
      <LogOut className="size-4" aria-hidden />
      <span className="sr-only">{t("signOut")}</span>
    </button>
  );
}
