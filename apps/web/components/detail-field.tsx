import type { ReactNode } from "react";

/** Label + value tile used on case and pensioner detail screens (docs/11). */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line/80 bg-sunken/40 px-3 py-2.5">
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="text-base font-semibold text-ink">{children ?? "—"}</dd>
    </div>
  );
}