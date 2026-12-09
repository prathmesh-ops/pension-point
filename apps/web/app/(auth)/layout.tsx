import { DraftWatermark } from "@pp/ui";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { getTenantShell } from "../../lib/tenant";

/** Sign-in and invite pages: full-bleed split-screen layout with non-LIVE watermark. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const tenant = await getTenantShell((await headers()).get("host"));
  const t = await getTranslations("common");
  const live = tenant.status === "LIVE";
  return (
    <div className="min-h-dvh bg-canvas">
      {children}
      {live ? null : <DraftWatermark label={t("draftSample")} />}
    </div>
  );
}
