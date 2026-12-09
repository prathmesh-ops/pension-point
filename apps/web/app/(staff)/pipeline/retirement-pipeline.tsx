"use client";

import type { EmployeeView } from "@pp/shared";
import {
  Button,
  DataTable,
  DateText,
  Dialog,
  DialogContent,
  Field,
  Input,
  Money,
  PageHeader,
  Select,
  StatCard,
  StatusChip,
} from "@pp/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarClock, FilePlus2, Search, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { call, useApiErrorText, useResource } from "../../../lib/use-api";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function initiateHrefForEmployee(e: EmployeeView): string {
  const p = new URLSearchParams({
    empCode: e.employeeCode,
    empName: e.name,
    dept: e.departmentId,
    desig: e.designationName,
    dob: e.dateOfBirth,
    doj: e.dateOfJoining,
    retire: e.expectedRetirementDate,
    pc: e.payCommission,
  });
  if (e.lastPay) p.set("pay", e.lastPay);
  return `/cases/new?${p.toString()}`;
}

export function RetirementPipeline({ canCreate }: { canCreate: boolean }) {
  const t = useTranslations("pipeline");
  const tc = useTranslations("common");
  const errText = useApiErrorText();
  const { data, loading, error, reload } = useResource<{ items: EmployeeView[] }>(
    "/employees?view=pipeline",
  );
  const options = useResource<{ departments: { id: string; name_en: string }[] }>(
    canCreate ? "/cases/form-options" : null,
  );

  const [query, setQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const [empCode, setEmpCode] = useState("");
  const [name, setName] = useState("");
  const [designationName, setDesignationName] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [dateOfJoining, setDateOfJoining] = useState("");
  const [expectedRetirementDate, setExpectedRetirementDate] = useState("");
  const [lastPay, setLastPay] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const all = data?.items ?? [];
  const departments = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of all) m.set(e.departmentId, e.departmentName);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((e) => {
      if (deptFilter && e.departmentId !== deptFilter) return false;
      if (
        q &&
        !e.name.toLowerCase().includes(q) &&
        !e.employeeCode.toLowerCase().includes(q) &&
        !e.designationName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [all, query, deptFilter]);

  const withinSixMonths = useMemo(() => {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() + 6);
    const iso = cutoff.toISOString().slice(0, 10);
    return all.filter((e) => e.expectedRetirementDate <= iso).length;
  }, [all]);

  const submitAdd = async () => {
    setBusy(true);
    setMsg(null);
    const r = await call("/employees", {
      method: "POST",
      body: {
        employeeCode: empCode,
        name,
        designationName,
        departmentId: departmentId || options.data?.departments[0]?.id,
        dateOfBirth,
        dateOfJoining,
        expectedRetirementDate,
        payCommission: "7PC",
        lastPay: lastPay ? Number(lastPay) : null,
        scheme: "OPS",
      },
    });
    setBusy(false);
    if (r.ok) {
      setAdding(false);
      setEmpCode("");
      setName("");
      setDesignationName("");
      setMsg({ ok: true, text: t("addedMsg") });
      void reload();
    } else {
      setMsg({ ok: false, text: errText(r.body) });
    }
  };

  const columns = useMemo<ColumnDef<EmployeeView, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: t("colEmployee"),
        enableHiding: false,
        cell: (c) => {
          const r = c.row.original;
          return (
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand"
              >
                {initialsOf(r.name)}
              </span>
              <div>
                <p className="font-semibold text-ink">{r.name}</p>
                <p className="text-xs text-ink-muted">
                  {r.designationName} · <span className="tabular">{r.employeeCode}</span>
                </p>
              </div>
            </div>
          );
        },
      },
      { accessorKey: "departmentName", header: t("colDepartment") },
      {
        accessorKey: "expectedRetirementDate",
        header: t("colRetires"),
        cell: (c) => <DateText value={c.getValue<string>()} />,
      },
      {
        accessorKey: "scheme",
        header: t("colScheme"),
        cell: (c) => <StatusChip tone="in-progress">{c.getValue<string>()}</StatusChip>,
        meta: { hideBelow: "md" },
      },
      {
        accessorKey: "lastPay",
        header: t("colLastPay"),
        cell: (c) =>
          c.getValue<string | null>() ? <Money amount={c.getValue<string>()} paise={false} /> : "—",
        meta: { align: "right", hideBelow: "lg" },
      },
      ...(canCreate
        ? [
            {
              id: "action",
              header: t("colAction"),
              cell: (c) => (
                <Button asChild size="sm" variant="outline">
                  <Link href={initiateHrefForEmployee(c.row.original)}>
                    <FilePlus2 aria-hidden className="size-3.5" />
                    {t("initiate")}
                  </Link>
                </Button>
              ),
            } satisfies ColumnDef<EmployeeView, unknown>,
          ]
        : []),
    ],
    [t, canCreate],
  );

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        titleClassName="font-serif text-[1.75rem] font-bold sm:text-[2rem]"
        actions={
          canCreate ? (
            <Button onClick={() => setAdding(true)}>
              <UserPlus aria-hidden className="size-4" />
              {t("addEmployee")}
            </Button>
          ) : undefined
        }
      />
      <p className="-mt-3 text-sm text-ink-muted">{t("intro")}</p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label={t("kpiPipeline")}
          value={<span className="tabular">{loading ? "…" : all.length}</span>}
          hint={t("kpiPipelineHint")}
          icon={<Users className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiSixMonths")}
          value={<span className="tabular">{loading ? "…" : withinSixMonths}</span>}
          hint={t("kpiSixMonthsHint")}
          icon={<CalendarClock className="size-4" />}
          iconTone="amber"
        />
        <StatCard
          label={t("kpiDepartments")}
          value={<span className="tabular">{loading ? "…" : departments.length}</span>}
          hint={t("kpiDepartmentsHint")}
          icon={<FilePlus2 className="size-4" />}
          iconTone="amber"
        />
      </div>

      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={
            msg.ok
              ? "rounded-lg border border-status-ok/30 bg-status-ok/10 px-4 py-2 text-sm text-status-ok"
              : "rounded-lg border border-status-bad/30 bg-status-bad/10 px-4 py-2 text-sm text-status-bad"
          }
        >
          {msg.text}
        </p>
      ) : null}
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
            <div className="relative min-w-56 flex-1">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="h-10 min-h-10 rounded-lg border-line bg-surface pl-9 text-sm shadow-2xs"
              />
            </div>
            <Select
              aria-label={t("colDepartment")}
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              wrapperClassName="h-10 min-h-10 w-auto min-w-44"
              className="text-sm"
            >
              <option value="">{t("allDepartments")}</option>
              {departments.map(([id, nameEn]) => (
                <option key={id} value={id}>
                  {nameEn}
                </option>
              ))}
            </Select>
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

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent title={t("addEmployee")} closeLabel={tc("close")}>
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("employeeCode")} required>
                <Input value={empCode} onChange={(e) => setEmpCode(e.target.value)} />
              </Field>
              <Field label={t("colDepartment")} required>
                <Select
                  value={departmentId || options.data?.departments[0]?.id || ""}
                  onChange={(e) => setDepartmentId(e.target.value)}
                >
                  {(options.data?.departments ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name_en}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label={t("colEmployee")} required>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("designation")} required>
                <Input
                  value={designationName}
                  onChange={(e) => setDesignationName(e.target.value)}
                />
              </Field>
              <Field label={t("colLastPay")}>
                <Input type="number" value={lastPay} onChange={(e) => setLastPay(e.target.value)} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t("dob")} required>
                <Input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </Field>
              <Field label={t("doj")} required>
                <Input
                  type="date"
                  value={dateOfJoining}
                  onChange={(e) => setDateOfJoining(e.target.value)}
                />
              </Field>
              <Field label={t("colRetires")} required>
                <Input
                  type="date"
                  value={expectedRetirementDate}
                  onChange={(e) => setExpectedRetirementDate(e.target.value)}
                />
              </Field>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAdding(false)}>
                {t("cancel")}
              </Button>
              <Button
                loading={busy}
                disabled={
                  !empCode.trim() ||
                  name.trim().length < 2 ||
                  !designationName.trim() ||
                  !dateOfBirth ||
                  !dateOfJoining ||
                  !expectedRetirementDate
                }
                onClick={() => void submitAdd()}
              >
                {t("saveEmployee")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
