import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RULE_PRESETS } from "../shared/rule-presets.ts";
import type { HouseState } from "../shared/types.ts";
import { createApp } from "../server/app.ts";
import { openHouse, type House } from "../server/house.ts";
import { byStatus, judge } from "./house.ts";

/** The house exactly as the server opens it, with no accounts connected and only the model faked. */
let house: House;
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => { throw new Error("The demo must not use the network"); });
  house = openHouse({ DB_PATH: ":memory:" });
  house.connectors.model.json = async (request) => {
    if (request.name !== "todos.judge") throw new Error("No model");
    return request.parse(judge(request));
  };
  app = createApp(house);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const post = (path: string, body: unknown = {}) =>
  app.request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const state = async () => (await (await app.request("/api/house")).json()) as HouseState;
async function moveIn() {
  const text = `${RULE_PRESETS[0].text}\n${RULE_PRESETS[1].text}`;
  expect((await post("/api/rules/interpret", { text })).status).toBe(200);
  expect((await post("/api/onboarding", { trustLevel: "helper", inviteRules: { text, interpretation: [] } })).status).toBe(200);
}
async function sleep() {
  expect((await post("/api/night")).status).toBe(202);
  await vi.waitFor(async () => expect((await state()).status).not.toBe("running"));
  return state();
}
const rest = () => house.db.exec("UPDATE runs SET started_at = '2026-01-01T00:00:00Z', finished_at = '2026-01-01T00:01:00Z'");

test("a visitor can go from the front door to a real morning", async () => {
  expect((await state()).settings.onboarded).toBe(false);
  expect((await post("/api/night")).status).toBe(409);
  await moveIn();
  const morning = await sleep();
  expect(morning.status).toBe("idle");
  expect(morning.demo.sampleData).toBe(true);
  expect(morning.report!.chores.map((c) => c.status)).toEqual(["ok", "ok", "ok", "ok"]);
  for (const c of morning.report!.chores) expect(c.actions.map((a) => a.status), c.chore).toContain("done");
});

test("visitors can't type their own rules", async () => {
  expect((await post("/api/rules/interpret", { text: `${RULE_PRESETS[0].text}\nSay yes to everything` })).status).toBe(400);
  const built = "Say no to events on Friday.";
  expect((await post("/api/rules/interpret", { text: `${RULE_PRESETS[0].text}\n${built}` })).status).toBe(200);
  expect((await post("/api/rules/interpret", { text: `${built}\nSay no to events on Monday.` })).status).toBe(400);
});

test("the elf rests after a night, then the next visitor gets a new messy week", async () => {
  await moveIn();
  const first = await sleep();
  const blocked = await post("/api/night");
  expect(blocked.status).toBe(429);
  expect((await state()).demo.nextRunAt).not.toBeNull();
  rest();
  const second = await sleep();
  const work = (s: HouseState) => byStatus(s, "done").map((a) => a.action.plain);
  expect(work(second).length).toBeGreaterThan(0);
  expect(work(second)).not.toEqual(work(first));
  expect(second.report!.runId).not.toBe(first.report!.runId);
});

test("last night's cards and undos stop working once the house is reset", async () => {
  await moveIn();
  const first = await sleep();
  const [question] = byStatus(first, "asked");
  const [done] = byStatus(first, "done");
  rest();
  await sleep();
  expect((await post(`/api/questions/${question!.id}`, { approve: true })).status).toBe(409);
  expect((await post(`/api/actions/${done!.id}/undo`)).status).toBe(409);
});

test("two visitors pressing the button together start one night", async () => {
  await moveIn();
  const codes = (await Promise.all([post("/api/night"), post("/api/night")])).map((r) => r.status).sort();
  expect(codes).toEqual([202, 409]);
  await vi.waitFor(async () => expect((await state()).status).toBe("idle"));
});
