import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { RULE_PRESETS } from "../shared/rule-presets.ts";
import { demoWorld } from "../../fixtures/world.ts";
import type { AppDeps } from "./app.ts";
import { bouncer, interpretRules } from "./chores/bouncer/index.ts";
import { coroner } from "./chores/coroner/index.ts";
import { potluck } from "./chores/potluck/index.ts";
import type { Chore } from "./chores/types.ts";
import { createFakes } from "./connectors/fakes.ts";
import { openDb } from "./db/index.ts";

const run = promisify(execFile);

/** Puts the whole house together. The server and the nightly command both use this. */
export function openHouse(env: NodeJS.ProcessEnv = process.env): AppDeps {
  const db = openDb(env.DB_PATH ?? "data/elf.db");
  // T3 and T16 replace these with real connectors and saved sample data.
  const connectors = createFakes(demoWorld()).connectors;
  return {
    db, connectors,
    chores: [potluck, bouncer, coroner] as Chore[],
    config: {
      potluckSheetId: env.POTLUCK_SHEET_ID ?? "potluck", potluckRange: env.POTLUCK_RANGE ?? "A1:D30",
      repo: env.ELF_REPO ?? "", repoTestCommand: env.ELF_REPO_TEST ?? "npm test", repoMaxFiles: 3, repoMaxChangedLines: 60,
    },
    timeZone: env.ELF_TIME_ZONE ?? "America/Los_Angeles",
    houseUrl: env.HOUSE_URL ?? "http://localhost:8080",
    interpretRules: (text) => interpretRules(text, connectors.model),
    demo: { sampleData: true, check: () => ({ allowed: true, reason: null, nextRunAt: null, runsLeftToday: 1 }) },
    allowedRuleTexts: env.ELF_PRIVATE_HOUSE === "1" ? null : RULE_PRESETS.map((p) => p.text),
    keepAwake: env.ELF_ON_SPRITE === "1" ? async () => { await run("sprite-env", ["keep-awake", "--for", "45m"]); } : undefined,
  };
}
