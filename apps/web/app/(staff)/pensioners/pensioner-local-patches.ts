"use client";

import type { LcSource, LcStatus, PensionerPayStatus } from "@pp/shared";
import { useCallback, useMemo, useState } from "react";
import { tenantCode } from "../../../lib/use-api";

export interface PensionerLocalPatch {
  lcStatus?: LcStatus;
  lcReceivedOn?: string | null;
  lcSource?: LcSource | null;
  payStatus?: PensionerPayStatus;
  lastBillMonth?: string | null;
}

function storageKey(): string {
  return `pp:pensioner-patches:${tenantCode()}`;
}

function loadPatches(): Record<string, PensionerLocalPatch> {
  if (typeof window === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(storageKey());
    return raw ? (JSON.parse(raw) as Record<string, PensionerLocalPatch>) : {};
  } catch {
    return {};
  }
}

function savePatches(patches: Record<string, PensionerLocalPatch>) {
  sessionStorage.setItem(storageKey(), JSON.stringify(patches));
}

export function usePensionerLocalPatches() {
  const [patches, setPatches] = useState<Record<string, PensionerLocalPatch>>(() => loadPatches());

  const applyPatch = useCallback((pensionerNo: string, patch: PensionerLocalPatch) => {
    setPatches((prev) => {
      const next = { ...prev, [pensionerNo]: { ...prev[pensionerNo], ...patch } };
      savePatches(next);
      return next;
    });
  }, []);

  const patchFor = useCallback((pensionerNo: string) => patches[pensionerNo], [patches]);

  return useMemo(() => ({ applyPatch, patchFor, patches }), [applyPatch, patchFor, patches]);
}