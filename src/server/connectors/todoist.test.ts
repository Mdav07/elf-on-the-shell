import { beforeEach, expect, test, vi } from "vitest";
import { createFakes } from "./fakes.ts";
import { withLiveConnectors } from "./live.ts";
import { createTodoist } from "./todoist.ts";
import { ConflictError, NotFoundError } from "./types.ts";

const NOW = new Date("2027-01-02T12:00:00Z");
const T1 = "2027-01-01T10:00:00.123456Z", T2 = "2027-01-02T11:59:00Z";
const raw = (extra: object = {}) => ({ id: "a", content: "Clean the garage", description: "", project_id: "p", checked: false, is_deleted: false, updated_at: T1, due: null, ...extra });
const ok = (data: unknown) => ({ successful: true, error: null, data });
const gone = { successful: false, error: "404 Not Found", data: {} };

function setup(...replies: unknown[]) {
  const calls: { tool: string; body: { connected_account_id: string; version: string; arguments: Record<string, unknown> } }[] = [];
  const tasks = createTodoist({ baseUrl: "http://gw/composio/c1", accountId: "ca_t", now: () => NOW, fetch: async (url, init) => {
    calls.push({ tool: String(url).split("/api/v3.1/tools/execute/TODOIST_")[1]!, body: JSON.parse(String(init?.body)) });
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return Response.json(reply);
  } });
  return { tasks, calls, tools: () => calls.map((c) => c.tool) };
}
beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });

test("reads every page, and leaves out what isn't safe to finish", async () => {
  const { tasks, calls } = setup(
    ok({ projects: [{ id: "p", is_shared: false }], next_cursor: "p2" }), ok({ projects: [{ id: "s", is_shared: true }] }),
    ok({ tasks: [raw({ due: { date: "2027-01-05", is_recurring: false } }), raw({ id: "weekly", due: { date: "2027-01-05", is_recurring: true } }), raw({ id: "shared", project_id: "s" })], next_cursor: "t2" }),
    ok({ tasks: [raw({ id: "parent" }), raw({ id: "child", parent_id: "parent" })], next_cursor: null }),
  );
  const list = await tasks.list();
  expect(list.map((t) => t.id)).toEqual(["a", "child"]);
  expect(list[0]).toEqual({ id: "a", title: "Clean the garage", notes: "", due: "2027-01-05", status: "open", updated: "2027-01-01T10:00:00.123Z", url: "https://app.todoist.com/app/task/a" });
  expect(calls[3]!.body).toMatchObject({ connected_account_id: "ca_t", arguments: { cursor: "t2" } });
});

test("never works from half a list or a reply it can't read", async () => {
  const projects = ok({ projects: [] });
  await expect(setup(projects, ...Array.from({ length: 10 }, () => ok({ tasks: [], next_cursor: "more" }))).tasks.list()).rejects.toThrow(/too much/);
  for (const bad of [ok({}), ok({ tasks: [{ id: "x" }] }), ok({ tasks: [raw({ updated_at: null })] }), { successful: false, error: "rate limit", data: {} }]) {
    await expect(setup(projects, bad).tasks.list()).rejects.toThrow();
  }
});

test.each([
  ["the usual lookup still knows it", [ok(raw({ checked: true, completed_at: T2 }))]],
  ["only the finished list knows it", [gone, ok({ items: [{ id: "z", content: "Other", completed_at: T2 }], next_cursor: "c2" }), ok({ items: [{ id: "a", content: "Clean the garage", completed_at: T2 }] })]],
])("finishes a to-do when %s", async (_, after) => {
  const { tasks, tools } = setup(ok(raw()), ok({}), ...after, ...after);
  const done = await tasks.complete("a");
  expect(done).toMatchObject({ status: "completed", updated: "2027-01-02T11:59:00.000Z" });
  expect(tools().slice(0, 2)).toEqual(["GET_TASK2", "CLOSE_TASK_V1"]);
  // Undo compares these, so reading it twice must give the same time.
  expect((await tasks.get("a")).updated).toBe(done.updated);
});

test("leaves a to-do alone if it repeats or is gone", async () => {
  const repeats = setup(ok(raw({ due: { date: "2027-01-05", is_recurring: true } })));
  await expect(repeats.tasks.complete("a")).rejects.toThrow(ConflictError);
  expect(repeats.tools()).toEqual(["GET_TASK2"]);
  await expect(setup(gone, ok({ items: [] })).tasks.complete("a")).rejects.toThrow(NotFoundError);
  await expect(setup(ok(raw({ is_deleted: true })), ok({ items: [] })).tasks.get("a")).rejects.toThrow(NotFoundError);
});

test("a lost reply counts as done only if the change really happened", async () => {
  const args = { title: "Clear one shelf", notes: "Smaller" };
  const { tasks, calls } = setup(new Error("timed out"), ok(raw({ content: args.title, description: args.notes, updated_at: T2 })));
  expect((await tasks.update("a", args)).title).toBe(args.title);
  expect(calls[0]!.body.arguments).toEqual({ task_id: "a", content: args.title, description: args.notes });
  await expect(setup(new Error("timed out"), ok(raw())).tasks.update("a", args)).rejects.toThrow("timed out");
  await expect(setup(ok({}), ok(raw())).tasks.update("a", args)).rejects.toThrow(/not as expected/);
});

test("reopens a to-do, and never adds or deletes one", async () => {
  const { tasks, tools } = setup(ok({}), ok(raw({ updated_at: T2 })));
  expect((await tasks.reopen("a")).status).toBe("open");
  await expect(tasks.add({ title: "x", notes: "", due: "2027-01-05" })).rejects.toThrow();
  await expect(tasks.remove("a")).rejects.toThrow();
  expect(tools()).toEqual(["REOPEN_TASK2", "GET_TASK2"]);
});

test("Todoist is used only next to a real calendar on a private page", () => {
  const { connectors: base } = createFakes();
  const env = { COMPOSIO_GATEWAY_URL: "http://gw/c1", GOOGLE_CALENDAR_ACCOUNT: "ca_1", TODOIST_ACCOUNT: "ca_t", ELF_PRIVATE: "1" };
  for (const missing of ["COMPOSIO_GATEWAY_URL", "GOOGLE_CALENDAR_ACCOUNT", "ELF_PRIVATE"]) {
    expect(() => withLiveConnectors(base, { env: { ...env, [missing]: "" }, repo: "" })).toThrow();
  }
  expect(withLiveConnectors(base, { env: { ...env, TODOIST_ACCOUNT: "" }, repo: "" }).connectors.tasks).toBe(base.tasks);
  const on = withLiveConnectors(base, { env, repo: "" });
  expect(on.live).toEqual(["Google Calendar", "Todoist"]);
  expect(on.connectors.tasks).not.toBe(base.tasks);
});
