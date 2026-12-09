import { readFileSync } from "node:fs";
import { join } from "node:path";
import { demoOperationsSeedSchema, type DemoOperationsSeed } from "@pp/shared";

/** Repo-root seed file (synthetic names only, CLAUDE.md §7). */
const SEED_PATH = join(
  __dirname,
  "..",
  "..",
  "..",
  "..",
  "seed",
  "operations",
  "demo-operations.json",
);

function loadOperationsSeed(): DemoOperationsSeed {
  const raw = JSON.parse(readFileSync(SEED_PATH, "utf8")) as unknown;
  return demoOperationsSeedSchema.parse(raw);
}

export const DEMO_OPERATIONS: DemoOperationsSeed = loadOperationsSeed();
