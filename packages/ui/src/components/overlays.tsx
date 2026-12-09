"use client";

import { X } from "lucide-react";
import { Dialog as D, Tabs as T, Tooltip as Tt } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../cn.js";

/* ---------- Dialog ---------- */

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export interface DialogContentProps extends Omit<ComponentProps<typeof D.Content>, "title"> {
  title: ReactNode;
  description?: ReactNode;
  /** Label for the close button (translated). */
  closeLabel: string;
  /** "side" slides in from the right, used for the case action panel on narrow screens. */
  variant?: "center" | "side";
}

export function DialogContent({
  title,
  description,
  closeLabel,
  variant = "center",
  className,
  children,
  ...props
}: DialogContentProps) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-ink/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <D.Content
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-surface p-6 text-ink shadow-xl outline-none duration-200",
          "data-[state=open]:animate-in data-[state=closed]:animate-out",
          variant === "center" &&
            "top-1/2 left-1/2 w-[min(92vw,34rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          variant === "side" &&
            "inset-y-0 right-0 w-[min(100vw,26rem)] overflow-y-auto data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right",
          className,
        )}
        {...(description ? {} : { "aria-describedby": undefined })}
        {...props}
      >
        <div className="flex items-start gap-4">
          <div className="flex-1">
            <D.Title className="text-lg font-semibold">{title}</D.Title>
            {description ? (
              <D.Description className="mt-1 text-ink-muted">{description}</D.Description>
            ) : null}
          </div>
          <D.Close
            className="-m-2 grid size-11 place-items-center rounded-md text-ink-muted hover:bg-sunken"
            aria-label={closeLabel}
          >
            <X className="size-5" aria-hidden />
          </D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
}

/* ---------- Tabs ---------- */

export const Tabs = T.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof T.List>) {
  return (
    <T.List
      className={cn("flex gap-1 overflow-x-auto border-b border-line", className)}
      {...props}
    />
  );
}

export interface TabsTriggerProps extends ComponentProps<typeof T.Trigger> {
  /** Completeness indicator for case-form tabs (docs/11 §6). */
  status?: "complete" | "incomplete" | "error";
  statusLabel?: string;
  /** Optional count badge shown beside the tab label. */
  count?: number;
}

export function TabsTrigger({
  className,
  status,
  statusLabel,
  count,
  children,
  ...props
}: TabsTriggerProps) {
  return (
    <T.Trigger
      className={cn(
        "relative inline-flex h-11 items-center gap-2 px-3 text-base whitespace-nowrap text-ink-muted",
        "transition-colors duration-150 hover:text-ink",
        "after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:scale-x-0 after:rounded-full after:bg-brand after:transition-transform after:duration-200",
        "data-[state=active]:font-semibold data-[state=active]:text-ink data-[state=active]:after:scale-x-100",
        className,
      )}
      {...props}
    >
      {children}
      {count !== undefined ? (
        <span className="tabular rounded-full bg-sunken px-2 py-0.5 text-xs font-semibold text-ink-muted">
          {count}
        </span>
      ) : null}
      {status ? (
        <span
          role="img"
          aria-label={statusLabel}
          className={cn(
            "size-2 rounded-full",
            status === "complete" && "bg-status-ok",
            status === "incomplete" && "border border-ink-muted",
            status === "error" && "bg-status-bad",
          )}
        />
      ) : null}
    </T.Trigger>
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof T.Content>) {
  return (
    <T.Content
      className={cn("pt-4 data-[state=active]:animate-in data-[state=active]:fade-in-0", className)}
      {...props}
    />
  );
}

/* ---------- Tooltip (glossary terms) ---------- */

export const TooltipProvider = Tt.Provider;

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
}

export function Tooltip({ content, children }: TooltipProps) {
  return (
    <Tt.Root delayDuration={300}>
      <Tt.Trigger asChild>{children}</Tt.Trigger>
      <Tt.Portal>
        <Tt.Content
          sideOffset={6}
          className="z-50 max-w-xs rounded-md bg-ink px-3 py-2 text-sm text-white shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0"
        >
          {content}
          <Tt.Arrow className="fill-ink" />
        </Tt.Content>
      </Tt.Portal>
    </Tt.Root>
  );
}

/* ---------- Skeleton ---------- */

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div aria-hidden className={cn("animate-pulse rounded-md bg-sunken", className)} {...props} />
  );
}
