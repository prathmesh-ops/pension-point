import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { getSession } from "../../../lib/api-server";
import { tenantCodeForHost } from "../../../lib/tenant";
import { AdminProvider } from "./admin-kit";

/**
 * Tenant admin area (stories 1.1-1.3). Section links live in the staff shell (Admin group);
 * this layout only provides permissions to client screens.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  const session = await getSession();
  const tenantCode = tenantCodeForHost((await headers()).get("host"));
  const permissions = session.kind === "ok" ? session.me.permissions : [];
  if (!permissions.includes("config.view") && !permissions.includes("users.view")) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-semibold">{t("admin.title")}</h1>
        <p className="mt-2 text-ink-muted">{t("admin.noAccess")}</p>
      </div>
    );
  }
  return (
    <AdminProvider tenantCode={tenantCode} permissions={permissions}>
      <div className="p-4 sm:p-6">{children}</div>
    </AdminProvider>
  );
}
