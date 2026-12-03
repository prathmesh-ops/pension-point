import { readFileSync } from "node:fs";
import { join } from "node:path";
import { demoLegacyPensionersFileSchema, type DemoLegacyPensioner } from "@pp/shared";

/** Repo-root seed file (synthetic names only, CLAUDE.md §7). */
const SEED_PATH = join(__dirname, "..", "..", "..", "..", "seed", "pensioners", "demo-legacy.json");

function loadCatalog(): DemoLegacyPensioner[] {
  const raw = JSON.parse(readFileSync(SEED_PATH, "utf8")) as unknown;
  return demoLegacyPensionersFileSchema.parse(raw).pensioners;
}

export const DEMO_LEGACY_PENSIONERS: DemoLegacyPensioner[] = loadCatalog();
export const DEMO_LEGACY_PENSIONER_COUNT = DEMO_LEGACY_PENSIONERS.length;