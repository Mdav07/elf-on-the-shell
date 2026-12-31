import type { ChoreId, ChorePlan, ProposedAction } from "../../shared/types.ts";
import type { Connectors } from "../connectors/types.ts";
import type { Settings } from "../../shared/types.ts";

export interface ChoreConfig {
  potluckSheetId: string;
  potluckRange: string;
  /** The only repo the Repo Fixer may touch, as owner/name. */
  repo: string;
  repoTestCommand: string;
  repoMaxFiles: number;
  repoMaxChangedLines: number;
}

export interface ChoreContext {
  runId: string;
  nightId: string;
  /** Use instead of Date.now(). */
  now: () => Date;
  timeZone: string;
  settings: Settings;
  config: ChoreConfig;
  connectors: Connectors;
}

/** Plain JSON, saved in the database so undo works after a restart. */
export type UndoRecord = { [key: string]: unknown };
export interface ActResult { undo: UndoRecord | null; resultUrl?: string }

export interface Chore<G = unknown> {
  id: ChoreId;
  title: string;
  /** Reads only. */
  gather(ctx: ChoreContext): Promise<G>;
  /** Decides only: no writes. */
  decide(gathered: G, ctx: ChoreContext): Promise<ChorePlan>;
  /** Called only after the gate allows the action or the user approves it. */
  act(action: ProposedAction, ctx: ChoreContext): Promise<ActResult>;
  /** Restores the earlier state. Throws ConflictError if the item changed since. */
  undo(action: ProposedAction, record: UndoRecord, ctx: ChoreContext): Promise<void>;
}
