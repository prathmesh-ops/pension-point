import { getSession } from "../../../lib/api-server";
import { GrievanceDesk } from "./grievance-desk";

export default async function RequestsPage() {
  const s = await getSession();
  const perms = s.kind === "ok" ? s.me.permissions : [];
  return <GrievanceDesk canResolve={perms.includes("request.resolve")} />;
}
