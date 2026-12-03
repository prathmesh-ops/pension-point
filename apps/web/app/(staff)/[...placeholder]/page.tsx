import { Card, CardContent, PageHeader } from "@pp/ui";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

/** Nav targets whose screens arrive in later stories (docs/12). Anything else is a 404. */
const PLANNED: Record<string, string> = {
  "cases/all": "nav.cases",
  "cases/new": "nav.newCase",
  imports: "nav.import",
  roll: "nav.monthlyBill",
  adjustments: "nav.arrears",
  reports: "nav.reports",
};

export default async function PlannedScreen({
  params,
}: {
  params: Promise<{ placeholder: string[] }>;
}) {
  const key = PLANNED[(await params).placeholder.join("/")];
  if (!key) notFound();
  const t = await getTranslations();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <PageHeader title={t(key)} />
      <Card>
        <CardContent className="text-ink-muted">{t("common.comingLater")}</CardContent>
      </Card>
    </div>
  );
}
