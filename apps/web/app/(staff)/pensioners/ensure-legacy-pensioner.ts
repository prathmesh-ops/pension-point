import type { EnsureLegacyPensionerResult } from "@pp/shared";
import { call } from "../../../lib/use-api";

/** Inserts one LEGACY/* row from demo-legacy.json when missing; returns the register id. */
export async function ensureLegacyPensioner(pensionerNo: string): Promise<EnsureLegacyPensionerResult> {
  const r = await call<EnsureLegacyPensionerResult>("/demo/ensure-legacy-pensioner", {
    method: "POST",
    body: { pensionerNo },
  });
  if (!r.ok) {
    const body = r.body as { code?: string; message?: string };
    throw new Error(body?.message ?? body?.code ?? "ensure failed");
  }
  return r.body!;
}