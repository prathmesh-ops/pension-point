"use client";

import { cn } from "@pp/ui";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { setLocale } from "../app/actions";

const OPTIONS = [
  { value: "en", label: "English", short: "EN", lang: "en" },
  { value: "mr", label: "मराठी", short: "म", lang: "mr" },
] as const;

/** EN / मराठी switch in the header. Each label is written in its own language. */
export function LanguageToggle({ variant = "light" }: { variant?: "light" | "dark" }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <div
      role="group"
      aria-label={t("language")}
      aria-busy={pending || undefined}
      className={cn(
        "flex h-10 overflow-hidden rounded-xl border p-0.5",
        variant === "dark" ? "border-current/30" : "border-line bg-surface shadow-2xs",
      )}
    >
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          lang={o.lang}
          aria-pressed={locale === o.value}
          onClick={() =>
            start(async () => {
              await setLocale(o.value);
              router.refresh();
            })
          }
          className={cn(
            "min-h-8 min-w-10 rounded-lg px-3 text-xs font-semibold transition-colors duration-150 sm:text-sm",
            variant === "dark"
              ? locale === o.value
                ? "bg-surface text-ink"
                : "hover:bg-white/10"
              : locale === o.value
                ? "bg-brand text-on-brand"
                : "text-ink-muted hover:bg-sunken/60 hover:text-ink",
          )}
        >
          <span className="max-sm:hidden">{o.label}</span>
          <span aria-hidden className="sm:hidden">
            {o.short}
          </span>
          <span className="sr-only sm:hidden">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
