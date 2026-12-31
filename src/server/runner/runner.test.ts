import { beforeEach, expect, test, vi } from "vitest";
import { demoWorld } from "../../../fixtures/world.ts";
import type { ChoreId, ProposedAction } from "../../shared/types.ts";
import type { Chore } from "../chores/types.ts";
import { createFakes } from "../connectors/fakes.ts";
import { openDb, saveSettings, type Db } from "../db/index.ts";
import { isRunning, NightBusyError, recoverStaleNight, scheduledNightId, startNight, type RunnerDeps } from "./index.ts";

const propose = (chore: ChoreId, id: string, extra: Partial<ProposedAction> = {}): ProposedAction => ({
  idempotencyKey: `n:${chore}:${id}`, chore, payload: { kind: "task.complete", taskId: id }, target: id, plain: `Mark ${id} as done.`, rhyme: "", reason: "",
  evidence: [{ type: "task", sourceId: id, summary: "Proof", observedAt: "" }], confidence: 0.95, reversible: true, contactsPeople: false, sensitive: false, urgent: false, ...extra,
});
const fakeChore = (id: ChoreId, actions: ProposedAction[] = []): Chore => ({
  id, title: id, gather: vi.fn(async () => null), decide: vi.fn(async () => ({ actions, skipped: [] })),
  act: vi.fn(async () => ({ undo: { ok: true } })), undo: vi.fn(async () => {}),
});
const night = { nightId: "n", trigger: "demo" } as const;

let db: Db;
let fakes: ReturnType<typeof createFakes>;
const deps = (chores: Chore[], extra: Partial<RunnerDeps> = {}): RunnerDeps => ({
  db, chores, connectors: fakes.connectors, timeZone: "UTC", houseUrl: "https://elf.example.com", random: () => 0, log: () => {},
  config: { potluckSheetId: "potluck", potluckRange: "A1:D6", repo: "demo/repo", repoTestCommand: "", repoMaxFiles: 3, repoMaxChangedLines: 50 }, ...extra,
});
beforeEach(() => { db = openDb(); fakes = createFakes(demoWorld()); });

test("runs every chore, does allowed things and holds questions", async () => {
  const a = fakeChore("coroner", [propose("coroner", "laundry"), propose("coroner", "dentist")]);
  const b = fakeChore("crash");
  const report = await startNight(deps([a, b]), night).finished;
  expect(report.chores.map((c) => c.status)).toEqual(["ok", "ok"]);
  expect(report.chores[0]!.actions.map((x) => x.status)).toEqual(["done", "asked"]);
  expect(report.chores[0]!.plain).toBe("I checked your to-dos, and I made 1 change, and I have 1 question for you.");
  expect(a.act).toHaveBeenCalledTimes(1);
  expect(isRunning(db)).toBe(false);
});
test("one failing chore doesn't stop the others", async () => {
  const bad = fakeChore("bouncer");
  bad.gather = async () => { throw new Error("offline"); };
  const report = await startNight(deps([bad, fakeChore("crash")]), night).finished;
  expect(report.chores).toMatchObject([{ status: "failed", error: "Something got in the way, so I stopped.", rhyme: "" }, { status: "ok" }]);
});
test("a chore that hangs is cut off before it can act", async () => {
  const slow = fakeChore("bouncer");
  slow.gather = () => new Promise(() => {});
  const report = await startNight(deps([slow], { choreTimeoutMs: 10 }), night).finished;
  expect(report.chores[0]!.status).toBe("failed");
  expect(slow.act).not.toHaveBeenCalled();
});
test("starting twice at once is refused, and a finished night never repeats", async () => {
  const chore = fakeChore("coroner", [propose("coroner", "laundry")]);
  const first = startNight(deps([chore]), night);
  expect(() => startNight(deps([chore]), night)).toThrow(NightBusyError);
  expect(() => startNight(deps([chore]), { nightId: "other", trigger: "schedule" })).toThrow(NightBusyError);
  const report = await first.finished;
  expect(await startNight(deps([chore]), night).finished).toEqual(report);
  expect(chore.act).toHaveBeenCalledTimes(1);
});
test("a night that crashed can continue without repeating saved actions", async () => {
  const chore = fakeChore("coroner", [propose("coroner", "laundry")]);
  await startNight(deps([chore]), night).finished;
  db.exec("UPDATE runs SET status = 'running', report = NULL, started_at = '2000-01-01T00:00:00Z'");
  recoverStaleNight(db, new Date());
  expect(isRunning(db)).toBe(false);
  const report = await startNight(deps([chore]), night).finished;
  expect(report.chores[0]!.actions[0]!.status).toBe("done");
  expect(chore.act).toHaveBeenCalledTimes(1);
});
test("Watch changes nothing", async () => {
  saveSettings(db, { onboarded: true, trustLevel: "watch", bouncerRules: null });
  const chore = fakeChore("coroner", [propose("coroner", "laundry")]);
  const report = await startNight(deps([chore]), night).finished;
  expect(report.chores[0]!.actions[0]!.status).toBe("suggested");
  expect(chore.act).not.toHaveBeenCalled();
});
test("urgent questions go to Discord", async () => {
  await startNight(deps([fakeChore("coroner", [propose("coroner", "dentist", { urgent: true }), propose("coroner", "tax")])]), night).finished;
  expect(fakes.world.discord).toHaveLength(1);
});
test("the elf hides somewhere new and pulls a new prank each night", async () => {
  const one = await startNight(deps([]), night).finished;
  const two = await startNight(deps([]), { nightId: "n2", trigger: "demo" }).finished;
  expect(two.hidingSpot).not.toBe(one.hidingSpot);
  expect(two.prank.id).not.toBe(one.prank.id);
});
test("the scheduled night uses the local date", () => {
  expect(scheduledNightId(new Date("2027-01-01T06:00:00Z"), "America/Los_Angeles")).toBe("night-2026-12-31");
});
