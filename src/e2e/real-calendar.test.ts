import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RULE_PRESETS } from "../shared/rule-presets.ts";
import type { HouseState } from "../shared/types.ts";
import { createApp } from "../server/app.ts";
import { createFakes } from "../server/connectors/fakes.ts";
import type { CalendarEvent } from "../server/connectors/types.ts";
import { openHouse } from "../server/house.ts";
import { byStatus } from "./house.ts";

/** Stands in for the person's real Google Calendar. Everything else is the house exactly as the server opens it. */
const google = vi.hoisted(() => ({ calendar: undefined as unknown, tasks: undefined as unknown }));
vi.mock("../server/connectors/live.ts", async (original) => {
  const real = await original<typeof import("../server/connectors/live.ts")>();
  return {
    withLiveConnectors: (base: Parameters<typeof real.withLiveConnectors>[0], options: Parameters<typeof real.withLiveConnectors>[1]) => {
      const result = real.withLiveConnectors(base, options);
      if (result.live.includes("Todoist")) result.connectors.tasks = google.tasks as typeof result.connectors.tasks;
      if (result.live.includes("Google Calendar")) result.connectors.calendar = google.calendar as typeof result.connectors.calendar;
      return result;
    },
  };
});

const REAL = { COMPOSIO_GATEWAY_URL: "http://gw/composio", GOOGLE_CALENDAR_ACCOUNT: "ca_test", ELF_PRIVATE: "1" };
const DAY = 86_400_000;
const invitation: CalendarEvent = {
  id: "real-1", etag: "1", title: "Robotics build night", description: "", allDay: false, timeZone: "America/Chicago",
  start: new Date(Date.now() + 5 * DAY).toISOString(), end: new Date(Date.now() + 5 * DAY + 3_600_000).toISOString(),
  status: "confirmed", organizer: { email: "coach@example.com", self: false }, attendeesOmitted: false, eventType: "default", transparency: "opaque",
  attendees: [{ email: "me@example.com", self: true, response: "needsAction" }], url: "https://calendar.google.com/event?eid=1",
};
const earlier: CalendarEvent = {
  ...invitation, id: "past", title: "Kickoff", start: new Date(Date.now() - 5 * DAY).toISOString(), end: new Date(Date.now() - 5 * DAY + 3_600_000).toISOString(),
  attendees: [{ email: "me@example.com", self: true, response: "accepted" }],
};
let fakes: ReturnType<typeof createFakes>;
let dir: string;
beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => { throw new Error("No network in tests"); });
  fakes = createFakes({ events: [invitation, earlier] });
  google.calendar = fakes.connectors.calendar;
  google.tasks = fakes.connectors.tasks;
  dir = mkdtempSync(join(tmpdir(), "elf-"));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); rmSync(dir, { recursive: true }); });

function open(env: NodeJS.ProcessEnv = REAL) {
  const house = openHouse({ DB_PATH: ":memory:", ...env });
  const app = createApp(house);
  app.route("/sample", house.pages);
  const post = (path: string, body: unknown = {}) =>
    app.request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const state = async () => (await (await app.request("/api/house")).json()) as HouseState;
  const moveIn = async () => {
    const { text } = RULE_PRESETS[1];
    expect((await post("/api/rules/interpret", { text })).status).toBe(200);
    expect((await post("/api/onboarding", { trustLevel: "trusted", inviteRules: { text } })).status).toBe(200);
  };
  const night = async () => {
    house.db.exec("UPDATE runs SET started_at = '2026-01-01T00:00:00Z', finished_at = '2026-01-01T00:01:00Z'");
    expect((await post("/api/night")).status).toBe(202);
    await vi.waitFor(async () => expect((await state()).status).not.toBe("running"));
    return state();
  };
  return { house, app, post, state, moveIn, night };
}
const answer = () => fakes.world.events.find((e) => e.id === "real-1")!.attendees[0]!.response;

test("only the real calendar is used, and nothing of Holly's is left", async () => {
  const { house, app, moveIn, night } = open();
  expect(house.chores.map((c) => c.id)).toEqual(["invites", "calendar"]);
  const { mail, sheets, tasks, evidence } = house.connectors;
  expect(await evidence.searchEmail("housing")).toEqual([]);
  expect(await evidence.searchFiles("essay")).toEqual([]);
  await expect(tasks.list()).rejects.toThrow(/no to-do list/);
  await expect(sheets.read("signups", "A1")).rejects.toThrow(/no sheet/);
  expect(house.allowedRuleTexts).toBeNull();
  await moveIn();
  const morning = await night();
  expect(morning.demo.sampleData).toBe(false);
  expect(morning.report!.chores.map((c) => c.status)).toEqual(["ok", "ok"]);
  expect(byStatus(morning, "done").map((a) => a.action.target)).toEqual([expect.stringContaining("Robotics build night")]);
  expect(answer()).toBe("accepted");
  expect((await app.request("/sample/event/study")).status).toBe(404);
  await expect(mail.send({ to: "ivy@example.com", subject: "Hi", body: "" })).rejects.toThrow();
  const saved = JSON.stringify(house.db.prepare("SELECT value FROM kv").all()) + JSON.stringify(house.db.prepare("SELECT action FROM actions").all());
  expect(saved).not.toMatch(/holly|ivy@|demo\.world/i);
});

test("mail is refused even to an address on the list", async () => {
  const { house } = open({ ...REAL, MAIL_ALLOWED: "ivy@example.com" });
  await expect(house.connectors.mail.send({ to: "ivy@example.com", subject: "Hi", body: "" })).rejects.toThrow();
});

test("code fixes run only when a repo is connected", () => {
  const { house } = open({ ...REAL, GITHUB_GATEWAY_URL: "http://gw/github", ELF_REPO: "me/mine" });
  expect(house.chores.map((c) => c.id)).toEqual(["invites", "calendar", "code"]);
});

test("later nights and starting over leave the calendar alone, and a real change can still be undone", async () => {
  const { moveIn, night, post } = open();
  await moveIn();
  const [done] = byStatus(await night(), "done");
  const before = structuredClone(fakes.world.events);
  await night();
  await moveIn();
  await night();
  expect(fakes.world.events).toEqual(before);
  expect((await post(`/api/actions/${done!.id}/undo`)).status).toBe(200);
  expect(answer()).toBe("needsAction");
});

test("half a setup stops the server instead of showing sample data", () => {
  expect(() => open({ GOOGLE_CALENDAR_ACCOUNT: "ca_test", ELF_PRIVATE: "1" })).toThrow(/half set up/);
  expect(() => open({ ...REAL, ELF_PRIVATE: "" })).toThrow(/private page/);
  expect(() => open({ TODOIST_ACCOUNT: "ca_todo", COMPOSIO_GATEWAY_URL: "http://gw/composio", ELF_PRIVATE: "1" })).toThrow(/next to your real Google Calendar/);
});

test("real and sample data never share a database", () => {
  const real = { ...REAL, DB_PATH: join(dir, "real.db") }, sample = { DB_PATH: join(dir, "sample.db") };
  open(real).house.db.close();
  open(real).house.db.close();
  open(sample).house.db.close();
  open(sample).house.db.close();
  expect(() => open({ DB_PATH: real.DB_PATH })).toThrow(/real calendar/);
  expect(() => open({ ...REAL, DB_PATH: sample.DB_PATH })).toThrow(/sample data/);
});

test("the public house is unchanged, even with Composio connected", () => {
  const { house } = open({ COMPOSIO_GATEWAY_URL: "http://gw/composio" });
  expect(house.live).toEqual([]);
  expect(house.demo.sampleData).toBe(true);
  expect(house.allowedRuleTexts).not.toBeNull();
  expect(house.chores.map((c) => c.id)).toEqual(["invites", "todos", "reminders", "calendar"]);
  expect(house.connectors.calendar).not.toBe(google.calendar);
});

test("says so when Claude isn't connected and someone types a rule", async () => {
  const { text } = RULE_PRESETS[1];
  const without = open();
  const response = await without.post("/api/rules/interpret", { text: "No plans on Sundays" });
  expect(response.status).toBe(503);
  expect(((await response.json()) as { error: string }).error).toContain("isn't connected");
  expect((await without.post("/api/rules/interpret", { text })).status).toBe(200);

  const failing = open({ ...REAL, CLAUDE_GATEWAY_URL: "http://gw/claude" });
  const failed = await failing.post("/api/rules/interpret", { text: "No plans on Sundays" });
  expect(failed.status).toBe(502);
  expect(((await failed.json()) as { error: string }).error).toContain("try again");
}, 20_000);

test("with Todoist, to-dos join in, and a first step can be undone", async () => {
  const before = { id: "t1", title: "Clean out the entire garage", notes: "Ask Sam", status: "open" as const, updated: "2026-12-01T00:00:00.000Z", url: "https://app.todoist.com/app/task/t1" };
  fakes.world.tasks.splice(0, Infinity, structuredClone(before));
  const { house, moveIn, night, post } = open({ ...REAL, TODOIST_ACCOUNT: "ca_todo" });
  expect(house.live).toEqual(["Google Calendar", "Todoist"]);
  expect(house.chores.map((c) => c.id)).toEqual(["invites", "todos", "calendar"]);
  house.connectors.model = { json: async ({ name, parse }) => {
    if (name !== "todos.judge") throw new Error("Not needed here");
    return parse({ verdict: "not-done", evidenceKey: null, quote: null, confidence: 0.9, firstStep: "Clear one garage shelf", sensitive: false });
  } };
  await moveIn();
  const shrunk = byStatus(await night(), "done").find((a) => a.action.chore === "todos")!;
  expect(fakes.world.tasks[0]).toMatchObject({ title: "Clean out the entire garage (start here: Clear one garage shelf)", notes: "Ask Sam", status: "open" });
  expect((await post(`/api/actions/${shrunk.id}/undo`)).status).toBe(200);
  expect(fakes.world.tasks).toHaveLength(1);
  expect(fakes.world.tasks[0]).toMatchObject({ title: before.title, notes: before.notes });
});
