"use client";

import {
  createContext,
  useContext,
  useId,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../cn.js";
import { FieldContext, type FieldContextValue } from "./field-context.js";

/** Props every control picks up from its surrounding <Field>. */
function useFieldControl(props: {
  id?: string | undefined;
  "aria-describedby"?: string | undefined;
}) {
  const field = useContext(FieldContext);
  if (!field) return {};
  const describedBy = [props["aria-describedby"], field.hintId, field.errorId]
    .filter(Boolean)
    .join(" ");
  return {
    id: props.id ?? field.id,
    "aria-describedby": describedBy || undefined,
    "aria-invalid": field.invalid || undefined,
    "aria-required": field.required || undefined,
  };
}

export interface FieldProps {
  label: ReactNode;
  /** Help text below the control (keeps multi-column grids aligned). */
  hint?: ReactNode;
  /** Validation message (already translated). Presence marks the control invalid. */
  error?: ReactNode;
  required?: boolean;
  /** Reserve hint row height when `hint` is absent (intake / data-entry grids). */
  reserveHintSpace?: boolean;
  /** Denser label and control row (multi-column forms on laptop widths). */
  compact?: boolean;
  /** Override the generated control id (needed for error-summary links). */
  id?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Label + control + hint + error, wired with ids and aria attributes so screen readers
 * announce the hint and the error with the field.
 */
export function Field({
  label,
  hint,
  error,
  required = false,
  reserveHintSpace = false,
  compact = false,
  id,
  className,
  children,
}: FieldProps) {
  const auto = useId();
  const controlId = id ?? `f${auto}`;
  const ctx: FieldContextValue = {
    id: controlId,
    invalid: Boolean(error),
    required,
    ...(hint ? { hintId: `${controlId}-hint` } : {}),
    ...(error ? { errorId: `${controlId}-error` } : {}),
  };
  const showHintSlot = Boolean(hint) || reserveHintSpace;
  const footerMin = reserveHintSpace ? (compact ? "min-h-[2rem]" : "min-h-[3.25rem]") : "";

  return (
    <FieldContext.Provider value={ctx}>
      <div
        className={cn(
          "grid w-full min-w-0",
          compact
            ? "gap-1 grid-rows-[auto_2.75rem_auto] has-[:textarea]:grid-rows-[auto_minmax(2.75rem,auto)_auto]"
            : "gap-1.5 grid-rows-[auto_2.75rem_auto] has-[:textarea]:grid-rows-[auto_minmax(2.75rem,auto)_auto]",
          className,
        )}
      >
        <Label
          htmlFor={controlId}
          className={cn(
            "line-clamp-2 self-start leading-snug",
            compact ? "min-h-0 text-xs font-semibold" : "min-h-0 text-sm",
          )}
        >
          {label}
          {required ? (
            <span aria-hidden className="ml-0.5 text-status-bad">
              *
            </span>
          ) : null}
        </Label>
        <div
          className={cn(
            "flex h-11 w-full min-w-0 self-start items-center",
            "has-[:textarea]:h-auto has-[:textarea]:min-h-11",
            "[&_textarea]:min-h-11 [&_textarea]:max-h-none [&_textarea]:py-2",
            "[&_input:not([type=checkbox]):not([type=radio])]:h-11 [&_input:not([type=checkbox]):not([type=radio])]:min-h-11 [&_input:not([type=checkbox]):not([type=radio])]:max-h-11",
            "[&_select]:h-11 [&_select]:min-h-11 [&_select]:max-h-11",
            "[&>.relative]:h-11 [&>.relative]:min-h-11",
            "[&_button[role=combobox]]:h-11 [&_button[role=combobox]]:min-h-11",
          )}
        >
          {children}
        </div>
        {error || showHintSlot ? (
          <div className={cn("flex items-start", footerMin)}>
            {error ? (
              <p id={ctx.errorId} className="text-sm font-medium leading-snug text-status-bad">
                {error}
              </p>
            ) : (
              <p
                id={hint ? ctx.hintId : undefined}
                className={cn(
                  "text-xs leading-snug text-ink-muted",
                  !hint && reserveHintSpace && "invisible",
                )}
                {...(hint ? {} : { "aria-hidden": true })}
              >
                {hint ?? "\u00a0"}
              </p>
            )}
          </div>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-sm font-semibold text-ink", className)} {...props} />;
}

const control = [
  "box-border w-full rounded-lg border border-line-strong bg-surface px-3 text-base leading-normal text-ink",
  "placeholder:text-ink-muted/70 transition-[border-color,box-shadow] duration-150",
  "hover:border-ink-muted focus-visible:border-brand-2 focus-visible:outline-none",
  "focus-visible:ring-3 focus-visible:ring-brand-2/25",
  "aria-invalid:border-status-bad aria-invalid:ring-status-bad/20",
  "disabled:cursor-not-allowed disabled:bg-sunken disabled:opacity-70",
].join(" ");

/** Fixed 44px height for single-line inputs and selects (WCAG touch target). */
const controlHeight = "h-11 min-h-11 max-h-11 shrink-0";

export function Input({
  className,
  ref,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  const a11y = useFieldControl(props);
  return (
    <input
      ref={ref}
      className={cn(control, controlHeight, "read-only:bg-sunken", className)}
      {...props}
      {...a11y}
    />
  );
}

export function Textarea({
  className,
  ref,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  const a11y = useFieldControl(props);
  return (
    <textarea
      ref={ref}
      className={cn(control, "min-h-11 py-2 read-only:bg-sunken", className)}
      {...props}
      {...a11y}
    />
  );
}

/** Native `<select>` — use {@link SelectMenu} for shadcn-style dropdowns in forms. */
export function NativeSelect({
  className,
  ref,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> }) {
  const a11y = useFieldControl(props);
  return (
    <div className="relative h-11 w-full min-h-11 shrink-0">
      <select
        ref={ref}
        className={cn(
          control,
          "h-full min-h-0 cursor-pointer appearance-none rounded-lg border-line-strong pr-10 font-medium shadow-sm",
          "bg-[linear-gradient(to_bottom,var(--color-surface)_0%,color-mix(in_oklab,var(--color-sunken)_35%,var(--color-surface))_100%)]",
          "hover:border-brand/40 hover:shadow",
          "focus-visible:border-brand focus-visible:ring-brand/20",
          "[&>option]:bg-surface [&>option]:font-normal",
          className,
        )}
        {...props}
        {...a11y}
      />
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-brand"
        aria-hidden
      />
    </div>
  );
}

/** @deprecated Prefer {@link NativeSelect} for native HTML; use {@link SelectMenu} for Radix UI. */
export const Select = NativeSelect;

export interface ErrorSummaryProps {
  title: ReactNode;
  /** Field id → message. Each item links to its field (docs/11 §6). */
  errors: { fieldId: string; message: ReactNode }[];
  className?: string;
}

/** Listed at the top of a form after a failed submit; focus moves here. */
export function ErrorSummary({ title, errors, className }: ErrorSummaryProps) {
  if (errors.length === 0) return null;
  return (
    <div
      role="alert"
      tabIndex={-1}
      className={cn("rounded-lg border-2 border-status-bad bg-surface p-4", className)}
    >
      <p className="font-semibold text-status-bad">{title}</p>
      <ul className="mt-2 list-disc pl-5">
        {errors.map((e) => (
          <li key={e.fieldId}>
            <a className="text-brand-2 underline underline-offset-2" href={`#${e.fieldId}`}>
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
