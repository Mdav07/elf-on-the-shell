import type { ActionPayload, ChoreId, ChoreReport, NightReport, ReportedAction } from "../../shared/types";

/** The letter is grouped by what changed. Chore IDs stay internal. */
export type Area = "calendar" | "todos" | "party" | "code";
const AREA_OF: Record<ChoreId, Area> = {
  bouncer: "calendar", crash: "calendar", coroner: "todos", potluck: "party", "repo-fixer": "code",
};
export const AREA_TITLES: Record<Area, string> = {
  calendar: "Your calendar", todos: "Your to-dos", party: "The party sheet", code: "Your code",
};
const AREA_ORDER: readonly Area[] = ["calendar", "todos", "party", "code"];

export interface AreaGroup { area: Area; title: string; parts: ChoreReport[] }

export function groupByArea(chores: ChoreReport[]): AreaGroup[] {
  return AREA_ORDER.flatMap((area) => {
    const parts = chores.filter((c) => AREA_OF[c.chore] === area && hasNews(c));
    return parts.length ? [{ area, title: AREA_TITLES[area], parts }] : [];
  });
}

function hasNews(c: ChoreReport): boolean {
  return c.status === "failed" || c.actions.length > 0 || c.skipped.length > 0 || c.plain.trim() !== "";
}

const allActions = (report: NightReport) => report.chores.flatMap((c) => c.actions);

export function askedActions(report: NightReport): ReportedAction[] {
  return allActions(report).filter((a) => a.status === "asked");
}

export function findAction(report: NightReport, id: string): ReportedAction | undefined {
  return allActions(report).find((a) => a.id === id);
}

/** "quiet" and "failed" nights must not open with a boast about finished chores. */
export type Mood = "busy" | "quiet" | "failed";
export function nightMood(report: NightReport): Mood {
  if (allActions(report).some((a) => a.status !== "failed")) return "busy";
  return countFailures(report) > 0 ? "failed" : "quiet";
}

/** A part that failed because of its own failed actions is counted once per action, not again. */
function countFailures(report: NightReport): number {
  return report.chores.reduce((sum, c) => {
    const failed = c.actions.filter((a) => a.status === "failed").length;
    return sum + (failed || (c.status === "failed" ? 1 : 0));
  }, 0);
}

const count = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);

/** One plain line of totals to sit next to the greeting. */
export function tallyLine(report: NightReport): string {
  const actions = allActions(report);
  const of = (status: ReportedAction["status"]) => actions.filter((a) => a.status === status).length;
  const parts = [
    ...count(of("done"), "thing done", "things done"),
    ...count(of("asked"), "question for you", "questions for you"),
    ...count(of("suggested"), "idea, not acted on", "ideas, not acted on"),
    ...count(countFailures(report), "thing that didn't work", "things that didn't work"),
    ...count(of("denied"), "thing turned down", "things turned down"),
    ...count(of("undone"), "thing undone", "things undone"),
    ...count(report.chores.reduce((n, c) => n + c.skipped.length, 0), "thing left alone", "things left alone"),
  ];
  return parts.length ? parts.join(" · ") : "Nothing needed changing.";
}

/** A joke may only sit on work that is really done and is neither sensitive nor broken. "" means show no rhyme at all. */
export function actionRhyme(r: ReportedAction): string {
  return r.status === "done" && !r.action.sensitive ? r.action.rhyme.trim() : "";
}
export function questionRhyme(r: ReportedAction): string {
  return r.status === "asked" && !r.action.sensitive ? r.action.rhyme.trim() : "";
}
export function partRhyme(c: ChoreReport): string {
  const serious = c.status === "failed" || c.actions.some((a) => a.status === "failed" || a.action.sensitive);
  return serious ? "" : c.rhyme.trim();
}

export interface StatusText { label: string; detail: string }

export function statusText(r: ReportedAction): StatusText {
  const answered = r.decision.verdict === "ask";
  switch (r.status) {
    case "done":
      return { label: answered ? "Done, because you said yes" : "Done", detail: "" };
    case "asked":
      return { label: "Waiting for your answer", detail: "Nothing happens unless you approve it." };
    case "suggested":
      return { label: "Just an idea", detail: `I changed nothing. ${r.decision.explanation}`.trim() };
    case "denied":
      return answered
        ? { label: "You said no", detail: "I left it alone." }
        : { label: "Not allowed", detail: `I left it alone. ${r.decision.explanation}`.trim() };
    case "failed":
      return { label: "Didn't work", detail: r.error?.trim() ?? "" };
    case "undone":
      return { label: "Undone", detail: "This was done, then put back." };
  }
}

/** Why the elf is asking, without saying the same thing twice. */
export function whyAsking(r: ReportedAction): string[] {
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
  return r.canUndo ? "" : "This one can't be undone.";
}

/** What approving would commit you to. */
export function approvalNote(r: ReportedAction): string {
  if (sendsMessage(r)) return "Approving tells someone else, and sent messages can't be undone.";
  return r.action.reversible ? "If you approve, this can be undone later." : "If you approve, this can't be undone.";
}

export interface Detail { label: string; text: string }

/** The exact words and recipients, so nobody approves text they haven't seen. */
export function payloadDetails(p: ActionPayload): Detail[] {
  switch (p.kind) {
    case "message.freeform": return [{ label: "To", text: p.to }, { label: "Message", text: p.text }];
    case "message.template": return [{ label: "To", text: p.to }];
    case "sheet.suggest": return p.cells.map((c) => ({ label: `Cell ${c.range}`, text: c.value }));
    case "task.shrink": return [{ label: "New to-do", text: p.title }, { label: "Notes", text: p.notes }].filter((d) => d.text.trim());
    case "repo.open-pr": return [{ label: "Pull request", text: p.title }, { label: "Files", text: p.files.map((f) => f.path).join(", ") }].filter((d) => d.text);
    default: return [];
  }
}

export interface SafeLink { href: string; host: string }

/** The house's own sample pages, such as /sample/email/form-sent. */
const SAMPLE_PAGE = /^\/sample\/(email|event|task|file)\/[\w-]+$/;

/** Links come from outside text, so only plain web addresses and our sample pages become clickable. */
export function safeLink(url: string | undefined): SafeLink | null {
  if (!url) return null;
  if (SAMPLE_PAGE.test(url)) return { href: url, host: "sample data" };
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
  if (!approved) return `You said no to "${target}". I'll leave it alone.`;
  if (r?.status === "done") return `You said yes to "${target}". It's done.`;
  if (r?.status === "failed") return `You said yes to "${target}", but it didn't work. ${r.error ?? ""}`.trim();
  return `You said yes to "${target}". Your answer is in.`;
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
