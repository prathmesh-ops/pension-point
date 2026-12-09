"use client";

import type { AuditEventDto, AuditEventPage } from "@pp/shared";
import { Button, DataTable, Input, PageHeader, StatusChip } from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useResource } from "../../../lib/use-api";

export function AuditTrail() {
  const t = useTranslations("auditTrail");
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const query = useMemo(() => {
    const p = new URLSearchParams({ limit: "50" });
    if (actionFilter.trim()) p.set("action", actionFilter.trim());
    if (entityFilter.trim()) p.set("entityType", entityFilter.trim());
    return `/audit-events?${p.toString()}`;
  }, [actionFilter, entityFilter]);

  const { data, loading, error } = useResource<AuditEventPage>(query);
  const items = data?.items ?? [];

  const columns = useMemo<ColumnDef<AuditEventDto, unknown>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: t("colTime"),
        cell: (c) => <span className="tabular text-xs">{c.getValue<string>()}</span>,
      },
      {
        accessorKey: "action",
        header: t("colAction"),
        enableHiding: false,
        cell: (c) => <StatusChip tone="in-progress">{c.getValue<string>()}</StatusChip>,
      },
      {
        accessorKey: "entityType",
        header: t("colEntity"),
        cell: (c) => (
          <div>
            <p className="font-medium text-ink">{c.getValue<string>()}</p>
            <p className="tabular text-xs text-ink-muted">{c.row.original.entityId ?? "—"}</p>
          </div>
        ),
      },
      {
        id: "actor",
        header: t("colActor"),
        accessorFn: (r) => r.actorId ?? r.actorType,
        cell: (c) => c.getValue<string>(),
      },
      {
        accessorKey: "reason",
        header: t("colReason"),
        cell: (c) => c.getValue<string | null>() ?? "—",
        meta: { hideBelow: "lg" },
      },
    ],
    [t],
  );

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "audit-events.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        titleClassName="font-serif text-[1.75rem] font-bold sm:text-[2rem]"
        actions={
          <Button variant="outline" disabled={items.length === 0} onClick={exportJson}>
            <Download aria-hidden className="size-4" />
            {t("exportJson")}
          </Button>
        }
      />
      <p className="-mt-3 text-sm text-ink-muted">{t("intro")}</p>

      {error ? (
        <p role="alert" className="text-sm text-status-bad">
          {t("loadFailed")}
        </p>
      ) : null}

      <DataTable
        columns={columns}
        data={items}
        getRowId={(r) => r.id}
        columnChooser={false}
        toolbar={
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-52 flex-1">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
              />
              <Input
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                placeholder={t("filterAction")}
                className="h-10 min-h-10 rounded-lg border-line bg-surface pl-9 text-sm shadow-2xs"
              />
            </div>
            <Input
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              placeholder={t("filterEntity")}
              className="h-10 min-h-10 w-full max-w-xs rounded-lg border-line bg-surface text-sm shadow-2xs"
            />
          </div>
        }
        labels={{
          caption: t("title"),
          empty: loading ? t("loading") : t("empty"),
          columns: t("columns"),
          sortAscending: t("sortAsc"),
          sortDescending: t("sortDesc"),
        }}
      />
    </div>
  );
}
