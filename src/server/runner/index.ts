import { randomUUID } from "node:crypto";
import type { ChoreId, ChoreReport, NightReport, ReportedAction } from "../../shared/types.ts";
import type { Chore, ChoreConfig, ChoreContext } from "../chores/types.ts";
import type { Connectors } from "../connectors/types.ts";
import { getLatestReport, getSettings, getValue, setValue, type Db } from "../db/index.ts";
import { decideAll, isSensitive } from "../gate/index.ts";
import { errorText, execute, publicError, record, recoverInterrupted, toReported } from "../gate/log.ts";
import { learnedKinds } from "../learned.ts";
import { pingUrgent } from "../notify/index.ts";
import { decorate, failedLine, summarize } from "./voice.ts";

export interface RunnerDeps {
  db: Db;
  chores: Chore[];
  connectors: Connectors;
  config: ChoreConfig;
  timeZone: string;
  houseUrl: string;
  now?: () => Date;
  random?: () => number;
  /** Runs once the night is claimed and before any chore, for example to reset the sample house. */
  prepare?: (runId: string) => Promise<void>;
  /** Holds the Sprite awake during the night. */
  keepAwake?: () => Promise<void>;
  /** Limit for each chore's reading and deciding. */
  choreTimeoutMs?: number;
  log?: (message: string) => void;
}

/** A night older than this can't still be running. */
const STALE_MS = 45 * 60_000;
const CURRENT_CHORE = "runner.currentChore";
const RUNNER_PID = "runner.pid";

export class NightBusyError extends Error {}

export const currentChore = (db: Db): ChoreId | null => getValue<ChoreId>(db, CURRENT_CHORE);
export const isRunning = (db: Db): boolean => Boolean(db.prepare("SELECT 1 FROM runs WHERE status = 'running'").get());

export function contextFor(deps: RunnerDeps, run: { runId: string; nightId: string }): ChoreContext {
  return { ...run, now: deps.now ?? (() => new Date()), timeZone: deps.timeZone, settings: getSettings(deps.db), config: deps.config, connectors: deps.connectors };
}

/** Clears a night left behind by a crash or restart. Safe to call at any time. */
export function recoverStaleNight(db: Db, now: Date): void {
  const run = db.prepare("SELECT id, started_at FROM runs WHERE status = 'running'").get() as { id: string; started_at: string } | undefined;
  if (!run) return;
  const pid = getValue<number>(db, RUNNER_PID);
  if (pid !== null && processAlive(pid) && now.getTime() - Date.parse(run.started_at) < STALE_MS) return;
  recoverInterrupted(db);
  db.prepare("UPDATE runs SET status = 'failed', finished_at = ? WHERE id = ?").run(now.toISOString(), run.id);
  setValue(db, CURRENT_CHORE, null);
}
function processAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM"; }
}

/**
 * Claims the night right away, then returns a promise for its report.
 * A night that already finished returns its old report. A failed one continues without repeating saved actions.
 */
export function startNight(deps: RunnerDeps, night: { nightId: string; trigger: NightReport["trigger"] }): { runId: string; finished: Promise<NightReport> } {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());
  recoverStaleNight(db, now());
  const existing = db.prepare("SELECT id, status, report FROM runs WHERE night_id = ?").get(night.nightId) as { id: string; status: string; report: string | null } | undefined;
  if (existing?.status === "done" && existing.report) return { runId: existing.id, finished: Promise.resolve(JSON.parse(existing.report) as NightReport) };

  const runId = existing?.id ?? randomUUID();
  const startedAt = now().toISOString();
  try {
    if (existing) {
      const { changes } = db.prepare("UPDATE runs SET status = 'running', started_at = ?, finished_at = NULL WHERE id = ? AND status = 'failed'").run(startedAt, runId);
      if (Number(changes) !== 1) throw new NightBusyError("The elf is already at work.");
    } else {
      db.prepare("INSERT INTO runs (id, night_id, trigger, status, started_at) VALUES (?, ?, ?, 'running', ?)").run(runId, night.nightId, night.trigger, startedAt);
    }
  } catch (error) {
    if (error instanceof NightBusyError || /UNIQUE/.test(errorText(error))) throw new NightBusyError("The elf is already at work.");
    throw error;
  }
  setValue(db, RUNNER_PID, process.pid);

  const finished = work(deps, { runId, ...night }, startedAt, now).catch((error: unknown) => {
    db.prepare("UPDATE runs SET status = 'failed', finished_at = ? WHERE id = ?").run(now().toISOString(), runId);
    throw error;
  }).finally(() => setValue(db, CURRENT_CHORE, null));
  return { runId, finished };
}

async function work(deps: RunnerDeps, night: { runId: string; nightId: string; trigger: NightReport["trigger"] }, startedAt: string, now: () => Date): Promise<NightReport> {
  const { db, log = console.error } = deps;
  const ctx = contextFor(deps, night);
  await deps.keepAwake?.().catch((error: unknown) => log(`Keep-awake failed: ${errorText(error)}`));
  await deps.prepare?.(night.runId);
  const chores: ChoreReport[] = [];
  for (const chore of deps.chores) {
    setValue(db, CURRENT_CHORE, chore.id);
    const report = await runChore(deps, chore, ctx);
    chores.push(report);
    const pings = await pingUrgent(report.actions, { db, discord: deps.connectors.discord, houseUrl: deps.houseUrl });
    for (const ping of pings.failed) log(`Discord ping failed: ${ping.error}`);
  }
  const report: NightReport = {
    ...night, trustLevel: ctx.settings.trustLevel, startedAt, finishedAt: now().toISOString(),
    ...decorate(getLatestReport(db), deps.random ?? Math.random, getSettings(db).elf.name), chores,
  };
  db.prepare("UPDATE runs SET status = 'done', finished_at = ?, report = ? WHERE id = ?").run(report.finishedAt, JSON.stringify(report), night.runId);
  return report;
}

async function runChore(deps: RunnerDeps, chore: Chore, ctx: ChoreContext): Promise<ChoreReport> {
  const actions: ReportedAction[] = [];
  try {
    const plan = await withTimeout((async () => chore.decide(await chore.gather(ctx), ctx))(), deps.choreTimeoutMs ?? 4 * 60_000);
    if (plan.actions.some((a) => a.chore !== chore.id)) throw new Error(`${chore.id} proposed another chore's action`);
    // No jokes about sensitive things.
    const planned = plan.actions.map((a) => (isSensitive(a) ? { ...a, sensitive: true, rhyme: "" } : a));
    const decisions = decideAll(planned, { trustLevel: ctx.settings.trustLevel, repo: ctx.config.repo, learned: learnedKinds(deps.db) });
    for (const [index, action] of planned.entries()) {
      const decision = decisions[index]!;
      const { stored, isNew } = record(deps.db, ctx.runId, action, decision);
      // An action saved earlier keeps its old decision and is never repeated.
      actions.push(toReported(isNew && decision.verdict === "allow" ? await execute(deps.db, stored.id, "ready", chore, ctx) : stored));
    }
    return { chore: chore.id, status: "ok", ...summarize(chore.id, actions), actions, skipped: plan.skipped };
  } catch (error) {
    (deps.log ?? console.error)(`${chore.id} failed: ${errorText(error)}`);
    return { chore: chore.id, status: "failed", plain: failedLine(chore.id), rhyme: "", actions, skipped: [], error: publicError(error) };
  }
}

/** Only wraps reading and deciding, never acting, so nothing changes after a timeout. */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("This took too long")), ms); })]);
  } finally { clearTimeout(timer); }
}

/** The night's name for the schedule: the local date, so a late catch-up run on the same date does nothing new. */
export const scheduledNightId = (now: Date, timeZone: string): string =>
  `night-${new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)}`;
