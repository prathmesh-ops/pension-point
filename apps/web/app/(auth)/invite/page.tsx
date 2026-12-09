import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { getTenantShell } from "../../../lib/tenant";
import { LoginFlow } from "../login/login-flow";

/**
 * Invite link: /invite#<token>. The token sits in the URL fragment so it never reaches a
 * server log; the client reads it and posts it to /auth/invites/accept.
 */
export default async function InvitePage() {
  const [tenant, locale] = await Promise.all([
    getTenantShell((await headers()).get("host")),
    getLocale(),
  ]);
  return (
    <LoginFlow
      tenant={{
        code: tenant.code,
        productName: locale === "mr" ? tenant.productNameMr : tenant.productNameEn,
        logoSrc: tenant.logoSrc,
        status: tenant.status,
      }}
      next="/"
      initial="invite"
    />
  );
}
