import { randomUUID } from "node:crypto";
import type { ActionStatus, Decision, NightReport, ProposedAction, ReportedAction } from "../../shared/types.ts";
import type { Chore, ChoreContext, UndoRecord } from "../chores/types.ts";
import { ConflictError } from "../connectors/types.ts";
import type { Db, StoredAction } from "../db/index.ts";

interface Row {
  id: string; run_id: string; chore: string; status: string; action: string; decision: string;
  undo: string | null; result_url: string | null; error: string | null;
}
const fromRow = (row: Row): StoredAction => ({
  id: row.id, runId: row.run_id, chore: row.chore as StoredAction["chore"], status: row.status as StoredAction["status"],
  action: JSON.parse(row.action) as ProposedAction, decision: JSON.parse(row.decision) as Decision,
  undo: row.undo ? (JSON.parse(row.undo) as UndoRecord) : null,
  resultUrl: row.result_url ?? undefined, error: row.error ?? undefined,
});

export class ActionStateError extends Error {}

const INITIAL: Record<Decision["verdict"], ActionStatus | "ready"> = { allow: "ready", ask: "asked", suggest: "suggested", deny: "denied" };

/** Saves a decided action. If the same key was saved before, returns that one, so a rerun never repeats an action. */
export function record(db: Db, runId: string, action: ProposedAction, decision: Decision): { stored: StoredAction; isNew: boolean } {
  const result = db.prepare(
    `INSERT INTO actions (id, idempotency_key, run_id, chore, status, action, decision, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(idempotency_key) DO NOTHING`,
  ).run(randomUUID(), action.idempotencyKey, runId, action.chore, INITIAL[decision.verdict],
    JSON.stringify(action), JSON.stringify(decision), new Date().toISOString());
  const row = db.prepare("SELECT * FROM actions WHERE idempotency_key = ?").get(action.idempotencyKey) as unknown as Row;
  return { stored: fromRow(row), isNew: Number(result.changes) === 1 };
}

export function getAction(db: Db, id: string): StoredAction | null {
  const row = db.prepare("SELECT * FROM actions WHERE id = ?").get(id) as unknown as Row | undefined;
  return row ? fromRow(row) : null;
}

/** Moves an action between states only if it is still in `from`, so two clicks can't run it twice. */
function claim(db: Db, id: string, from: string, to: string): boolean {
  return Number(db.prepare("UPDATE actions SET status = ?, updated_at = ? WHERE id = ? AND status = ?")
    .run(to, new Date().toISOString(), id, from).changes) === 1;
}
function finish(db: Db, id: string, status: ActionStatus, fields: { undo?: UndoRecord | null; resultUrl?: string; error?: string } = {}): void {
  db.prepare("UPDATE actions SET status = ?, undo = ?, result_url = COALESCE(?, result_url), error = ?, updated_at = ? WHERE id = ?")
    .run(status, fields.undo ? JSON.stringify(fields.undo) : null, fields.resultUrl ?? null, fields.error ?? null, new Date().toISOString(), id);
}
/** For the server log only: raw errors can hold addresses or replies from outside services. */
export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * True when trying again can't do it twice. Every other action checks how things stand before it writes,
 * but a message may already be on its way even though the reply got lost.
 */
const canRepeat = (action: ProposedAction): boolean => !action.payload.kind.startsWith("message.");

/**
 * Carries out an action the gate allowed ("ready") or the user approved ("asked").
 * An approved action that couldn't get through goes back to "asked", so one hiccup doesn't use up the answer.
 */
export async function execute(db: Db, id: string, from: "ready" | "asked", chore: Chore, ctx: ChoreContext): Promise<StoredAction> {
  const stored = getAction(db, id);
  if (!stored) throw new ActionStateError("That action doesn't exist.");
  if (stored.chore !== chore.id) throw new Error(`Action ${id} belongs to ${stored.chore}`);
  if (!claim(db, id, from, "acting")) throw new ActionStateError("That was already answered.");
  try {
    const result = await chore.act(stored.action, ctx);
    finish(db, id, "done", result);
  } catch (error) {
    console.error(`Action ${id} failed: ${errorText(error)}`);
    // A conflict means the world has moved on. Asking the same question again wouldn't help.
    const hiccup = !(error instanceof ConflictError || error instanceof ActionStateError);
    if (hiccup && !canRepeat(stored.action)) finish(db, id, "failed", { error: "I'm not sure that message was sent. Please check before sending it yourself." });
    else if (hiccup && from === "asked") finish(db, id, "asked", { error: publicError(error) });
    else finish(db, id, "failed", { error: publicError(error) });
  }
  return getAction(db, id)!;
}

export function refuse(db: Db, id: string): void {
  if (!claim(db, id, "asked", "denied")) throw new ActionStateError("That was already answered.");
}

/** Safe to show on the page. */
export const publicError = (error: unknown): string =>
  error instanceof ConflictError || error instanceof ActionStateError ? error.message : "Something got in the way, so I stopped.";

export async function undo(db: Db, id: string, chore: Chore, ctx: ChoreContext): Promise<void> {
  const stored = getAction(db, id);
  if (!stored?.undo) throw new ActionStateError("That can't be undone.");
  if (!claim(db, id, "done", "undoing")) throw new ActionStateError("That was already undone.");
  try {
    await chore.undo(stored.action, stored.undo, ctx);
    finish(db, id, "undone");
  } catch (error) {
    // Keep the undo record: the user may be able to try again.
    finish(db, id, "done", { undo: stored.undo, error: publicError(error) });
    throw error;
  }
}

/** After a crash we can't know whether a half-finished action happened, so say so instead of repeating it. */
export function recoverInterrupted(db: Db): void {
  db.prepare("UPDATE actions SET status = 'failed', error = 'Interrupted. Please check whether this happened.' WHERE status IN ('acting','undoing')").run();
  db.prepare("UPDATE actions SET status = 'failed', error = 'The night stopped before this was done.' WHERE status = 'ready'").run();
}

const VISIBLE: Record<string, ActionStatus> = { ready: "failed", acting: "asked", undoing: "done" };
export function toReported(stored: StoredAction): ReportedAction {
  const status = VISIBLE[stored.status] ?? (stored.status as ActionStatus);
  return {
    id: stored.id, action: stored.action, decision: stored.decision, status,
    canUndo: stored.status === "done" && stored.undo !== null, resultUrl: stored.resultUrl, error: stored.error,
  };
}

/** The saved report with each action's current status, so answers and undos show up. */
export function refreshReport(db: Db, report: NightReport): NightReport {
  return {
    ...report,
    chores: report.chores.map((c) => ({
      ...c, actions: c.actions.map((a) => { const now = getAction(db, a.id); return now ? toReported(now) : a; }),
    })),
  };
}
