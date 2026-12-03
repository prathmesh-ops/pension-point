import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

function cx(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Framed section with brand header bar — matches new-case / intake shell. */
export function BrandPanel({
  icon: Icon,
  title,
  actions,
  children,
  className,
  bodyClassName,
}: {
  icon: LucideIcon;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <div
      className={cx(
        "overflow-hidden rounded-lg border border-line bg-surface shadow-md",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-brand/[0.04] px-3 py-2 sm:px-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand text-white">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 text-xs font-bold uppercase tracking-wide text-brand sm:text-sm">
          {title}
        </span>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div
        className={cx(
          "bg-gradient-to-b from-brand/[0.02] to-surface p-3 sm:p-4 lg:p-5",
          bodyClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}