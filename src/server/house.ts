import { execFile } from "node:child_process";
import { dirname } from "node:path";
import { promisify } from "node:util";
import type { Hono } from "hono";
import { CUSTOM_RULES, RULE_PRESETS } from "../shared/rule-presets.ts";
import type { AppDeps } from "./app.ts";
import { invites, interpretRules } from "./chores/invites/index.ts";
import { todos } from "./chores/todos/index.ts";
import { calendarClashes } from "./chores/calendar/index.ts";
import { reminders } from "./chores/reminders/index.ts";
import { codeFixes } from "./chores/code/index.ts";
import type { Chore } from "./chores/types.ts";
import { createFakes } from "./connectors/fakes.ts";
import { withLiveConnectors } from "./connectors/live.ts";
import { createTestRunner } from "./connectors/test-runner.ts";
import type { Connectors } from "./connectors/types.ts";
import { openDb } from "./db/index.ts";
import { createDemo, createSampleHouse, DEFAULT_LIMITS, SAMPLE_SHEET, samplePages } from "./demo/index.ts";

const run = promisify(execFile);
/** Sample mail is only written down in the house, so the made-up guests are safe to "email". */
const SAMPLE_GUESTS = ["ivy", "noel", "robin", "star", "jack", "merry"].map((name) => `${name}@example.com`).join(",");

/** A typo in a limit must stop the server, not quietly remove the limit. */
function wholeNumber(text: string | undefined, fallback: number): number {
  if (!text) return fallback;
  if (!/^\d{1,4}$/.test(text)) throw new Error(`Expected a whole number, got "${text}"`);
  return Number(text);
}

export interface House extends AppDeps { pages: Hono; live: string[] }

/** Puts the whole house together. The server and the nightly command both use this. */
export function openHouse(env: NodeJS.ProcessEnv = process.env): House {
  const dbPath = env.DB_PATH ?? "data/elf.db";
  const db = openDb(dbPath);
  const timeZone = env.ELF_TIME_ZONE ?? "America/Chicago";
  const sample = createSampleHouse(db, { timeZone });
  const base: Connectors = {
    ...createFakes().connectors, ...sample.connectors,
    // Without a real test run the elf must not claim that tests passed. This makes it ask instead.
    testRunner: { async run() { throw new Error("There is no test runner here yet"); } },
    discord: { async post() { throw new Error("Discord isn't connected"); } },
  };
  const { connectors, live } = withLiveConnectors(base, { env: { ...env, MAIL_ALLOWED: env.MAIL_ALLOWED || SAMPLE_GUESTS }, repo: env.ELF_REPO ?? "" });
  // Without a live GitHub there is no repo, so a made-up pull request can never look real.
  const repo = live.includes("GitHub") ? env.ELF_REPO ?? "" : "";
  if (repo) connectors.testRunner = createTestRunner({ github: connectors.github, allowedRepo: repo, privateFolders: [dirname(dbPath)] });
  const demo = createDemo({ db, house: sample, repo, github: repo ? connectors.github : undefined, limits: {
    dailyCap: wholeNumber(env.ELF_NIGHTS_PER_DAY, DEFAULT_LIMITS.dailyCap), cooldownMinutes: wholeNumber(env.ELF_REST_MINUTES, DEFAULT_LIMITS.cooldownMinutes),
  } });
  return {
    db, connectors, live, timeZone, pages: samplePages(sample, timeZone),
    // With no repo there is no code to check, so the elf must not say it looked.
    chores: [invites, todos, reminders, calendarClashes, ...(repo ? [codeFixes] : [])] as Chore[],
    config: { ...SAMPLE_SHEET, repo, repoTestCommand: env.ELF_REPO_TEST || "npm test", repoMaxFiles: 3, repoMaxChangedLines: 60 },
    houseUrl: env.HOUSE_URL || "http://localhost:8080",
    interpretRules: (text) => interpretRules(text, connectors.model),
    demo: { sampleData: true, check: demo.check },
    prepare: demo.reset,
    allowedRuleTexts: [...RULE_PRESETS.map((p) => p.text), ...CUSTOM_RULES.keys()],
    keepAwake: env.ELF_ON_SPRITE === "1" ? async () => { await run("sprite-env", ["keep-awake", "--for", "45m"]); } : undefined,
  };
}
