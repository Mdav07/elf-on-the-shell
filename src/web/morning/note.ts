import { emailText } from "../../shared/messages";
import type { ActionKind, ActionPayload, ChoreId, ChoreReport, NightReport, ReportedAction, SkippedItem } from "../../shared/types";

/** The letter is grouped by what changed. Chore IDs stay internal. */
export type Area = "calendar" | "todos" | "party" | "code";
const AREA_OF: Record<ChoreId, Area> = {
  invites: "calendar", calendar: "calendar", todos: "todos", signups: "party", code: "code",
};
export const AREA_TITLES: Record<Area, string> = {
  calendar: "Your calendar", todos: "Your to-dos", party: "The party sheet", code: "Your code",
};
const AREA_ORDER: readonly Area[] = ["calendar", "todos", "party", "code"];

export interface AreaGroup {
  area: Area;
  title: string;
  /** Parts of the night that broke. Always shown in full. */
  failures: { plain: string; error: string }[];
  /** Everything settled. Open questions live on the cards instead. */
  items: ReportedAction[];
}

export function groupByArea(chores: ChoreReport[]): AreaGroup[] {
  return AREA_ORDER.flatMap((area) => {
    const parts = chores.filter((c) => AREA_OF[c.chore] === area);
    const failures = parts.filter((c) => c.status === "failed").map((c) => ({ plain: c.plain, error: c.error ?? "" }));
    const items = parts.flatMap((c) => c.actions).filter((a) => a.status !== "asked");
    return failures.length + items.length ? [{ area, title: AREA_TITLES[area], failures, items }] : [];
  });
}

export type LeftAlone = SkippedItem;

/** Real GitHub issues the elf read but didn't fix. They get their own line, so the reading can be checked. */
export function readOnGitHub(report: NightReport): LeftAlone[] {
  return report.chores.flatMap((c) => c.skipped).filter((s) => isGitHub(s.url));
}
export const isGitHub = (url: string | undefined): boolean => safeLink(url)?.host === "github.com";

/** Skipped items, plus areas the elf checked without finding anything to do. */
export function leftAlone(report: NightReport): LeftAlone[] {
  return report.chores.flatMap((c) => {
    if (c.skipped.length) return c.skipped.filter((s) => !isGitHub(s.url));
    const quiet = c.status === "ok" && c.actions.length === 0 && c.plain.trim() !== "";
    return quiet ? [{ target: AREA_TITLES[AREA_OF[c.chore]], reason: c.plain }] : [];
  });
}

const allActions = (report: NightReport) => report.chores.flatMap((c) => c.actions);

export function askedActions(report: NightReport): ReportedAction[] {
  return allActions(report).filter((a) => a.status === "asked");
}

export function findAction(report: NightReport, id: string): ReportedAction | undefined {
  return allActions(report).find((a) => a.id === id);
}

/** Only a "busy" night, when something really changed, may open with a boast about finished chores. */
export type Mood = "busy" | "ideas" | "quiet" | "failed";
export function nightMood(report: NightReport): Mood {
  const actions = allActions(report);
  if (actions.some((a) => a.status === "done" || a.status === "undone")) return "busy";
  if (actions.some((a) => a.status !== "failed")) return "ideas";
  return report.chores.some((c) => c.status === "failed" || c.actions.length > 0) ? "failed" : "quiet";
}

/** Notes the elf keeps after an undo. Each one means: ask before doing this. */
export const LEARNED: Record<ActionKind, string> = {
  "sheet.suggest": "Writing on the party sheet", "calendar.admit": "Saying yes to an invitation", "calendar.decline": "Saying no to an invitation",
  "calendar.move": "Moving your plans", "task.complete": "Ticking off a to-do", "task.shrink": "Making a to-do smaller",
  "message.template": "Sending a nudge", "message.freeform": "Sending a message", "repo.open-pr": "Opening a pull request",
};

/** "" means show no rhyme at all. Sensitive questions never get a joke. */
export function questionRhyme(r: ReportedAction): string {
  if (r.status !== "asked" || r.action.sensitive) return "";
  // Its own rhyme brags about a job already done.
  return r.decision.rule === "learned" ? "You took one back, so I changed my tack." : r.action.rhyme.trim();
}

/** Jokes sit only on work that is really done, and never on anything sensitive. An item that was a question has a rhyme that still asks. */
export function doneRhyme(r: ReportedAction): string {
  return r.status === "done" && r.decision.verdict !== "ask" && !r.action.sensitive ? r.action.rhyme.trim() : "";
}

/** "Signup!F7" or "'Party list'!F7" becomes "row 7". */
export function friendlyCells(text: string): string {
  return text.replace(/(?:'[^']+'|[\p{L}\p{N}_]+)!\$?[A-Z]{1,3}\$?(\d+)\b/gu, "row $1");
}
const PAST: Record<string, string> = {
  Accept: "Accepted", Decline: "Declined", Move: "Moved", Mark: "Marked", Rename: "Renamed", Write: "Wrote", Email: "Emailed", Open: "Opened",
};
/** The same sentence once it has happened: "Move ..." becomes "Moved ...". */
export function pastLine(action: ReportedAction["action"]): string {
  return plainLine(action).replace(/^\w+/, (verb) => PAST[verb] ?? verb).replace("Guests will see.", "Guests can see.");
}
/** What happens, in one plain sentence. */
export function plainLine({ payload, plain }: ReportedAction["action"]): string {
  return payload.kind === "sheet.suggest" ? friendlyCells(plain) : plain;
}

export interface StatusText { label: string; detail: string }

export function statusText(r: ReportedAction): StatusText {
  const answered = r.decision.verdict === "ask";
  switch (r.status) {
    case "done":
      return { label: answered ? "Done, you said yes" : "Done", detail: "" };
    case "asked":
      return { label: "Waiting for your answer", detail: "Nothing happens unless you approve it." };
    case "suggested":
      return { label: "Idea only", detail: r.decision.explanation.trim() };
    case "denied":
      return answered
        ? { label: "You said no", detail: "" }
        : { label: "Not allowed", detail: r.decision.explanation.trim() };
    case "failed":
      return { label: "Didn't work", detail: r.error?.trim() ?? "" };
    case "undone":
      return { label: "Undone", detail: "" };
  }
}

/** Why the elf is asking, without saying the same thing twice. */
export function whyAsking(r: ReportedAction): string[] {
  // The warning under the buttons already says who will hear about it.
  if (!r.action.ask && r.decision.rule === "contacts-people" && approvalNote(r)) return [];
  return [...new Set([r.action.ask?.detail, r.decision.explanation].map((s) => s?.trim() ?? "").filter(Boolean))];
}

const sendsMessage = (r: ReportedAction) => r.action.contactsPeople || r.action.payload.kind.startsWith("message.");

/** What to say about undo for something already done. Empty when the button says enough. */
export function undoNote(r: ReportedAction): string {
  if (r.status !== "done") return "";
  if (sendsMessage(r)) {
    return r.canUndo
      ? "Someone was already told about this. Undo can't unsend that message."
      : "Someone was told about this, and sent messages can't be undone.";
  }
  if (r.action.payload.kind === "calendar.admit") return "The organizer can see your answer.";
  return r.canUndo ? "" : "This one can't be undone.";
}

/** A yes that can't be taken back always says so, but only once: the plain sentence may already do it. */
export function approvalNote(r: ReportedAction): string {
  if (/can't be undone|undo can't/i.test(r.action.plain)) return "";
  if (r.action.payload.kind.startsWith("message.")) return "Once it's sent, it can't be unsent.";
  // A calendar answer can be changed later, but the notice about it can't be taken back.
  if (sendsMessage(r)) return "They'll be told, and undo can't untell them.";
  if (r.action.payload.kind === "calendar.admit") return "The organizer will see your yes.";
  return r.action.reversible ? "" : "A yes can't be undone.";
}

export interface Detail { label: string; text: string }

function rowLabel(range: string): string {
  const row = /[A-Z]\$?(\d+)$/.exec(range)?.[1];
  return row ? `Row ${row}` : "Suggestion";
}

/** The exact words and recipients, so nobody approves text they haven't seen. */
export function payloadDetails(p: ActionPayload): Detail[] {
  switch (p.kind) {
    case "message.freeform":
    case "message.template": {
      const { subject, body } = emailText(p);
      return [{ label: "To", text: p.to }, { label: "Subject", text: subject }, { label: "Message", text: body }];
    }
    case "sheet.suggest": return p.cells.map((c) => ({ label: rowLabel(c.range), text: c.value }));
    case "task.shrink": return [{ label: "New to-do", text: p.title }, { label: "Notes", text: p.notes }].filter((d) => d.text.trim());
    case "repo.open-pr": return [{ label: "Pull request", text: p.title }, { label: "Files", text: p.files.map((f) => f.path).join(", ") }].filter((d) => d.text);
    default: return [];
  }
}

/** Proof worth showing next to this item: nothing the reason already quotes, and without the item's own title again. */
export function freshEvidence({ target, reason, evidence }: ReportedAction["action"]): ReportedAction["action"]["evidence"] {
  return evidence.filter((e) => !reason.includes(e.summary)).map((e) => {
    const rest = e.summary.startsWith(`${target}, `) ? e.summary.slice(target.length + 2) : "";
    return rest ? { ...e, summary: rest[0]!.toUpperCase() + rest.slice(1) } : e;
  });
}

export interface SafeLink { href: string; host: string }

export const SAMPLE_HOST = "sample data";
/** The house's own sample pages, such as /sample/email/form-sent. */
const SAMPLE_PAGE = /^\/sample\/(email|event|task|file)\/[\w-]+$/;

/** Links come from outside text, so only plain web addresses and our sample pages become clickable. */
export function safeLink(url: string | undefined): SafeLink | null {
  if (!url) return null;
  if (SAMPLE_PAGE.test(url)) return { href: url, host: SAMPLE_HOST };
  try {
    const u = new URL(url);
    const web = u.protocol === "https:" || u.protocol === "http:";
    // user:pass@ can disguise where a link really goes.
    return web && !u.username && !u.password ? { href: u.href, host: u.host } : null;
  } catch {
    return null;
  }
}

/** What happened to the last card, using the newest report we have. */
export function answerOutcome(r: ReportedAction | undefined, target: string, approved: boolean): string {
  if (!approved) return `No to "${target}". I left it alone.`;
  if (r?.status === "done") return `Done! ${pastLine(r.action)}`;
  if (r?.status === "failed") return `"${target}" didn't work. ${r.error ?? ""}`.trim();
  return `Yes to "${target}". Your answer is in.`;
}

/** Matches an HTTP 409 from the page's API client, or a ConflictError. */
export function isConflict(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  return ("status" in error && error.status === 409) || ("name" in error && error.name === "ConflictError");
}
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message.trim() : "";
}

export function nightDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

/** Signs once: the elf's name is added only if the sign-off doesn't already have it. */
export function signature(signOff: string, elfName = ""): string {
  const line = signOff.trim() || "Your elf";
  const name = elfName.trim();
  if (!name) return line;
  const word = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, "iu").test(line)) return line;
  const open = line.replace(/[\s,.!]+$/, "");
  return /your elf$/i.test(open) ? `${open} ${name}` : `${open}, ${name}`;
}
