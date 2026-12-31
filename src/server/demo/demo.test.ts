import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createFakes } from "../connectors/fakes.ts";
import { ConflictError, NotFoundError } from "../connectors/types.ts";
import { openDb, type Db } from "../db/index.ts";
import { createDemo, createSampleHouse, SAMPLE_SHEET, samplePages, sampleWorld } from "./index.ts";
import { localDate, SAMPLE_WEEKS, zonedTime } from "./world.ts";

const TZ = "America/Chicago";
const NOW = "2027-01-02T04:00:00Z"; // Jan 1, 10 PM in Chicago
const at = (iso: string) => () => new Date(iso);
const addRun = (db: Db, id: string, started: string, { trigger = "demo", status = "done", finished = started as string | null } = {}) =>
  db.prepare("INSERT INTO runs (id, night_id, trigger, status, started_at, finished_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, id, trigger, status, started, finished);
const addAction = (db: Db, id: string, runId: string, status: string, chore = "todos", payload: object = {}) =>
  db.prepare(`INSERT INTO actions (id, idempotency_key, run_id, chore, status, action, decision, undo, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, '{}', '{}', '')`).run(id, id, runId, chore, status, JSON.stringify({ payload }));
const actionRow = (db: Db, id: string) => db.prepare("SELECT status, undo FROM actions WHERE id = ?").get(id);
afterEach(() => { vi.restoreAllMocks(); });

describe("limits", () => {
  const limits = { cooldownMinutes: 5, dailyCap: 2 };
  const demo = (db: Db, now = NOW) => createDemo({ db, house: { reset: async () => {} }, limits, now: at(now) });

  test("a new house is ready", () => {
    expect(demo(openDb()).check()).toEqual({ allowed: true, reason: null, nextRunAt: null, runsLeftToday: 2 });
  });
  test("rests after a night, counted from when it finished", () => {
    const db = openDb();
    addRun(db, "a", "2027-01-02T03:50:00Z", { finished: "2027-01-02T03:56:00Z" });
    expect(demo(db).check()).toEqual({ allowed: false, reason: "cooldown", nextRunAt: "2027-01-02T04:01:00.000Z", runsLeftToday: 1 });
    expect(demo(db, "2027-01-02T04:01:00Z").check().allowed).toBe(true);
  });
  test("stops at the cap, failed nights included, until the next day", () => {
    const db = openDb();
    addRun(db, "a", "2027-01-02T01:00:00Z", { status: "failed" });
    addRun(db, "b", "2027-01-02T02:00:00Z");
    expect(demo(db).check()).toEqual({ allowed: false, reason: "cap", nextRunAt: "2027-01-03T00:00:00.000Z", runsLeftToday: 0 });
    expect(demo(db).isReplay()).toBe(true);
    expect(demo(db, "2027-01-03T00:00:00Z").check()).toMatchObject({ allowed: true, runsLeftToday: 2 });
  });
  test("scheduled nights and yesterday's nights don't count", () => {
    const db = openDb();
    addRun(db, "a", "2027-01-02T03:59:00Z", { trigger: "schedule" });
    addRun(db, "b", "2027-01-01T23:00:00Z");
    expect(demo(db).check()).toMatchObject({ allowed: true, runsLeftToday: 2 });
  });
});

describe("reset", () => {
  test("restores the house and retires old questions and undos", async () => {
    const db = openDb();
    const house = createSampleHouse(db, { timeZone: TZ, now: at(NOW) });
    const before = house.world();
    await house.connectors.tasks.complete("form");
    await house.connectors.mail.send({ to: "ivy@example.com", subject: "Hi", body: "" });
    addRun(db, "old", NOW);
    addRun(db, "new", NOW, { status: "running", finished: null });
    addAction(db, "q", "old", "asked");
    addAction(db, "d", "old", "done");
    await createDemo({ db, house }).reset("new");
    expect(house.world()).toEqual(before);
    expect(actionRow(db, "q")).toMatchObject({ status: "denied" });
    expect(actionRow(db, "d")).toEqual({ status: "done", undo: null });
  });

  test("each night gets a different week, and then they start over", async () => {
    const house = createSampleHouse(openDb(), { timeZone: TZ, now: at(NOW) });
    const seen: unknown[] = [];
    for (let night = 0; night < SAMPLE_WEEKS; night++) { await house.reset(); seen.push(house.world()); }
    expect(new Set(seen.map((w) => JSON.stringify(w))).size).toBe(SAMPLE_WEEKS);
    await house.reset();
    expect(house.world()).toEqual(seen[0]);
  });

  test("refuses unless the caller holds the running night", async () => {
    const db = openDb();
    const reset = vi.fn(async () => {});
    const demo = createDemo({ db, house: { reset } });
    await expect(demo.reset("mine")).rejects.toThrow(ConflictError);
    addRun(db, "theirs", NOW, { status: "running", finished: null });
    await expect(demo.reset("mine")).rejects.toThrow(ConflictError);
    expect(reset).not.toHaveBeenCalled();
  });

  test("a night that carries on after a crash keeps what it already did", async () => {
    const db = openDb();
    const reset = vi.fn(async () => {});
    const { connectors: { github }, world } = createFakes({ prs: [{ number: 1, branch: "elf/typo", title: "", state: "open", url: "" }] });
    addRun(db, "night", NOW, { trigger: "schedule", status: "running", finished: null });
    addAction(db, "a", "night", "done");
    await createDemo({ db, house: { reset }, github, repo: "holly/snow" }).reset("night");
    expect(reset).not.toHaveBeenCalled();
    expect(world.prs[0]!.state).toBe("open");
    expect(actionRow(db, "a")).toEqual({ status: "done", undo: "{}" });
  });

  test("closes every elf pull request, even unrecorded ones, and one failure doesn't stop the rest or the night", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = openDb();
    const { connectors: { github }, world } = createFakes({
      prs: ["elf/1", "elf/1-2", "person/fix"].map((branch, i) => ({ number: i + 1, branch, title: "", state: "open" as const, url: "" })),
    });
    addRun(db, "new", NOW, { status: "running", finished: null });
    const reset = vi.fn(async () => {});
    const demo = createDemo({ db, house: { reset }, github, repo: "holly/snow" });
    vi.spyOn(github, "closePr").mockRejectedValueOnce(new Error("GitHub is down"));
    await demo.reset("new");
    expect(world.prs.map((p) => p.state)).toEqual(["open", "closed", "open"]);
    await demo.reset("new");
    expect(world.prs.map((p) => p.state)).toEqual(["closed", "closed", "open"]);
    vi.spyOn(github, "listOpenPrs").mockRejectedValueOnce(new Error("GitHub is down"));
    await demo.reset("new");
    expect(reset).toHaveBeenCalledTimes(3);
  });
});

describe("sample house", () => {
  const open = () => { const db = openDb(); return { db, house: createSampleHouse(db, { timeZone: TZ, now: at(NOW) }) }; };

  test("changes survive a restart", async () => {
    const dir = mkdtempSync(join(tmpdir(), "elf-"));
    try {
      const path = join(dir, "elf.db");
      const first = openDb(path);
      await createSampleHouse(first, { timeZone: TZ }).connectors.tasks.update("essay", { title: "Write one line" });
      first.close();
      const second = openDb(path);
      expect((await createSampleHouse(second, { timeZone: TZ }).connectors.tasks.get("essay")).title).toBe("Write one line");
      second.close();
    } finally { rmSync(dir, { recursive: true }); }
  });

  test("moves are guarded, and a refused move changes nothing", async () => {
    const { house: { connectors: { calendar }, world } } = open();
    const { etag } = await calendar.get("study");
    const to = { start: "2027-01-02T23:00:00Z", end: "2027-01-03T00:00:00Z" };
    const moved = await calendar.move("study", to, etag);
    expect(moved.etag).not.toBe(etag);
    const saved = world();
    await expect(calendar.move("study", { start: "x", end: "y" }, etag)).rejects.toThrow(ConflictError);
    expect(world()).toEqual(saved);
  });

  test("answers, sheet notes and changes made at the same time are all kept", async () => {
    const { house: { connectors: c, world } } = open();
    await Promise.all([
      c.calendar.setMyResponse("robotics", "accepted"),
      c.sheets.write("signups", [{ range: "Signup!F4", value: "Try a main" }]),
      c.tasks.complete("form"), c.tasks.complete("wreath"),
    ]);
    expect(world().events.find((e) => e.id === "robotics")!.attendees.find((a) => a.self)!.response).toBe("accepted");
    expect((await c.sheets.read("signups", SAMPLE_SHEET.signupRange))[3]).toEqual(["Robin", "Fudge brownies", "Dessert", "robin@example.com", "Family recipe!", "Try a main"]);
    expect(world().tasks.filter((t) => t.status === "completed").map((t) => t.id)).toEqual(["form", "wreath"]);
  });

  test("missing things are reported and searches work", async () => {
    const { house: { connectors: c } } = open();
    await expect(c.tasks.get("nope")).rejects.toThrow(NotFoundError);
    await expect(c.calendar.setMyResponse("study", "accepted")).rejects.toThrow(NotFoundError);
    await expect(c.sheets.read("toString", "A1:B2")).rejects.toThrow(NotFoundError);
    expect((await c.evidence.searchEmail("housing")).map((m) => m.id)).toEqual(["form-sent"]);
    expect((await c.evidence.searchFiles("essay")).map((f) => f.id)).toEqual(["outline"]);
  });
});

describe("sample dates", () => {
  test("tomorrow is tomorrow on Holly's own clock", () => {
    const study = sampleWorld(new Date(NOW), TZ).events.find((e) => e.id === "study")!;
    expect(study.start).toBe("2027-01-02T21:00:00.000Z"); // Jan 2, 3 PM in Chicago
    expect(sampleWorld(new Date("2027-06-10T12:00:00Z"), TZ).events.find((e) => e.id === "study")!.start).toBe("2027-06-11T20:00:00.000Z");
  });
  test("handles clock changes and month ends", () => {
    expect(zonedTime("2027-03-14", "06:30", TZ).toISOString()).toBe("2027-03-14T11:30:00.000Z");
    expect(zonedTime("2027-03-13", "06:30", TZ).toISOString()).toBe("2027-03-13T12:30:00.000Z");
    expect(localDate(new Date("2027-02-28T18:00:00Z"), TZ, 1)).toBe("2027-03-01");
  });
  test("every email came before tonight, and proof came after its to-do last changed", () => {
    const w = sampleWorld(new Date(NOW), TZ);
    expect(w.emails.every((m) => m.date < NOW)).toBe(true);
    const task = (id: string) => w.tasks.find((t) => t.id === id)!.updated;
    const mail = (id: string) => w.emails.find((m) => m.id === id)!.date;
    expect(mail("form-sent") > task("form") && mail("wreath-order") > task("wreath")).toBe(true);
  });
});

test("sample pages are labeled, escaped, and cover every link", async () => {
  const db = openDb();
  const house = createSampleHouse(db, { timeZone: TZ, now: at(NOW) });
  const pages = samplePages(house, TZ);
  const w = house.world();
  for (const { url } of [...w.events, ...w.tasks, ...w.emails, ...w.files]) {
    const response = await pages.request(url.replace("/sample", ""));
    expect(response.status, url).toBe(200);
    expect(await response.text()).toContain("Sample data");
  }
  await house.connectors.tasks.update("essay", { title: "<script>alert(1)</script>" });
  expect(await (await pages.request("/task/essay")).text()).not.toContain("<script>");
  expect((await pages.request("/email/nope")).status).toBe(404);
});
