import { getSession } from "../../../lib/api-server";
import { RetirementPipeline } from "./retirement-pipeline";

export default async function PipelinePage() {
  const s = await getSession();
  const perms = s.kind === "ok" ? s.me.permissions : [];
  return <RetirementPipeline canCreate={perms.includes("case.create")} />;
}
