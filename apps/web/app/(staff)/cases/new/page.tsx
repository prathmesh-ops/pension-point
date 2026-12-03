import { PageHeader, StatusChip } from "@pp/ui";
import { FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { BrandPanel } from "../../../../components/brand-panel";
import { IntakeGuideInfo } from "../intake/intake-guide-info";
import { IntakeWizard } from "../intake/intake-wizard";

export default async function NewCasePage() {
  const t = await getTranslations("wf");
  const tc = await getTranslations("common");
  const ti = await getTranslations("intake");
  return (
    <div className="flex flex-col gap-3 p-3 sm:gap-4 sm:p-4 lg:p-5">
      <PageHeader
        eyebrow={t("casesEyebrow")}
        title={t("newCaseTitle")}
        meta={<StatusChip tone="draft">{tc("draftSample")}</StatusChip>}
      />

      <BrandPanel
        icon={FileText}
        title={ti("formNoticeTitle")}
        actions={<IntakeGuideInfo />}
        bodyClassName="!p-2 sm:!p-3"
      >
        <IntakeWizard />
      </BrandPanel>
    </div>
  );
}