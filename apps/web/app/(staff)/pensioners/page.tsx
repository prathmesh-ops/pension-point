import { getSession } from "../../../lib/api-server";
import { PensionersList } from "./pensioners-list";

export default async function PensionersPage() {
  const s = await getSession();
  const perms = s.kind === "ok" ? s.me.permissions : [];
  return (
    <PensionersList
      canRecordLc={perms.includes("lc.record")}
      canDetach={perms.includes("pensioner.event.record")}
      canEditCycle={perms.includes("config.cycle.edit")}
      canLoadDemo={perms.includes("config.import")}
    />
  );
}