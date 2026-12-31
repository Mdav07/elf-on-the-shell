import { beforeEach, expect, test, vi } from "vitest";
import type { ProposedAction } from "../../shared/types.ts";
import type { Chore, ChoreContext } from "../chores/types.ts";
import { ConflictError } from "../connectors/types.ts";
import { openDb, type Db } from "../db/index.ts";
import { ActionStateError, execute, getAction, record, recoverInterrupted, refuse, undo } from "./log.ts";

const action: ProposedAction = {
  idempotencyKey: "n1:coroner:t", chore: "coroner", payload: { kind: "task.complete", taskId: "t" }, target: "Laundry", plain: "", rhyme: "",
  reason: "", evidence: [], confidence: 1, reversible: true, contactsPeople: false, sensitive: false, urgent: false,
};
const allow = { verdict: "allow", rule: "reversible", explanation: "" } as const;
const asking = { verdict: "ask", rule: "sensitive", explanation: "" } as const;
const ctx = {} as ChoreContext;
let db: Db;
let chore: Chore;
beforeEach(() => {
  db = openDb();
  db.exec("INSERT INTO runs (id, night_id, trigger, status, started_at) VALUES ('r', 'n1', 'demo', 'done', '')");
  chore = { id: "coroner", title: "", gather: vi.fn(), decide: vi.fn(), act: vi.fn(async () => ({ undo: { was: "open" } })), undo: vi.fn(async () => {}) };
});

test("recording the same action again returns the first one", () => {
  const first = record(db, "r", action, allow);
  const second = record(db, "r", action, allow);
  expect([first.isNew, second.isNew]).toEqual([true, false]);
  expect(second.stored.id).toBe(first.stored.id);
});
test("approving twice at once acts once", async () => {
  const { stored } = record(db, "r", action, asking);
  const results = await Promise.allSettled([1, 2].map(() => execute(db, stored.id, "asked", chore, ctx)));
  expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(chore.act).toHaveBeenCalledTimes(1);
});
test("a refused action can never run", async () => {
  const { stored } = record(db, "r", action, asking);
  refuse(db, stored.id);
  await expect(execute(db, stored.id, "asked", chore, ctx)).rejects.toThrow(ActionStateError);
  expect(chore.act).not.toHaveBeenCalled();
});
test("undo passes back the saved state, once", async () => {
  const { stored } = record(db, "r", action, allow);
  await execute(db, stored.id, "ready", chore, ctx);
  await undo(db, stored.id, chore, ctx);
  expect(chore.undo).toHaveBeenCalledWith(action, { was: "open" }, ctx);
  expect(getAction(db, stored.id)!.status).toBe("undone");
  await expect(undo(db, stored.id, chore, ctx)).rejects.toThrow(ActionStateError);
});
test("a failed undo can be tried again", async () => {
  const { stored } = record(db, "r", action, allow);
  await execute(db, stored.id, "ready", chore, ctx);
  chore.undo = vi.fn().mockRejectedValueOnce(new Error("It changed since")).mockResolvedValue(undefined);
  await expect(undo(db, stored.id, chore, ctx)).rejects.toThrow("It changed since");
  await undo(db, stored.id, chore, ctx);
  expect(getAction(db, stored.id)!.status).toBe("undone");
});
test("an interrupted action is reported, not repeated", () => {
  const { stored } = record(db, "r", action, allow);
  db.prepare("UPDATE actions SET status = 'acting' WHERE id = ?").run(stored.id);
  recoverInterrupted(db);
  expect(getAction(db, stored.id)).toMatchObject({ status: "failed", error: expect.stringContaining("Interrupted") });
});

test("an approved action that couldn't get through can be approved again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(chore.act).mockRejectedValueOnce(new Error("socket hang up"));
  const { stored } = record(db, "r", action, asking);
  expect(await execute(db, stored.id, "asked", chore, ctx)).toMatchObject({ status: "asked", error: "Something got in the way, so I stopped." });
  expect(await execute(db, stored.id, "asked", chore, ctx)).toMatchObject({ status: "done", error: undefined });
  expect(chore.act).toHaveBeenCalledTimes(2);
});
test("a message that may have gone out is never offered again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(chore.act).mockRejectedValue(new Error("timeout"));
  const mail: ProposedAction = { ...action, payload: { kind: "message.freeform", to: "a@example.com", text: "Hi" } };
  const { stored } = record(db, "r", mail, asking);
  expect(await execute(db, stored.id, "asked", chore, ctx)).toMatchObject({ status: "failed", error: expect.stringContaining("not sure that message was sent") });
  await expect(execute(db, stored.id, "asked", chore, ctx)).rejects.toThrow(ActionStateError);
});
test("a conflict, or a failure nobody approved, stays failed", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(chore.act).mockRejectedValueOnce(new ConflictError("That event changed")).mockRejectedValueOnce(new Error("offline"));
  const asked = record(db, "r", action, asking).stored;
  expect(await execute(db, asked.id, "asked", chore, ctx)).toMatchObject({ status: "failed", error: "That event changed" });
  const allowed = record(db, "r", { ...action, idempotencyKey: "n1:coroner:u" }, allow).stored;
  expect(await execute(db, allowed.id, "ready", chore, ctx)).toMatchObject({ status: "failed" });
});
