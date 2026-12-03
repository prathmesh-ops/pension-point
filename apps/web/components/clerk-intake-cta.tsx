"use client";

import { Button } from "@pp/ui";
import { FilePlus2, Upload } from "lucide-react";
import { BrandPanel } from "./brand-panel";
import Link from "next/link";
import { useTranslations } from "next-intl";

function cx(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Header buttons: new case and bulk import (clerk intake). */
export function ClerkIntakeActions({
  canCreate,
  canImport,
  className,
}: {
  canCreate: boolean;
  canImport: boolean;
  className?: string;
}) {
  const tw = useTranslations("wf");
  const tn = useTranslations("nav");
  if (!canCreate && !canImport) return null;
  return (
    <div className={cx("flex flex-wrap gap-2", className)}>
      {canCreate ? (
        <Button asChild>
          <Link href="/cases/new">
            <FilePlus2 aria-hidden />
            {tw("newCase")}
          </Link>
        </Button>
      ) : null}
      {canImport ? (
        <Button asChild variant={canCreate ? "outline" : "primary"}>
          <Link href="/imports">
            <Upload aria-hidden />
            {tn("import")}
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

/** Dashboard / empty-queue card matching the demo-data CTA pattern. */
export function ClerkIntakeCard({
  canCreate,
  canImport,
}: {
  canCreate: boolean;
  canImport: boolean;
}) {
  const t = useTranslations("home");
  if (!canCreate && !canImport) return null;
  return (
    <BrandPanel icon={FilePlus2} title={t("clerkIntakeTitle")}>
      <p className="mb-4 max-w-3xl text-sm text-ink-muted sm:text-base">{t("clerkIntakeIntro")}</p>
      <ClerkIntakeActions canCreate={canCreate} canImport={canImport} />
    </BrandPanel>
  );
}