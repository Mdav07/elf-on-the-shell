import type { ProposedAction } from "../../shared/types.ts";
import { ConflictError, type GitHubClient } from "../connectors/types.ts";
import type { Db } from "../db/index.ts";
import type { DemoHouse } from "./house.ts";

export { createSampleHouse, type DemoHouse, type SampleConnectors, type SampleHouse } from "./house.ts";
export { samplePages } from "./pages.ts";
export { SAMPLE_OWNER, SAMPLE_SHEET, sampleWorld } from "./world.ts";

export interface DemoLimits {
  /** Rest after a night, which is also how long people get to look around before the house can reset. */
  cooldownMinutes: number;
  /** Demo nights per UTC day. */
  dailyCap: number;
}
export const DEFAULT_LIMITS: DemoLimits = { cooldownMinutes: 5, dailyCap: 20 };

export interface DemoCheck { allowed: boolean; reason: "cooldown" | "cap" | null; nextRunAt: string | null; runsLeftToday: number }

const DAY_MS = 86_400_000;

export function createDemo({ db, house, github, repo, limits = DEFAULT_LIMITS, now = () => new Date() }: {
  db: Db; house: DemoHouse; github?: GitHubClient; repo?: string; limits?: DemoLimits; now?: () => Date;
}) {
  /** Failed nights count too, since they also cost money. Doesn't cover a night in progress: that's the run lock's job. */
  function check(): DemoCheck {
    const time = now().getTime();
    const midnight = Math.floor(time / DAY_MS) * DAY_MS;
    const { count } = db.prepare("SELECT COUNT(*) AS count FROM runs WHERE trigger = 'demo' AND started_at >= ?")
      .get(new Date(midnight).toISOString()) as { count: number };
    const { last } = db.prepare("SELECT MAX(COALESCE(finished_at, started_at)) AS last FROM runs WHERE trigger = 'demo' AND status != 'running'")
      .get() as { last: string | null };
    const rested = last ? Date.parse(last) + limits.cooldownMinutes * 60_000 : 0;
    const runsLeftToday = Math.max(0, limits.dailyCap - count);
    if (runsLeftToday === 0) {
      return { allowed: false, reason: "cap", nextRunAt: new Date(Math.max(midnight + DAY_MS, rested)).toISOString(), runsLeftToday };
    }
    if (rested > time) return { allowed: false, reason: "cooldown", nextRunAt: new Date(rested).toISOString(), runsLeftToday };
    return { allowed: true, reason: null, nextRunAt: null, runsLeftToday };
  }

  /** Closes pull requests from earlier nights. A failure is logged and tried again before the next night. */
  async function closeOldPrs(runId: string): Promise<void> {
    if (!github || !repo) return;
    const rows = db.prepare("SELECT id, action FROM actions WHERE run_id != ? AND status = 'done' AND undo IS NOT NULL AND chore = 'repo-fixer'")
      .all(runId) as { id: string; action: string }[];
    for (const row of rows) {
      const { payload } = JSON.parse(row.action) as ProposedAction;
      if (payload.kind !== "repo.open-pr" || payload.repo !== repo) continue;
      try {
        for (const pr of await github.findOpenPrs(repo, payload.branch)) await github.closePr(repo, pr.number);
        db.prepare("UPDATE actions SET undo = NULL WHERE id = ?").run(row.id);
      } catch (error) {
        console.error("Could not close an old demo pull request", error);
      }
    }
  }

  return {
    check,
    /** At the cap the last night stays up, and must be labeled as a replay. */
    isReplay: (): boolean => check().reason === "cap",

    /**
     * Puts the house back to its messy start. Call it once the new night's row is in `runs`: that row is the
     * lock, so nobody else's night can be using the house. Resetting just before a night, not after, leaves
     * the results up to look at and still works if the Sprite went to sleep in between.
     */
    async reset(runId: string): Promise<void> {
      const running = db.prepare("SELECT id FROM runs WHERE status = 'running'").get() as { id: string } | undefined;
      if (running?.id !== runId) throw new ConflictError("Someone else is using the house.");
      await closeOldPrs(runId);
      // Old answers and undos refer to things that are about to be replaced.
      db.prepare("UPDATE actions SET status = 'denied', error = 'The house was reset before this was answered.' WHERE run_id != ? AND status = 'asked'").run(runId);
      db.prepare("UPDATE actions SET undo = NULL WHERE run_id != ? AND chore != 'repo-fixer'").run(runId);
      await house.reset();
    },
  };
}
export type Demo = ReturnType<typeof createDemo>;
