"use client";

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../cn.js";
import { Button } from "./button.js";

/** Static class names so Tailwind generates them. */
const HIDE_BELOW = {
  sm: "max-sm:hidden",
  md: "max-md:hidden",
  lg: "max-lg:hidden",
  xl: "max-xl:hidden",
  "2xl": "max-2xl:hidden",
} as const;

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Right-align numbers and money. */
    align?: "left" | "right";
    /** Hide the column below this breakpoint (low-priority columns on narrow screens). */
    hideBelow?: "sm" | "md" | "lg" | "xl" | "2xl";
  }
}

export interface DataTableLabels {
  /** Accessible table name. */
  caption: string;
  empty: ReactNode;
  columns: string;
  sortAscending: string;
  sortDescending: string;
}

export interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  getRowId: (row: T) => string;
  labels: DataTableLabels;
  /** Enter or click on a row. */
  onRowActivate?: (row: T) => void;
  selectedRowId?: string | null;
  /** Show the column chooser (docs/11 §2). */
  columnChooser?: boolean;
  toolbar?: ReactNode;
  className?: string;
}

/**
 * Dense, keyboard-navigable table: sticky header, sortable columns with aria-sort, a column
 * chooser, and ↑ ↓ Home End Enter on rows. Pagination and server-side filtering are left to
 * the caller (TanStack Query) so the same table serves 20 rows or the 9,000-row roll.
 */
export function DataTable<T>({
  columns,
  data,
  getRowId,
  labels,
  onRowActivate,
  selectedRowId,
  columnChooser = true,
  toolbar,
  className,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [visibility, setVisibility] = useState<VisibilityState>({});
  const bodyRef = useRef<HTMLTableSectionElement>(null);

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { sorting, columnVisibility: visibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;

  function onKeyDown(e: KeyboardEvent<HTMLTableRowElement>, index: number, row: T) {
    const focusRow = (i: number) => {
      const el = bodyRef.current?.querySelectorAll<HTMLTableRowElement>("tr[data-row]")[i];
      el?.focus();
    };
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        focusRow(Math.min(index + 1, rows.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        focusRow(Math.max(index - 1, 0));
        break;
      case "Home":
        e.preventDefault();
        focusRow(0);
        break;
      case "End":
        e.preventDefault();
        focusRow(rows.length - 1);
        break;
      case "Enter":
      case " ":
        if (onRowActivate) {
          e.preventDefault();
          onRowActivate(row);
        }
        break;
    }
  }

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
        className,
      )}
    >
      {toolbar || columnChooser ? (
        <div className="flex flex-wrap items-center gap-2.5 border-b border-line bg-surface px-4 py-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">{toolbar}</div>
          {columnChooser ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button variant="ghost" size="sm">
                  <Columns3 aria-hidden />
                  {labels.columns}
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={4}
                  className="z-50 min-w-48 rounded-md border border-line bg-surface p-1 shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0"
                >
                  {table
                    .getAllLeafColumns()
                    .filter((c) => c.getCanHide())
                    .map((c) => (
                      <DropdownMenu.CheckboxItem
                        key={c.id}
                        checked={c.getIsVisible()}
                        onCheckedChange={(v) => c.toggleVisibility(Boolean(v))}
                        onSelect={(e) => e.preventDefault()}
                        className="flex h-10 cursor-pointer items-center gap-2 rounded-sm px-2 text-base outline-none data-[highlighted]:bg-sunken"
                      >
                        <span className="grid size-4 place-items-center rounded-sm border border-line-strong">
                          <DropdownMenu.ItemIndicator>
                            <span className="block size-2 rounded-[2px] bg-brand" />
                          </DropdownMenu.ItemIndicator>
                        </span>
                        {typeof c.columnDef.header === "string" ? c.columnDef.header : c.id}
                      </DropdownMenu.CheckboxItem>
                    ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : null}
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-sm sm:text-[15px]">
          <caption className="sr-only">{labels.caption}</caption>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const meta = h.column.columnDef.meta;
                  const sorted = h.column.getIsSorted();
                  const canSort = h.column.getCanSort();
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={
                        sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : undefined
                      }
                      className={cn(
                        "border-b border-line bg-surface px-4 py-3 text-xs font-medium whitespace-nowrap text-ink-muted",
                        meta?.align === "right" ? "text-right" : "text-left",
                        meta?.hideBelow && HIDE_BELOW[meta.hideBelow],
                      )}
                    >
                      {h.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={h.column.getToggleSortingHandler()}
                          className={cn(
                            "inline-flex min-h-8 items-center gap-1 rounded-sm hover:text-ink",
                            meta?.align === "right" && "flex-row-reverse",
                          )}
                          title={sorted === "asc" ? labels.sortDescending : labels.sortAscending}
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {sorted === "asc" ? (
                            <ArrowUp aria-hidden className="size-3.5" />
                          ) : sorted === "desc" ? (
                            <ArrowDown aria-hidden className="size-3.5" />
                          ) : (
                            <ArrowUpDown aria-hidden className="size-3.5 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody ref={bodyRef}>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={table.getVisibleLeafColumns().length}
                  className="px-3 py-10 text-center text-ink-muted"
                >
                  {labels.empty}
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr
                  key={row.id}
                  data-row
                  tabIndex={i === 0 ? 0 : -1}
                  aria-selected={selectedRowId === row.id || undefined}
                  onKeyDown={(e) => onKeyDown(e, i, row.original)}
                  onClick={onRowActivate ? () => onRowActivate(row.original) : undefined}
                  onFocus={(e) => {
                    // Roving tabindex: only the focused row is in the tab order.
                    bodyRef.current
                      ?.querySelectorAll<HTMLTableRowElement>("tr[data-row]")
                      .forEach((r) => (r.tabIndex = r === e.currentTarget ? 0 : -1));
                  }}
                  className={cn(
                    "transition-colors duration-150 outline-none [&:last-child_td]:border-b-0",
                    onRowActivate && "cursor-pointer",
                    "hover:bg-[#FAF8F4]/90 focus-visible:bg-brand/6 focus-visible:shadow-[inset_3px_0_0_var(--brand-secondary)]",
                    "aria-selected:bg-brand/8",
                  )}
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta;
                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          "border-b border-line/70 px-4 py-3.5 whitespace-nowrap",
                          meta?.align === "right" && "tabular text-right",
                          meta?.hideBelow && HIDE_BELOW[meta.hideBelow],
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
