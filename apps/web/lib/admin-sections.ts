import type { PermissionCode } from "@pp/shared";

export const ADMIN_SECTIONS = [
  { key: "overview", href: "/admin", perm: "config.view" },
  { key: "profile", href: "/admin/profile", perm: "config.view" },
  { key: "organisation", href: "/admin/organisation", perm: "config.view" },
  { key: "users", href: "/admin/users", perm: "users.view" },
  { key: "numberSeries", href: "/admin/number-series", perm: "config.view" },
  { key: "workflows", href: "/admin/workflows", perm: "config.view" },
  { key: "cycle", href: "/admin/cycle", perm: "config.view" },
  { key: "intake", href: "/admin/intake", perm: "config.view" },
  { key: "cases", href: "/admin/cases", perm: "case.discard" },
  { key: "grRegister", href: "/admin/grs", perm: "rules.view" },
  { key: "grRecord", href: "/admin/grs/record", perm: "rules.edit" },
  { key: "grInForce", href: "/admin/grs/in-force", perm: "rules.view" },
  { key: "payCommissions", href: "/admin/pay-commissions", perm: "rules.view" },
] as const satisfies ReadonlyArray<{
  key: string;
  href: string;
  perm: PermissionCode;
}>;

export function adminSectionActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/admin/grs") return pathname === "/admin/grs";
  return pathname === href || pathname.startsWith(`${href}/`);
}