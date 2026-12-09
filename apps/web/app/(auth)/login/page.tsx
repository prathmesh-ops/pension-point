import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { safeNext } from "../../../lib/next-path";
import { getTenantShell } from "../../../lib/tenant";
import { LoginFlow } from "./login-flow";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string }>;
}) {
  const { next, reason } = await searchParams;
  const [tenant, locale] = await Promise.all([
    getTenantShell((await headers()).get("host")),
    getLocale(),
  ]);
  const initial =
    reason === "password"
      ? "password"
      : reason === "step-up"
        ? "step-up"
        : reason === "expired"
          ? "expired"
          : undefined;
  return (
    <LoginFlow
      tenant={{
        code: tenant.code,
        productName: locale === "mr" ? tenant.productNameMr : tenant.productNameEn,
        logoSrc: tenant.logoSrc,
        status: tenant.status,
      }}
      next={safeNext(next)}
      {...(initial ? { initial } : {})}
    />
  );
}
