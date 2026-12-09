import { getSession } from "../../../../lib/api-server";
import { CaseList } from "../case-list";

export default async function AllCasesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const s = await getSession();
  const perms = s.kind === "ok" ? s.me.permissions : [];
  const canCreate = perms.includes("case.create");
  const canImport = perms.includes("import.run");
  const { q } = await searchParams;
  return <CaseList view="all" canCreate={canCreate} canImport={canImport} initialQuery={q ?? ""} />;
}
