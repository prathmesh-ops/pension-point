import { cva } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../cn.js";

/**
 * Status tones from docs/11 §5. They are fixed across tenants so a colour always means the
 * same thing. Map domain states to a tone in the feature code, not here.
 */
export const STATUS_TONES = [
  "draft",
  "in-progress",
  "returned",
  "overdue",
  "approved",
  "rejected",
  "held",
  "imported",
  "manual",
] as const;
export type StatusTone = (typeof STATUS_TONES)[number];

const chip = cva(
  "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
  {
    variants: {
      tone: {
        draft: "border-transparent bg-sunken text-ink-muted",
        "in-progress": "border-transparent bg-sky-100/80 text-sky-900",
        returned: "border-transparent bg-status-bad/10 text-status-bad",
        overdue: "border-transparent bg-status-bad/10 text-status-bad",
        approved: "border-transparent bg-emerald-100/80 text-emerald-800",
        rejected: "border-transparent bg-status-bad text-white",
        held: "border-transparent bg-amber-100/85 text-amber-900",
        imported: "border-transparent bg-accent/30 text-status-imported",
        manual: "border-line bg-surface text-status-neutral",
      },
    },
  },
);

export interface StatusChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone: StatusTone;
}

/** Pill with a leading dot. Colour is never the only signal: the label always says the state. */
export function StatusChip({ tone, className, children, ...props }: StatusChipProps) {
  return (
    <span className={cn(chip({ tone }), className)} data-tone={tone} {...props}>
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      <span className="truncate">{children}</span>
    </span>
  );
}
