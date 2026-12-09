import { getSession } from "../../../lib/api-server";
import { LcWindow } from "./lc-window";

export default async function LifeCertificatesPage() {
  const s = await getSession();
  const perms = s.kind === "ok" ? s.me.permissions : [];
  return <LcWindow canRecordLc={perms.includes("lc.record")} />;
}
