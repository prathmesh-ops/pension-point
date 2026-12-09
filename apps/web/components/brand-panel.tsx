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
        "overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2.5 border-b border-line/70 bg-surface px-5 py-3.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-brand/15 bg-brand/8 text-brand">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 text-sm font-semibold tracking-tight text-ink sm:text-base">
          {title}
        </span>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      <div className={cx("p-4 lg:p-5", bodyClassName)}>{children}</div>
    </div>
  );
}
