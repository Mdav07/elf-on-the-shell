import type { Evidence } from "../../../shared/types.ts";
import type { CalendarEvent, EmailHit, FileHit, TodoTask } from "../../connectors/types.ts";

/** Something that might show a to-do is finished. */
export interface Candidate {
  key: string;
  type: "email" | "file" | "event";
  sourceId: string;
  url: string;
  title: string;
  text: string;
  /** When it happened. */
  date: string;
  /** Email only: who sent it, compared with the owner of the house. */
  sender?: "me" | "known" | "unknown";
  /** Email only: the To line. */
  to?: string;
}

const STOP_WORDS = new Set(
  "a an and at by do entire finish for from get go in into my of off on or our out send the then this to up with write your".split(" "),
);

/** The most telling words of a title, longest first. */
export function keywords(title: string, limit = 4): string[] {
  const words = title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(words)]
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
    .sort((a, b) => b.length - a.length)
    .slice(0, limit);
}

export function addresses(header: string): string[] {
  return (header.toLowerCase().match(/[^\s<>,;"]+@[^\s<>,;"]+/g) ?? []);
}

export function emailCandidate(hit: EmailHit, sender: Candidate["sender"]): Candidate {
  return {
    key: `email:${hit.id}`, type: "email", sourceId: hit.id, url: hit.url, title: hit.subject,
    text: `${hit.subject}\n${hit.body.slice(0, 4000)}`, date: hit.date, sender, to: hit.to,
  };
}

export function fileCandidate(hit: FileHit): Candidate {
  return {
    key: `file:${hit.id}`, type: "file", sourceId: hit.id, url: hit.url, title: hit.name, text: hit.name, date: hit.modifiedTime,
  };
}

/** Only events that really took place count; cancelled, declined and future ones do not. */
export function eventCandidate(event: CalendarEvent, now: Date): Candidate | null {
  if (event.status === "cancelled" || !(Date.parse(event.end) <= now.getTime())) return null;
  if (event.attendees.some((a) => a.self && a.response === "declined")) return null;
  return {
    key: `event:${event.id}`, type: "event", sourceId: event.id, url: event.url, title: event.title,
    text: `${event.title}\n${event.description.slice(0, 1000)}`, date: event.end,
  };
}

/** Best keyword matches first, then newest. */
export function rank(candidates: Candidate[], words: string[], limit = 8): Candidate[] {
  const unique = [...new Map(candidates.map((c) => [c.key, c])).values()];
  const score = (c: Candidate) => words.filter((w) => c.text.toLowerCase().includes(w)).length;
  return unique
    .filter((c) => score(c) > 0)
    .sort((a, b) => score(b) - score(a) || (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
    .slice(0, limit);
}

const squash = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** The model must quote its proof; a quote that is not in the source is worth nothing. */
export function quoteIsReal(quote: string, candidate: Candidate): boolean {
  const wanted = squash(quote);
  return wanted.length >= 8 && squash(candidate.text).includes(wanted);
}

/** Why a genuine-looking match still is not enough to close a to-do alone, or null if it is. */
export function weakness(task: TodoTask, candidate: Candidate, now: Date): { code: "partial-evidence" | "unknown-sender"; detail: string } | null {
  const partial = (detail: string) => ({ code: "partial-evidence" as const, detail });
  if (candidate.type === "file") return partial("A file with a matching name doesn't show the work is finished.");
  if (candidate.type === "event") return partial("An event on your calendar doesn't show the to-do got done.");
  if (candidate.sender === "unknown") return { code: "unknown-sender", detail: "The email is from someone you haven't written to in what I could find." };
  const sent = Date.parse(candidate.date);
  if (Number.isNaN(sent) || sent > now.getTime()) return partial("I can't tell when the email was sent.");
  if (!(sent > Date.parse(task.updated))) return partial("The email is older than your last change to this to-do.");
  return null;
}

export function toEvidence(candidate: Candidate, summary: string, observedAt: string): Evidence {
  return { type: candidate.type, sourceId: candidate.sourceId, url: candidate.url, summary, observedAt };
}

const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

/**
 * For nights without the model: an email the owner sent to the person a "Send X to Y" to-do names, with all of X in
 * its subject. Good enough to ask about, never to act on: "I'll send the form tomorrow" would match just as well.
 */
export function likelySent(task: TodoTask, candidates: Candidate[], now: Date): Candidate | null {
  const [, thing = "", person = ""] = /^(?:send|e-?mail|mail)\s+(.+)\s+to\s+(.+)$/i.exec(task.title.trim()) ?? [];
  const things = keywords(thing, Infinity);
  const people = keywords(person, Infinity);
  if (things.length === 0 || people.length === 0) return null;
  return candidates.find((c) => {
    if (c.type !== "email" || c.sender !== "me" || weakness(task, c, now)) return false;
    const subject = words(c.title);
    const to = words(c.to ?? "");
    return things.every((w) => subject.has(w)) && people.every((w) => to.has(w));
  }) ?? null;
}
