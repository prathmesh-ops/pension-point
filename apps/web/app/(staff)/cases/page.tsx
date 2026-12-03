import { getSession } from "../../../lib/api-server";
import { CaseList } from "./case-list";

export default async function MyQueuePage() {
  const s = await getSession();
  const perms = s.kind === "ok" ? s.me.permissions : [];
  const canCreate = perms.includes("case.create");
  const canImport = perms.includes("import.run");
  return <CaseList view="queue" canCreate={canCreate} canImport={canImport} />;
}
