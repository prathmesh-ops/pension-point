import { DraftWatermark } from "@pp/ui";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ServerUnavailable } from "../../components/server-unavailable";
import { StaffShell } from "../../components/staff-shell";
import {
  getLcPendingCount,
  getNotificationCount,
  getQueueCount,
  getSession,
} from "../../lib/api-server";
import { roleLabels } from "../../lib/role-label";
import { getTenantShell } from "../../lib/tenant";

/**
 * Every staff page needs a signed-in session (PP-0-2). The menu shows only what the user's
 * permissions allow (PP-0-3); the API still checks every call.
 */
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const h = await headers();
  const tenant = await getTenantShell(h.get("host"));
  const session = await getSession();
  const here = h.get("x-pp-path") ?? "/";
  if (session.kind === "signed-out") redirect(`/login?next=${encodeURIComponent(here)}`);
  if (session.kind === "unavailable") return <ServerUnavailable />;
  const { me } = session;
  if (me.session.pending === "PASSWORD_CHANGE") {
    redirect(`/login?reason=password&next=${encodeURIComponent(here)}`);
  }
  if (me.session.pending === "MFA_STEP_UP") {
    redirect(`/login?reason=step-up&next=${encodeURIComponent(here)}`);
  }

  const canNotif = ["case.view.scope", "case.view.all", "pensioner.view", "request.view"].some(
    (p) => me.permissions.includes(p),
  );
  const [queueCount, lcPendingCount, notificationCount] = await Promise.all([
    me.permissions.includes("case.action.stage") ? getQueueCount() : Promise.resolve(null),
    me.permissions.includes("pensioner.view") ? getLcPendingCount() : Promise.resolve(null),
    canNotif ? getNotificationCount() : Promise.resolve(null),
  ]);
  const locale = await getLocale();
  const t = await getTranslations();
  const live = tenant.status === "LIVE";
  const own = me.postings.find((p) => !p.delegated) ?? me.postings[0];
  const roleLine = roleLabels(own?.roleCodes ?? [], t, (key) => t.has(key));
  const designation =
    locale === "mr"
      ? (own?.designationNameMr ?? own?.designationNameEn ?? "")
      : (own?.designationNameEn ?? own?.designationNameMr ?? "");
  return (
    <>
      <StaffShell
        tenantCode={tenant.code}
        productName={locale === "mr" ? tenant.productNameMr : tenant.productNameEn}
        logoSrc={tenant.logoSrc}
        user={{ name: me.user.name, role: roleLine, designation }}
        permissions={me.permissions}
        {...(live ? {} : { environmentLabel: t("common.draftSample") })}
        {...(queueCount ? { queueCount } : {})}
        {...(lcPendingCount ? { lcPendingCount } : {})}
        {...(notificationCount ? { notificationCount } : {})}
      >
        {children}
      </StaffShell>
      {live ? null : <DraftWatermark label={t("common.draftSample")} />}
    </>
  );
}
