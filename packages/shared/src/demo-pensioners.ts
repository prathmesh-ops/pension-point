/** Synthetic legacy pensioners for demo / UAT (seed/pensioners/demo-legacy.json). */
import { z } from "zod";
import type { PensionerDetailView } from "./pensioners.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const demoLegacyPensionerSchema = z
  .object({
    pensionerNo: z.string().regex(/^LEGACY\/\d{4}$/),
    name: z.string().min(3).max(120),
    dob: isoDate,
    category: z.enum(["SUPERANNUATION", "FAMILY", "VOLUNTARY", "INVALID"]),
    basic: z.number().positive().max(500_000),
    commencementDate: isoDate,
    bankAccountLast4: z.string().regex(/^[0-9]{4}$/).optional(),
    cvpAmount: z.number().min(0).optional(),
    cvpFrom: isoDate.optional(),
    cvpRestoredFrom: isoDate.optional(),
    /** Pre-set pay status for LC demos (default ACTIVE). */
    payStatus: z.enum(["ACTIVE", "DETACHED"]).optional(),
  })
  .strict();

export const demoLegacyPensionersFileSchema = z
  .object({
    version: z.number().int().min(1),
    pensioners: z.array(demoLegacyPensionerSchema).min(1),
  })
  .strict();

export type DemoLegacyPensioner = z.infer<typeof demoLegacyPensionerSchema>;

export const ensureLegacyPensionerSchema = z
  .object({
    pensionerNo: z.string().regex(/^LEGACY\/\d{4}$/),
  })
  .strict();

export type EnsureLegacyPensionerInput = z.infer<typeof ensureLegacyPensionerSchema>;

export interface EnsureLegacyPensionerResult {
  id: string;
  created: boolean;
}

export interface LegacyPensionerLookupView {
  inRegister: boolean;
  registerId: string | null;
  detail: PensionerDetailView;
}