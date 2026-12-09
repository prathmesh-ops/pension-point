import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../cn.js";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-line bg-surface text-ink shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
        className,
      )}
      {...props}
    />
  );
}

export interface CardHeaderProps extends HTMLAttributes<HTMLDivElement> {
  /** Omit the bottom border when the card body does not need a hard rule. */
  borderless?: boolean;
}

export function CardHeader({ className, borderless = false, ...props }: CardHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 px-5",
        borderless ? "pt-4 pb-2" : "border-b border-line py-3.5",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2 className={cn("text-base font-semibold tracking-tight sm:text-lg", className)} {...props} />
  );
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5", className)} {...props} />;
}

export interface StatCardProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  value: ReactNode;
  /** Optional context line, e.g. "+3 since last month". */
  hint?: ReactNode;
  /** Optional icon displayed in the top-right corner of the KPI tile. */
  icon?: ReactNode;
  /** Visual tint of the KPI icon badge. */
  iconTone?: "brand" | "amber" | "bad" | "ok" | "info";
  tone?: "default" | "bad" | "ok";
  /** Optional separate tone for the hint line (e.g. red warning hint under a neutral count). */
  hintTone?: "default" | "bad" | "ok";
}

const ICON_TONE = {
  brand: "border-brand/15 bg-brand/8 text-brand",
  amber: "border-[#EFE3C2] bg-[#FDF7E7] text-[#9A6B16]",
  bad: "border-status-bad/20 bg-status-bad/10 text-status-bad",
  ok: "border-status-ok/20 bg-status-ok/10 text-status-ok",
  info: "border-status-info/20 bg-status-info/10 text-status-info",
} as const;

/** A KPI tile for dashboards and the monthly "What changed" summary. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  iconTone,
  tone = "default",
  hintTone,
  className,
  ...props
}: StatCardProps) {
  const effectiveHintTone = hintTone ?? (tone === "bad" ? "bad" : "default");
  const resolvedIconTone = iconTone ?? (tone === "bad" ? "bad" : tone === "ok" ? "ok" : "amber");
  return (
    <Card className={cn("flex flex-col gap-1.5 px-5 py-4", className)} {...props}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted sm:text-[13px]">{label}</span>
        {icon ? (
          <span
            aria-hidden
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-lg border",
              ICON_TONE[resolvedIconTone],
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <span
        className={cn(
          "tabular text-[1.65rem] leading-tight font-bold tracking-tight whitespace-nowrap text-ink",
          tone === "bad" && "text-status-bad",
          tone === "ok" && "text-status-ok",
        )}
      >
        {value}
      </span>
      {hint ? (
        <span
          className={cn(
            "text-xs font-medium",
            effectiveHintTone === "bad"
              ? "text-status-bad"
              : effectiveHintTone === "ok"
                ? "text-status-ok"
                : "text-ink-muted",
          )}
        >
          {hint}
        </span>
      ) : null}
    </Card>
  );
}
