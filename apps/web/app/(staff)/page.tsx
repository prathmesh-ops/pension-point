import { getSession } from "../../lib/api-server";
import { Dashboard } from "./dashboard";

export default async function DashboardPage() {
  const s = await getSession();
  return (
    <Dashboard
      permissions={s.kind === "ok" ? s.me.permissions : []}
      userName={s.kind === "ok" ? s.me.user.name : ""}
    />
  );
}
