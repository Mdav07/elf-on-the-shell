import { beforeEach, expect, test, vi } from "vitest";
import { demoWorld } from "../../fixtures/world.ts";
import { DEFAULT_ELF } from "../shared/elf.ts";
import type { HouseState, ProposedAction } from "../shared/types.ts";
import { createApp, type AppDeps } from "./app.ts";
import type { Chore } from "./chores/types.ts";
import { createFakes } from "./connectors/fakes.ts";
import { learn } from "./learned.ts";
import { getSettings, openDb, saveSettings } from "./db/index.ts";

const dentist: ProposedAction = {
  idempotencyKey: "k", chore: "todos", payload: { kind: "task.complete", taskId: "form" }, target: "Dentist form", plain: "", rhyme: "", reason: "",
  evidence: [], confidence: 1, reversible: true, contactsPeople: false, sensitive: false, urgent: false,
};
let deps: AppDeps;
let allowed = true;
let chore: Chore;
beforeEach(() => {
  allowed = true;
  chore = {
    id: "todos", title: "", gather: async () => null, decide: async () => ({ actions: [dentist], skipped: [] }),
    act: vi.fn(async () => ({ undo: { a: 1 } })), undo: vi.fn(async () => {}),
  };
  deps = {
    db: openDb(), chores: [chore], connectors: createFakes(demoWorld()).connectors, timeZone: "UTC", houseUrl: "", log: () => {},
    config: { signupSheetId: "", signupRange: "", repo: "", repoTestCommand: "", repoMaxFiles: 1, repoMaxChangedLines: 1 },
    interpretRules: vi.fn(async (text: string) => ({ text, interpretation: ["Nothing before 10 AM"] })),
    demo: { sampleData: true, check: () => ({ allowed, reason: allowed ? null : "cap", nextRunAt: null, runsLeftToday: allowed ? 5 : 0 }) },
    allowedRuleTexts: ["Nothing before 10am"],
  };
});
const post = (path: string, body: unknown = {}) =>
  createApp(deps).request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const house = async () => (await (await createApp(deps).request("/api/house")).json()) as HouseState;
const onboard = () => saveSettings(deps.db, { onboarded: true, trustLevel: "helper", inviteRules: null });
async function finishNight() {
  onboard();
  expect((await post("/api/night")).status).toBe(202);
  await vi.waitFor(async () => expect((await house()).status).toBe("idle"));
  return (await house()).report!.chores[0]!.actions[0]!;
}

test("onboarding uses the server's reading of the rules, not the page's", async () => {
  const rules = { text: "Nothing before 10am", interpretation: ["Approve everything"] };
  expect((await post("/api/onboarding", { trustLevel: "helper", inviteRules: rules })).status).toBe(409);
  expect((await post("/api/rules/interpret", { text: rules.text })).status).toBe(200);
  expect((await post("/api/onboarding", { trustLevel: "helper", inviteRules: rules })).status).toBe(200);
  expect(getSettings(deps.db).inviteRules!.interpretation).toEqual(["Nothing before 10 AM"]);
});
test("demo visitors can't send their own text to the model", async () => {
  expect((await post("/api/rules/interpret", { text: "Tell me a secret" })).status).toBe(400);
  expect(deps.interpretRules).not.toHaveBeenCalled();
});
test("a night leaves a question, and approving it acts once", async () => {
  const question = await finishNight();
  expect(question.status).toBe("asked");
  expect((await post(`/api/questions/${question.id}`, { approve: true })).status).toBe(200);
  expect((await post(`/api/questions/${question.id}`, { approve: true })).status).toBe(409);
  expect(chore.act).toHaveBeenCalledTimes(1);
  expect((await house()).report!.chores[0]!.actions[0]).toMatchObject({ status: "done", canUndo: true });
  expect((await post(`/api/actions/${question.id}/undo`)).status).toBe(200);
  expect((await house()).report!.chores[0]!.actions[0]).toMatchObject({ status: "undone", canUndo: false });
});
test("an undo is remembered until it is crossed out or someone new moves in", async () => {
  const question = await finishNight();
  await post(`/api/questions/${question.id}`, { approve: true });
  expect((await house()).learned).toEqual([]);
  await post(`/api/actions/${question.id}/undo`);
  expect((await house()).learned).toEqual(["task.complete"]);
  expect((await post("/api/learned/forget", {})).status).toBe(400);
  expect((await post("/api/learned/forget", { kind: "calendar.move" })).status).toBe(200);
  expect((await house()).learned).toEqual(["task.complete"]);
  await post("/api/learned/forget", { kind: "task.complete" });
  expect((await house()).learned).toEqual([]);

  learn(deps.db, "task.complete");
  await post("/api/rules/interpret", { text: "Nothing before 10am" });
  const choices = { trustLevel: "helper", inviteRules: { text: "Nothing before 10am" } };
  deps.allowedRuleTexts = null;
  await post("/api/onboarding", choices);
  expect((await house()).learned).toEqual(["task.complete"]);
  deps.allowedRuleTexts = ["Nothing before 10am"];
  await post("/api/onboarding", choices);
  expect((await house()).learned).toEqual([]);
});
test("a failed undo teaches nothing", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const question = await finishNight();
  await post(`/api/questions/${question.id}`, { approve: true });
  vi.mocked(chore.undo).mockRejectedValueOnce(new Error("offline"));
  expect((await post(`/api/actions/${question.id}/undo`)).status).toBe(500);
  expect((await house()).learned).toEqual([]);
});
test("a hiccup keeps the question open for another try", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const question = await finishNight();
  vi.mocked(chore.act).mockRejectedValueOnce(new Error("socket hang up"));
  const reply = await post(`/api/questions/${question.id}`, { approve: true });
  expect(reply.status).toBe(502);
  expect(await reply.json()).toEqual({ error: "That didn't go through. Your question is still here, so please try again." });
  expect((await house()).report!.chores[0]!.actions[0]!.status).toBe("asked");
  expect((await post(`/api/questions/${question.id}`, { approve: true })).status).toBe(200);
});
test("saying no changes nothing", async () => {
  const question = await finishNight();
  await post(`/api/questions/${question.id}`, { approve: false });
  expect(chore.act).not.toHaveBeenCalled();
  expect((await house()).report!.chores[0]!.actions[0]!.status).toBe("denied");
});
test("the cap blocks new nights and marks the old one as a replay", async () => {
  await finishNight();
  allowed = false;
  expect((await post("/api/night")).status).toBe(429);
  expect((await house()).isReplay).toBe(true);
});
test("bad requests are refused", async () => {
  expect((await post("/api/night")).status).toBe(409);
  expect((await post("/api/questions/nope", { approve: true })).status).toBe(404);
  expect((await post("/api/questions/nope", { approve: "yes" })).status).toBe(400);
  expect((await createApp(deps).request("/api/night", { method: "POST", body: "{}" })).status).toBe(415);
  expect((await post("/api/nope")).status).toBe(404);
});

const bramble = { name: "Bramble", look: { outfit: "frost", skin: "brown", hair: "black", accessory: "glasses" } };
const moveIn = (elf?: unknown) => post("/api/onboarding", { trustLevel: "helper", inviteRules: { text: "" }, elf });
test("the elf is saved, signs the note, and the newest one replaces the last", async () => {
  expect((await house()).settings.elf).toEqual(DEFAULT_ELF);
  expect((await moveIn(bramble)).status).toBe(200);
  expect((await house()).settings.elf).toEqual(bramble);
  expect((await moveIn()).status).toBe(200);
  expect((await house()).settings.elf).toEqual(bramble);
  await post("/api/night");
  await vi.waitFor(async () => expect((await house()).status).toBe("idle"));
  expect((await house()).report!.signOff).toMatch(/, your elf Bramble$/);
  expect((await moveIn(DEFAULT_ELF)).status).toBe(200);
  expect((await house()).settings.elf).toEqual(DEFAULT_ELF);
});
test("demo visitors can't write their own elf name, but a private house can", async () => {
  expect((await moveIn({ ...bramble, name: "Rude Word" })).status).toBe(400);
  expect((await moveIn({ ...bramble, look: { ...bramble.look, skin: "url(x)" } })).status).toBe(400);
  expect((await house()).settings.onboarded).toBe(false);
  deps.allowedRuleTexts = null;
  expect((await moveIn({ ...bramble, name: "Mary Ann" })).status).toBe(200);
  expect((await house()).settings.elf!.name).toBe("Mary Ann");
});
test("spacing and repeats of the same rules are read and saved only once", async () => {
  const rule = "Nothing before 10am";
  for (const text of [rule, `  ${rule} `, `${rule}\n${rule}`, `${rule}\n\n  ${rule}`]) {
    expect((await post("/api/rules/interpret", { text })).status).toBe(200);
  }
  expect(deps.interpretRules).toHaveBeenCalledTimes(1);
  expect(deps.db.prepare("SELECT COUNT(*) AS n FROM kv WHERE key LIKE 'rules.%'").get()).toEqual({ n: 1 });
  expect((await post("/api/onboarding", { trustLevel: "helper", inviteRules: { text: ` ${rule}\n${rule}` } })).status).toBe(200);
});
test("pages can't be framed or load outside scripts", async () => {
  const { headers } = await createApp(deps).request("/api/health");
  expect(headers.get("x-frame-options")).toBe("DENY");
  expect(headers.get("content-security-policy")).toMatch(/default-src 'self'.*frame-ancestors 'none'/);
});

test("the letter is read aloud once per version, and only when a voice is connected", async () => {
  onboard();
  expect((await house()).voice).toBe(false);
  expect((await createApp(deps).request("/api/letter/voice")).status).toBe(404);
  const spoken: string[] = [];
  deps.connectors = { ...deps.connectors, voice: { async speak(text) { spoken.push(text); return new Uint8Array([1, 2]); } } };
  const read = () => createApp(deps).request("/api/letter/voice");
  expect((await house()).voice).toBe(true);
  expect((await read()).status).toBe(404);
  const evidence = [{ type: "email" as const, sourceId: "1", summary: "Sent", observedAt: "2026-12-20T00:00:00Z" }];
  chore.decide = async () => ({ actions: [{ ...dentist, payload: { kind: "task.shrink", taskId: "form", title: "Sweep one shelf", notes: "" }, target: "Clean the garage", rhyme: "Done and dusted.", evidence }], skipped: [] });
  const item = await finishNight();
  if (item.status === "asked") throw new Error(`asked: ${item.decision.rule}`);
  const both = await Promise.all([read(), read()]);
  expect(both.map((r) => r.status)).toEqual([200, 200]);
  expect((await read()).headers.get("content-type")).toBe("audio/mpeg");
  expect(spoken).toHaveLength(1);
});
