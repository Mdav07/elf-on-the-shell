/** Shared contracts. Change only with a team post: every task builds on these. */
import type { ElfProfile } from "./elf.ts";

export const CHORE_IDS = ["invites", "todos", "reminders", "calendar", "code", "signups"] as const;
/** Internal only: never show these IDs or the chore names to people. It is all just the elf. */
export type ChoreId = (typeof CHORE_IDS)[number];

export const TRUST_LEVELS = ["watch", "helper", "trusted"] as const;
export type TrustLevel = (typeof TRUST_LEVELS)[number];

export const HIDING_SPOTS = [
  "bookshelf", "fireplace", "christmas-tree", "lamp", "stocking", "cookie-jar", "window", "gift-pile",
] as const;
export type HidingSpot = (typeof HIDING_SPOTS)[number];

/** Harmless, and only ever in the elf's own cartoon house. Never real user data. */
export const PRANKS = [
  "stolen-cookie", "hat-on-lamp", "tangled-lights", "snowman-in-fridge", "upside-down-stocking",
] as const;
export type PrankId = (typeof PRANKS)[number];

export interface Evidence {
  type: "email" | "file" | "event" | "task" | "sheet" | "issue" | "test-run" | "rule";
  sourceId: string;
  url?: string;
  summary: string;
  observedAt: string;
}

/** Everything a chore can ask to do. The gate treats any kind it does not know as "ask". */
export type ActionPayload =
  | { kind: "sheet.suggest"; sheetId: string; cells: CellWrite[] }
  | { kind: "calendar.admit"; eventId: string }
  | { kind: "calendar.decline"; eventId: string; templateId: "event-decline" }
  | { kind: "calendar.move"; eventId: string; etag: string; start: string; end: string }
  | { kind: "task.complete"; taskId: string }
  | { kind: "task.shrink"; taskId: string; title: string; notes: string }
  | { kind: "task.add"; title: string; notes: string; due: string }
  | { kind: "message.template"; templateId: "signup-nudge"; to: string; params: Record<string, string> }
  | { kind: "message.freeform"; to: string; text: string; subject?: string }
  | { kind: "repo.open-pr"; repo: string; branch: string; title: string; body: string; files: FileChange[] };
export type ActionKind = ActionPayload["kind"];

export interface CellWrite { range: string; value: string }
export interface FileChange { path: string; content: string }

export interface AskReason {
  code: "rules-conflict" | "no-rule" | "unknown-sender" | "others-involved" | "partial-evidence" | "too-large" | "tests-failed" | "other";
  detail: string;
}

export interface ProposedAction {
  /** Same target and intent on the same night must give the same key, so reruns never repeat an action. */
  idempotencyKey: string;
  chore: ChoreId;
  payload: ActionPayload;
  /** What the action applies to, in plain words: "Dentist, Fri 3 PM". */
  target: string;
  /** One plain sentence saying exactly what will happen. No jokes. */
  plain: string;
  /** A short Christmassy rhyme for the elf to say. */
  rhyme: string;
  reason: string;
  evidence: Evidence[];
  /** 0 to 1. */
  confidence: number;
  reversible: boolean;
  /** True if another person would see or receive something. */
  contactsPeople: boolean;
  sensitive: boolean;
  /** True if it matters before the morning run ends. */
  urgent: boolean;
  /** Set when the chore itself wants permission. The gate always honors it. */
  ask?: AskReason;
}

export interface SkippedItem { target: string; reason: string; /** Where the real thing lives, if it has a web address. */ url?: string }
export interface ChorePlan { actions: ProposedAction[]; skipped: SkippedItem[] }

export type Verdict = "allow" | "ask" | "suggest" | "deny";
export interface Decision {
  verdict: Verdict;
  /** Name of the gate rule that decided. */
  rule: string;
  /** Plain explanation for the card or note. */
  explanation: string;
}

export type ActionStatus = "done" | "asked" | "suggested" | "denied" | "failed" | "undone";

export interface ReportedAction {
  id: string;
  action: ProposedAction;
  decision: Decision;
  status: ActionStatus;
  canUndo: boolean;
  resultUrl?: string;
  error?: string;
}

export interface ChoreReport {
  chore: ChoreId;
  status: "ok" | "failed";
  plain: string;
  rhyme: string;
  actions: ReportedAction[];
  skipped: SkippedItem[];
  error?: string;
}

export interface NightReport {
  runId: string;
  nightId: string;
  trigger: "schedule" | "demo";
  trustLevel: TrustLevel;
  startedAt: string;
  finishedAt: string;
  hidingSpot: HidingSpot;
  prank: { id: PrankId; plain: string; rhyme: string };
  greeting: string;
  signOff: string;
  chores: ChoreReport[];
}

export interface InviteRules {
  text: string;
  /** How the elf understood the text, one rule per line. */
  interpretation: string[];
  confirmedAt?: string;
}

export interface Settings {
  onboarded: boolean;
  trustLevel: TrustLevel;
  inviteRules: InviteRules | null;
  /** The server always fills this in. If it is missing, use DEFAULT_ELF. */
  elf?: ElfProfile;
}

/** GET /api/house */
export interface HouseState {
  status: "idle" | "running" | "failed";
  settings: Settings;
  /** Latest finished night, or null before the first one. */
  report: NightReport | null;
  /** True when the report is an old night shown because the demo hit its cap. */
  isReplay: boolean;
  currentChore: ChoreId | null;
  /** Kinds of change the elf asks about first, because one was undone. */
  learned: ActionKind[];
  /** True when the elf can read its letter aloud. */
  voice?: boolean;
  demo: {
    nextRunAt: string | null;
    runsLeftToday: number;
    /** True when calendar, sheet, to-dos and mail are sample data kept in the house, not live accounts. Always say so on the page. */
    sampleData: boolean;
  };
}
