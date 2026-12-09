import { getSession } from "../../../lib/api-server";
import { ReportsCentre } from "./reports-centre";

export default async function ReportsPage() {
  const s = await getSession();
  const perms = s.kind === "ok" ? s.me.permissions : [];
  return <ReportsCentre permissions={perms} />;
}
