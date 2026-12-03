"use client";

import type { LcSource } from "@pp/shared";
import { Button, Dialog, DialogContent, Field, Input } from "@pp/ui";
import { CalendarDays, FileUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { call, useApiErrorText } from "../../../lib/use-api";
import type { PensionerLocalPatch } from "./pensioner-local-patches";

export const LOCAL_PENSIONER_ID = "__local__";

const DLC_AUDIT_REASON = "Digital life certificate uploaded from staff register";

function providerRefFromFileName(fileName: string): string {
  const safe = fileName.replace(/[^\w.-]/g, "_").slice(0, 80);
  return `DLC-${safe}`;
}

export function usePensionerLcActions(opts: {
  onDone: () => void | Promise<void>;
  onLocalDlc?: (pensionerNo: string, patch: PensionerLocalPatch) => void;
  onLocalHold?: (pensionerNo: string, patch: PensionerLocalPatch) => void;
}) {
  const { onDone, onLocalDlc, onLocalHold } = opts;
  const t = useTranslations("pensioners");
  const ta = useTranslations("admin");
  const te = useTranslations("errors.common");
  const tc = useTranslations("common");
  const err = useApiErrorText();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dlcPensionerId, setDlcPensionerId] = useState<string | null>(null);
  const [localDlcNo, setLocalDlcNo] = useState<string | null>(null);
  const [holdId, setHoldId] = useState<string | null>(null);
  const [localHoldNo, setLocalHoldNo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dlcError, setDlcError] = useState<string | null>(null);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [receivedOn, setReceivedOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [dlcFileName, setDlcFileName] = useState<string | null>(null);
  const [holdReason, setHoldReason] = useState("");
  const [cycleYear, setCycleYear] = useState<number | null>(null);

  const openUploadDlc = (id: string, year: number) => {
    setLocalDlcNo(null);
    setDlcError(null);
    setReceivedOn(new Date().toISOString().slice(0, 10));
    setDlcFileName(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setCycleYear(year);
    setDlcPensionerId(id);
  };

  /** Catalog/demo preview when ensure API is unavailable — updates local state only. */
  const openUploadDlcLocal = (pensionerNo: string, year: number) => {
    setLocalDlcNo(pensionerNo);
    setDlcError(null);
    setReceivedOn(new Date().toISOString().slice(0, 10));
    setDlcFileName(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setCycleYear(year);
    setDlcPensionerId(LOCAL_PENSIONER_ID);
  };

  const openHold = (id: string) => {
    setLocalHoldNo(null);
    setHoldError(null);
    setHoldReason("");
    setHoldId(id);
  };

  const openHoldLocal = (pensionerNo: string) => {
    setLocalHoldNo(pensionerNo);
    setHoldError(null);
    setHoldReason("");
    setHoldId(LOCAL_PENSIONER_ID);
  };

  const onDlcFile = (file: File | null) => {
    setDlcFileName(file?.name ?? null);
    setDlcError(null);
  };

  const submitDlc = async () => {
    if (!dlcPensionerId || !dlcFileName) {
      setDlcError(t("dlcFileRequired"));
      return;
    }
    const providerRef = providerRefFromFileName(dlcFileName);
    if (dlcPensionerId === LOCAL_PENSIONER_ID && localDlcNo) {
      onLocalDlc?.(localDlcNo, {
        lcStatus: "RECEIVED",
        lcReceivedOn: receivedOn,
        lcSource: "PROVIDER",
        payStatus: "ACTIVE",
      });
      setDlcPensionerId(null);
      setLocalDlcNo(null);
      await onDone();
      return;
    }
    setBusy(true);
    setDlcError(null);
    const r = await call(`/pensioners/${dlcPensionerId}/life-certificate`, {
      method: "POST",
      body: {
        source: "PROVIDER" as LcSource,
        receivedOn,
        providerRef,
        reason: DLC_AUDIT_REASON,
      },
    });
    setBusy(false);
    if (!r.ok) {
      setDlcError(err(r.body));
      return;
    }
    setDlcPensionerId(null);
    await onDone();
  };

  const submitHold = async () => {
    if (!holdId || holdReason.trim().length < 5) {
      setHoldError(te("reasonRequired"));
      return;
    }
    if (holdId === LOCAL_PENSIONER_ID && localHoldNo) {
      onLocalHold?.(localHoldNo, { payStatus: "DETACHED" });
      setHoldId(null);
      setLocalHoldNo(null);
      setHoldReason("");
      await onDone();
      return;
    }
    setBusy(true);
    setHoldError(null);
    const r = await call(`/pensioners/${holdId}/detach`, {
      method: "POST",
      body: { reason: holdReason.trim() },
    });
    setBusy(false);
    if (!r.ok) {
      setHoldError(err(r.body));
      return;
    }
    setHoldId(null);
    setHoldReason("");
    await onDone();
  };

  const dialogs = (
    <>
      <Dialog open={Boolean(dlcPensionerId)} onOpenChange={(o) => !o && setDlcPensionerId(null)}>
        <DialogContent
          title={t("uploadDlcTitle")}
          description={
            dlcPensionerId === LOCAL_PENSIONER_ID
              ? t("uploadDlcLocalHint")
              : cycleYear != null
                ? t("uploadDlcIntro", { year: cycleYear })
                : undefined
          }
          closeLabel={tc("close")}
        >
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-ink">
                {t("uploadDlcFile")} <span className="text-status-bad">*</span>
              </span>
              <label className="group flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line bg-surface/60 px-4 py-8 text-center transition hover:border-brand/50 hover:bg-brand/5 focus-within:ring-2 focus-within:ring-brand/30">
                <FileUp
                  aria-hidden
                  className="size-9 text-ink-muted transition group-hover:text-brand"
                />
                <span className="text-sm font-medium text-ink">{t("uploadDlcChooseFile")}</span>
                <span className="max-w-xs text-xs text-ink-muted">{t("dlcFileHint")}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,image/*,application/pdf"
                  className="sr-only"
                  onChange={(e) => onDlcFile(e.target.files?.[0] ?? null)}
                />
              </label>
              {dlcFileName ? (
                <p className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
                  <FileUp aria-hidden className="size-4 shrink-0 text-status-ok" />
                  <span className="min-w-0 truncate font-medium tabular-nums">{dlcFileName}</span>
                </p>
              ) : null}
            </div>
            <Field compact label={t("receivedOn")} required>
              <div className="relative">
                <CalendarDays
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
                />
                <Input
                  type="date"
                  value={receivedOn}
                  className="pl-10"
                  onChange={(e) => setReceivedOn(e.target.value)}
                />
              </div>
            </Field>
            {dlcError ? (
              <p role="alert" className="rounded-md bg-status-bad/10 px-3 py-2 text-sm text-status-bad">
                {dlcError}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setDlcPensionerId(null)} disabled={busy}>
              {tc("close")}
            </Button>
            <Button
              type="button"
              onClick={() => void submitDlc()}
              disabled={busy || !dlcFileName}
              loading={busy}
            >
              {t("confirmUploadDlc")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(holdId)} onOpenChange={(o) => !o && setHoldId(null)}>
        <DialogContent
          title={t("holdTitle")}
          description={holdId === LOCAL_PENSIONER_ID ? t("holdLocalHint") : t("holdIntro")}
          closeLabel={tc("close")}
        >
          <Field compact label={ta("reason")} required hint={ta("reasonHint")}>
            <Input value={holdReason} onChange={(e) => setHoldReason(e.target.value)} />
          </Field>
          {holdError ? (
            <p role="alert" className="text-sm text-status-bad">
              {holdError}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setHoldId(null)} disabled={busy}>
              {tc("close")}
            </Button>
            <Button type="button" variant="danger" onClick={() => void submitHold()} disabled={busy} loading={busy}>
              {t("confirmHold")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );

  return { openUploadDlc, openUploadDlcLocal, openHold, openHoldLocal, dialogs };
}