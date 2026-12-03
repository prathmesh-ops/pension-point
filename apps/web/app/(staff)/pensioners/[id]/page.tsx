import { getSession } from "../../../../lib/api-server";
import { PensionerDetail } from "../pensioner-detail";

const UUID_RE = /^[0-9a-f-]{36}$/i;

export default async function PensionerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const decoded = decodeURIComponent(raw);
  const isUuid = UUID_RE.test(decoded);
  const s = await getSession();
  const perms = s.kind === "ok" ? s.me.permissions : [];
  const canEnsureLegacy =
    perms.includes("config.import") ||
    perms.includes("lc.record") ||
    perms.includes("pensioner.event.record");
  return (
    <PensionerDetail
      id={isUuid ? decoded : undefined}
      pensionerNo={isUuid ? undefined : decoded}
      canEnsureLegacy={canEnsureLegacy}
      canRecordLc={perms.includes("lc.record")}
      canDetach={perms.includes("pensioner.event.record")}
    />
  );
}