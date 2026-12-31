import { vi } from "vitest";
import { demoWorld } from "../../fixtures/world.ts";
import { RULE_PRESETS } from "../shared/rule-presets.ts";
import type { HouseState, ReportedAction, TrustLevel } from "../shared/types.ts";
import { createApp, type AppDeps } from "../server/app.ts";
import { invites, interpretRules } from "../server/chores/invites/index.ts";
import { todos } from "../server/chores/todos/index.ts";
import { calendarClashes } from "../server/chores/calendar/index.ts";
import { signups } from "../server/chores/signups/index.ts";
import { codeFixes } from "../server/chores/code/index.ts";
import type { Chore } from "../server/chores/types.ts";
import { createFakes, type FakeWorld, type ModelScript } from "../server/connectors/fakes.ts";
import { openDb } from "../server/db/index.ts";

export const NOW = new Date("2026-12-31T08:00:00Z");
export const CHORES = [signups, invites, todos, calendarClashes, codeFixes] as Chore[];

/** A sensible judge: only the housing form is done, and only the essay is big. */
export const judge = ({ untrusted }: { untrusted?: Record<string, string> }) => {
  const { title } = JSON.parse(untrusted!.todo!) as { title: string };
  const none = { verdict: "not-done", evidenceKey: null, quote: null, confidence: 0.9, firstStep: null, sensitive: false };
  if (title.startsWith("Send housing form")) return { ...none, verdict: "done", evidenceKey: untrusted!.evidence!.includes("email:m1") ? "email:m1" : "email:form-sent", quote: "the signed housing form is attached" };
  if (title.includes("essay")) return { ...none, firstStep: "Write one sentence about the topic" };
  return none;
};

export const typoFix = { fix: {
  kind: "typo", summary: "Fixed the spelling of Welcome in the README.", confidence: 0.95,
  edits: [{ path: "README.md", find: "Wecome to Snow Counter", replace: "Welcome to Snow Counter" }],
} };

export interface HouseOptions { seed?: FakeWorld;  change?: (world: FakeWorld) => void; model?: ModelScript; deps?: Partial<AppDeps> }

/** The whole server on in-memory accounts, driven only through its HTTP API. */
export function openHouse({ seed: given, change, model, deps: extra }: HouseOptions = {}) {
  const seed = given ?? demoWorld();
  if (!given) for (const to of ["robotics@example.com", "mixer@example.com"]) {
    seed.emails.push({ id: `hi-${to}`, from: seed.myEmail, to, date: "2026-11-01T09:00:00Z", subject: "Hello", body: "Nice to meet you.", url: "https://mail.example.com/hi" });
  }
  change?.(seed);
  const fakes = createFakes(seed, { now: () => NOW, model: { "todos.judge": judge, "repo-fix": typoFix, ...model } });
  const logs: string[] = [];
  let ticks = 0;
  const now = () => new Date(NOW.getTime() + ticks++);
  const deps: AppDeps = {
    db: openDb(), chores: CHORES, connectors: fakes.connectors, timeZone: "UTC", houseUrl: "https://elf.example.com", now, random: () => 0,
    log: (m) => logs.push(m),
    config: { signupSheetId: "signups", signupRange: "A1:E20", repo: "demo/repo", repoTestCommand: "npm test", repoMaxFiles: 3, repoMaxChangedLines: 50 },
    interpretRules: (text) => interpretRules(text, fakes.connectors.model),
    demo: { check: () => ({ allowed: true, reason: null, nextRunAt: null, runsLeftToday: 5 }), sampleData: true },
    allowedRuleTexts: null, ...extra,
  };
  let app = createApp(deps);
  const post = (path: string, body: unknown = {}) =>
    app.request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const house = async () => (await (await app.request("/api/house")).json()) as HouseState;

  return {
    ...fakes, deps, logs, post, house,
    restart() { app = createApp(deps); },
    async moveIn(trustLevel: TrustLevel = "helper", rules: string[] = [RULE_PRESETS[0].text, RULE_PRESETS[1].text]) {
      const text = rules.join("\n");
      if (text && (await post("/api/rules/interpret", { text })).status !== 200) throw new Error("Rules were refused");
      const response = await post("/api/onboarding", { trustLevel, inviteRules: { text, interpretation: [] } });
      if (response.status !== 200) throw new Error(`Onboarding failed: ${await response.text()}`);
    },
    async sleep() {
      const response = await post("/api/night");
      if (response.status !== 202) throw new Error(`Night refused: ${await response.text()}`);
      await vi.waitFor(async () => { if ((await house()).status === "running") throw new Error("Still running"); });
      return house();
    },
  };
}
export type House = ReturnType<typeof openHouse>;

export const actionsIn = (state: HouseState): ReportedAction[] => state.report!.chores.flatMap((c) => c.actions);
export const byStatus = (state: HouseState, status: ReportedAction["status"]) => actionsIn(state).filter((a) => a.status === status);

/** The person's accounts without version stamps, which change even when a change is undone. */
export const accounts = (world: FakeWorld) => JSON.parse(JSON.stringify(world, (key, value: unknown) =>
  key === "etag" || key === "updated" || key === "branches" || value === "" ? undefined : value)) as unknown;

/** Every string the page could show. Leaves out IDs and other fields meant for code. */
const CODE_FIELDS = new Set(["chore", "currentChore", "id", "runId", "nightId", "idempotencyKey", "sourceId", "kind", "code", "rule", "templateId", "sheetId"]);
export function visibleText(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(visibleText);
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => (CODE_FIELDS.has(k) ? [] : visibleText(v)));
  return [];
}
/** Chore IDs are for the code. People read ordinary words, such as "to-dos". */
export const CHORE_NAMES = /\b(invites|todos)\b/i;
