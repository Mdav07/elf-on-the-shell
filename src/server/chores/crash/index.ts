import type { ChorePlan, ProposedAction, SkippedItem } from "../../../shared/types.ts";
import { ConflictError, NotFoundError, type CalendarEvent } from "../../connectors/types.ts";
import type { Chore, ChoreContext } from "../types.ts";
import {
  busyBlocks, clashes, crashes, findSlot, isSensitive, isUnanswered, moveScope, overlaps, planDay, takenFor,
  type Block, type Move, type Pair, type Schedule,
} from "./schedule.ts";
import { clock, dayOf, iso, minutes, type Day } from "./time.ts";

export interface CrashGathered { day: Day; events: CalendarEvent[] }

const RHYMES = [
  "Crash, bang, jingle! Two plans in one spot. I found one of them a snug little slot.",
  "I ran through your day and went bonk on the way, so I scooted one block and now all is okay.",
  "Two plans, one chimney, and both of them stuck! I wiggled one loose with some peppermint luck.",
  "I slid down your schedule and landed kersplat. One small jolly nudge took care of that.",
];
const ASK_RHYMES = [
  "Bonk went my hat on two plans in one spot! Shall I slide this one over, or shall I not?",
  "Two sleighs on one rooftop, and both rather heady! Shall I move one along? I won't unless you're ready.",
  "I bumped into this one on my midnight ride. May I scoot it along? I'll let you decide.",
];

/** Same event, same rhyme, so reruns read the same. */
const pick = (lines: string[], id: string) => lines[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % lines.length] ?? "";
const name = (e: CalendarEvent) => e.title.replace(/\s+/g, " ").trim().slice(0, 80) || "Untitled event";
const quoted = (e: CalendarEvent) => `"${name(e)}"`;

function toAction(move: Move, ctx: ChoreContext): ProposedAction {
  const { block, to, because, shared } = move;
  const { event } = block;
  const at = (t: number) => clock(t, ctx.timeZone);
  const now = ctx.now().getTime();
  const sensitive = isSensitive(event);
  const overlapping = because.some((b) => overlaps(block, b));
  const others = event.attendees.filter((a) => !a.self).length;
  const who = event.attendeesOmitted ? "Its guest list is hidden, so other people may be on it."
    : `${others} other ${others === 1 ? "person is" : "people are"} on it.`;
  const quiet = sensitive || because.some((b) => isSensitive(b.event));
  const names = because.map((b) => quoted(b.event)).join(" and ");

  return {
    idempotencyKey: `${ctx.nightId}:crash:move:${event.id}`,
    chore: "crash",
    payload: { kind: "calendar.move", eventId: event.id, etag: event.etag, start: iso(to.start), end: iso(to.end) },
    target: `${name(event)}, ${at(block.start)}`,
    plain: `Move ${quoted(event)} from ${at(block.start)} to ${at(to.start)}, keeping its length.${shared ? " Other guests would see the new time." : ""}`,
    rhyme: quiet ? "" : pick(shared ? ASK_RHYMES : RHYMES, event.id),
    reason: [
      overlapping ? `It overlaps ${names}.` : `There is no time to travel between it and ${names}.`,
      shared ? who : "Only you are on it.",
      ...(sensitive ? ["This changes your calendar only, not any booking."] : []),
    ].join(" "),
    evidence: because.map((b) => ({
      type: "event", sourceId: b.event.id, url: b.event.url, observedAt: iso(now),
      summary: `${name(b.event)}, ${at(b.start)} to ${at(b.end)}${b.event.location ? `, at ${b.event.location.slice(0, 80)}` : ""}`,
    })),
    confidence: overlapping ? 0.95 : 0.8,
    reversible: true,
    contactsPeople: shared,
    sensitive,
    urgent: Math.min(block.start, to.start) - now < minutes(12 * 60),
    ...(shared ? { ask: { code: "others-involved" as const, detail: who } } : {}),
  };
}

function skippedItems(plan: Schedule, { day, events }: CrashGathered, ctx: ChoreContext): SkippedItem[] {
  const blocks = busyBlocks(events);
  const at = (t: number) => clock(t, ctx.timeZone);
  const target = ([a, b]: Pair) => `${name(a.event)} and ${name(b.event)}, ${at(Math.max(a.start, b.start))}`;
  const freeTime = (b: Block) => {
    const slot = findSlot(b, takenFor(b, blocks, plan.moves), day);
    return slot ? ` ${at(slot.start)} is free for ${quoted(b.event)}.` : "";
  };
  const whyFixed = (b: Block) =>
    !b.event.organizer.self ? `someone else organizes ${quoted(b.event)}`
      : b.event.recurringEventId ? `${quoted(b.event)} repeats`
        : `${quoted(b.event)} is not a plain event on this day`;

  return [
    ...plan.unresolved.map(({ pair, noSlot }) => {
      const mine = pair.find((b) => b.event.organizer.self) ?? pair[1];
      const reason = noSlot
        ? "They clash, but no free gap between 8 AM and 10 PM is long enough. Try shortening or dropping one."
        : `They clash, but ${pair.map(whyFixed).join(" and ")}, so nothing was moved. `
          + `${mine.event.organizer.self ? `You could move ${quoted(mine.event)} yourself.` : "You could ask an organizer for another time."}${freeTime(mine)}`;
      return { target: target(pair), reason };
    }),
    ...plan.unanswered.map((pair) => {
      const invite = pair.find((b) => isUnanswered(b.event)) ?? pair[0];
      const other = pair[0] === invite ? pair[1] : pair[0];
      return {
        target: target(pair),
        reason: `They clash, but you have not answered the invitation to ${quoted(invite.event)}, so nothing was moved.${freeTime(other)}`,
      };
    }),
  ];
}

/** A deleted event counts as changed. */
async function reread(id: string, ctx: ChoreContext): Promise<CalendarEvent> {
  try {
    return await ctx.connectors.calendar.get(id);
  } catch (error) {
    if (error instanceof NotFoundError) throw new ConflictError("This event no longer exists.");
    throw error;
  }
}

export const crash: Chore<CrashGathered> = {
  id: "crash",
  title: "Tomorrow's calendar",

  async gather(ctx) {
    const day = dayOf(ctx.now().getTime(), ctx.timeZone, 1);
    return { day, events: await ctx.connectors.calendar.list({ from: iso(day.from), to: iso(day.to) }) };
  },

  async decide(gathered, ctx): Promise<ChorePlan> {
    const plan = planDay(gathered.events, gathered.day);
    return { actions: plan.moves.map((m) => toAction(m, ctx)), skipped: skippedItems(plan, gathered, ctx) };
  },

  async act(action, ctx) {
    const { payload } = action;
    if (payload.kind !== "calendar.move") throw new Error("This is not a calendar move.");
    const { calendar } = ctx.connectors;
    const event = await reread(payload.eventId, ctx);
    if (event.etag !== payload.etag) throw new ConflictError("This event changed since it was checked, so it was not moved.");

    // Approval can come hours later, so check everything the plan relied on again.
    const scope = moveScope(event);
    if (scope === "fixed" || (scope === "shared" && action.ask?.code !== "others-involved")) {
      throw new ConflictError("This event can no longer be moved safely.");
    }
    const [from] = busyBlocks([event]);
    const to = { start: Date.parse(payload.start), end: Date.parse(payload.end) };
    if (!from || to.end - to.start !== from.end - from.start) throw new ConflictError("This event no longer fits the planned time.");
    if (Math.min(from.start, to.start) <= ctx.now().getTime()) throw new ConflictError("It is too late to move this event.");

    const day = dayOf(to.start, ctx.timeZone);
    const others = busyBlocks(await calendar.list({ from: iso(day.from), to: iso(day.to) })).filter((b) => b.event.id !== event.id);
    if (!others.some((b) => !isUnanswered(b.event) && crashes(from, b))) throw new ConflictError("This event no longer clashes with anything, so it was not moved.");
    if (others.some((b) => clashes({ ...from, ...to }, b))) throw new ConflictError("The new time is no longer free, so the event was not moved.");

    const moved = await calendar.move(event.id, { start: payload.start, end: payload.end }, event.etag);
    return {
      undo: { eventId: event.id, oldStart: event.start, oldEnd: event.end, newStart: moved.start, newEnd: moved.end, newEtag: moved.etag },
      resultUrl: moved.url,
    };
  },

  async undo(_action, record, ctx) {
    const { eventId, oldStart, oldEnd, newEtag } = record;
    if (typeof eventId !== "string" || typeof oldStart !== "string" || typeof oldEnd !== "string" || typeof newEtag !== "string") {
      throw new Error("The saved undo details are incomplete.");
    }
    const event = await reread(eventId, ctx);
    if (event.etag !== newEtag) throw new ConflictError("This event changed after it was moved, so it was left alone.");
    await ctx.connectors.calendar.move(eventId, { start: oldStart, end: oldEnd }, newEtag);
  },
};

export default crash;
