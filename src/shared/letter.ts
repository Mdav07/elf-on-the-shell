import type { NightReport, ReportedAction } from "./types.ts";

/** Jokes sit only on work that is really done, and never on anything sensitive. An item that was a question has a rhyme that still asks. */
export function doneRhyme(r: ReportedAction): string {
  return r.status === "done" && r.decision.verdict !== "ask" && !r.action.sensitive ? r.action.rhyme.trim() : "";
}

/** Deepgram takes at most 2,000 characters at once. */
const MAX_SPOKEN = 1900;

/** What the elf says when it reads its letter aloud: only the rhymes. "" when there is nothing to boast about. */
export function spokenLetter(report: NightReport): string {
  const actions = report.chores.flatMap((c) => c.actions);
  const rhymes = actions.map(doneRhyme).filter(Boolean);
  if (rhymes.length === 0) return "";
  const asked = actions.filter((a) => a.status === "asked").length;
  const ending = [asked === 1 ? "I have one question for you." : asked > 1 ? `I have ${asked} questions for you.` : "", report.signOff.trim()];
  const lines = [report.greeting, ...rhymes, report.prank.rhyme].map((s) => s.trim()).filter(Boolean);
  while (lines.length > 1 && [...lines, ...ending].join("\n").length > MAX_SPOKEN) lines.pop();
  return [...lines, ...ending].filter(Boolean).join("\n").slice(0, MAX_SPOKEN);
}
