import type { CalendarEvent } from "../../connectors/types.ts";
import { minutes, type Day } from "./time.ts";

const STEP = minutes(15);
const TRAVEL = minutes(15);
/** Later slots feel natural; an earlier one must be this much closer to win. */
const EARLIER_PENALTY = minutes(120);

export interface Block { event: CalendarEvent; start: number; end: number }
export type Pair = [Block, Block];
export interface Move { block: Block; to: { start: number; end: number }; because: Block[]; shared: boolean }
export interface Schedule {
  moves: Move[];
  /** Conflicts nobody's move fixes. `noSlot` means a movable event had nowhere to go. */
  unresolved: { pair: Pair; noSlot: boolean }[];
  /** Conflicts with an invitation the user has not answered. They never cause a move. */
  unanswered: Pair[];
}

const toBlock = (event: CalendarEvent): Block => ({ event, start: Date.parse(event.start), end: Date.parse(event.end) });
const myResponse = (e: CalendarEvent) => e.attendees.find((a) => a.self)?.response;
export const isUnanswered = (e: CalendarEvent) => !e.organizer.self && myResponse(e) === "needsAction";

/** Events that take up the user's time. */
export function busyBlocks(events: CalendarEvent[]): Block[] {
  return events
    .filter((e) => e.status !== "cancelled" && !e.allDay && e.transparency === "opaque" && myResponse(e) !== "declined"
      && e.eventType !== "workingLocation" && e.eventType !== "birthday")
    .map(toBlock)
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start || compare(a.event.id, b.event.id));
}

/** Focus and out-of-office blocks often hold other plans on purpose, so sitting inside one is not a crash. */
const isBackdrop = (b: Block) => b.event.eventType === "focusTime" || b.event.eventType === "outOfOffice";

/** Who a move affects: only the user, other people too, or it is not ours to move at all. */
export function moveScope(e: CalendarEvent): "solo" | "shared" | "fixed" {
  if (!e.organizer.self || e.status === "cancelled" || e.allDay || e.recurringEventId || e.eventType !== "default") return "fixed";
  return e.attendeesOmitted || e.attendees.some((a) => !a.self) ? "shared" : "solo";
}

const SENSITIVE = new RegExp(`\\b(${[
  "doctors?", "dr", "dentists?", "dental", "orthodontist", "medical", "medicine", "clinic", "hospital", "therapy", "therapist", "counsell?(or|ing)",
  "surgery", "surgeon", "vaccin\\w*", "prescription", "pharmacy", "health", "check-?up", "physio\\w*", "psych(iatr|olog|other)\\w*", "optometrist",
  "blood", "x-?ray", "mri", "ultrasound", "biopsy", "chemo\\w*",
  "lawyers?", "attorney", "solicitor", "legal", "court", "hearing", "deposition", "notary", "custody", "probation", "visa", "immigration",
  "bank\\w*", "tax(es)?", "irs", "mortgage", "loans?", "accountant", "financ\\w*", "insurance", "payroll", "invest\\w*",
  "exams?", "examinations?", "midterms?", "finals?", "quiz(zes)?", "tests?", "lsat", "mcat", "gmat", "gre",
].join("|")})\\b`, "i");
export const isSensitive = (e: CalendarEvent) =>
  [e.title, e.description, e.location ?? ""].some((text) => SENSITIVE.test(text) || /\bSAT\b/.test(text));

const words = (place: string): string[] => place.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
const isOnline = (place: string) => /https?:|\b(zoom|meet|teams|online|virtual|remote|phone|call|webex|discord)\b/i.test(place);

/** Only when both places are physical and their names share no word, so "Library" and "Library, room 2" count as one. */
function farApart(a: Block, b: Block): boolean {
  const [p, q] = [a.event.location ?? "", b.event.location ?? ""];
  if (isOnline(p) || isOnline(q)) return false;
  const [from, to] = [words(p), words(q)];
  return from.length > 0 && to.length > 0 && !from.some((w) => to.includes(w));
}

export const overlaps = (a: Block, b: Block) => a.start < b.end && b.start < a.end;
/** An overlap, or no time to get from one place to the other. */
export function clashes(a: Block, b: Block): boolean {
  if (overlaps(a, b)) return true;
  return Math.max(a.start, b.start) - Math.min(a.end, b.end) < TRAVEL && farApart(a, b);
}
/** A clash worth acting on, not just a slot to avoid. */
export const crashes = (a: Block, b: Block) => !isBackdrop(a) && !isBackdrop(b) && clashes(a, b);

/** Closest free start on the quarter hour, inside waking hours. */
export function findSlot(block: Block, taken: Block[], day: Day): { start: number; end: number } | null {
  const length = block.end - block.start;
  const cost = (start: number) => (start >= block.start ? start - block.start : block.start - start + EARLIER_PENALTY);
  let best: number | null = null;
  for (let start = day.wake; start + length <= day.bed; start += STEP) {
    if (best !== null && cost(start) >= cost(best)) continue;
    if (!taken.some((other) => clashes({ ...block, start, end: start + length }, other))) best = start;
  }
  return best === null ? null : { start: best, end: best + length };
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** Lower is moved first. Moving a booking in the calendar does not move the real one, so sensitive events come last. */
const reluctance = (b: Block) => (isSensitive(b.event) ? 2 : 0) + (moveScope(b.event) === "shared" ? 1 : 0);

/** Everything a moved event must avoid. Original times stay taken even if their event moves, so each move is safe on its own. */
export function takenFor(block: Block, blocks: Block[], moves: Move[]): Block[] {
  return [
    ...blocks.filter((b) => b.event.id !== block.event.id),
    ...moves.filter((m) => m.block.event.id !== block.event.id).map((m) => ({ ...m.block, ...m.to })),
  ];
}

export function planDay(events: CalendarEvent[], day: Day): Schedule {
  const blocks = busyBlocks(events);
  const all = blocks.flatMap((a, i) => blocks.slice(i + 1).filter((b) => crashes(a, b)).map((b): Pair => [a, b]));
  const isOpen = (pair: Pair) => pair.some((b) => isUnanswered(b.event));
  let pairs = all.filter((p) => !isOpen(p));
  const moves: Move[] = [];
  const stuck = new Set<Block>();

  for (;;) {
    const hits = (b: Block) => pairs.filter((p) => p.includes(b));
    const [next] = [...new Set(pairs.flat())]
      .filter((b) => !stuck.has(b) && moveScope(b.event) !== "fixed" && b.start >= day.from && b.start < day.to)
      .sort((a, b) => reluctance(a) - reluctance(b) || hits(b).length - hits(a).length || b.start - a.start
        || (a.end - a.start) - (b.end - b.start) || compare(a.event.id, b.event.id));
    if (!next) break;
    const to = findSlot(next, takenFor(next, blocks, moves), day);
    if (!to) { stuck.add(next); continue; }
    moves.push({ block: next, to, because: hits(next).map(([a, b]) => (a === next ? b : a)), shared: moveScope(next.event) === "shared" });
    pairs = pairs.filter((p) => !p.includes(next));
  }

  const moved = new Set(moves.map((m) => m.block));
  return {
    moves,
    unresolved: pairs.map((pair) => ({ pair, noSlot: pair.some((b) => stuck.has(b)) })),
    unanswered: all.filter((p) => isOpen(p) && !p.some((b) => moved.has(b))),
  };
}
