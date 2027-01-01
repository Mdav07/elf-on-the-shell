import { createHash } from "node:crypto";
import type { AskReason, Evidence, ProposedAction, SkippedItem } from "../../../shared/types.ts";
import { ConflictError, NotFoundError, type CalendarEvent, type ResponseStatus } from "../../connectors/types.ts";
import type { Chore, ChoreContext } from "../types.ts";
import { matches, sentenceToRule, type Rule } from "./rules.ts";

export { interpretRules, PRESET_RULES } from "./interpret.ts";

const DAY_MS = 86_400_000;
const LOOK_AHEAD_DAYS = 14;
const LOOK_BACK_DAYS = 90;
/** Starts this soon: it may be over before anyone reads the morning note. */
const URGENT_MS = 12 * 3_600_000;
const SENSITIVE = /\b(doctor|dentist|dental|therap(y|ist)|clinic|hospital|surgery|medical|court|attorney|lawyer|legal|visa|immigration|tax(es)?|bank|loan|mortgage|payroll|exams?|midterms?|quiz(zes)?)\b/i;

export interface Invitation { event: CalendarEvent; knownSender: boolean }

const me = (e: CalendarEvent) => e.attendees.find((a) => a.self === true);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const addresses = (text: string): string[] => text.toLowerCase().match(/[\w.+-]+@[\w.-]+\w/g) ?? [];

/** Known: you accepted an earlier event of theirs or have emailed them. An email from them proves nothing. */
async function isKnown(event: CalendarEvent, past: CalendarEvent[], ctx: ChoreContext): Promise<boolean> {
  const sender = event.organizer.email;
  if (past.some((p) => same(p.organizer.email, sender) && me(p)?.response === "accepted")) return true;
  const mine = me(event)!.email.toLowerCase();
  const hits = await ctx.connectors.evidence.searchEmail(sender);
  return hits.some((m) => addresses(m.from).includes(mine) && addresses(m.to).includes(sender.toLowerCase()));
}

const fingerprint = (e: CalendarEvent) =>
  createHash("sha256").update(JSON.stringify([e.title, e.start, e.end, e.organizer.email])).digest("hex").slice(0, 12);
/** Ties the action to the event as it was read, so a moved or renamed event is never answered blindly. */
const keyTail = (e: CalendarEvent) => `${e.id}:${fingerprint(e)}`;

function titleOf(e: CalendarEvent): string {
  const flat = e.title.replace(/\s+/g, " ").trim() || "(no title)";
  return flat.length > 80 ? `${flat.slice(0, 79)}…` : flat;
}
function when(e: CalendarEvent, timeZone: string): string {
  const date: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
  return e.allDay
    ? `${new Intl.DateTimeFormat("en-US", { ...date, timeZone: "UTC" }).format(new Date(e.start))}, all day`
    : new Intl.DateTimeFormat("en-US", { ...date, hour: "numeric", minute: "2-digit", timeZone }).format(new Date(e.start));
}

interface Verdict { answer: "accept" | "decline"; reason: string; ask?: AskReason; confidence: number }

function judge({ event, knownSender }: Invitation, rules: { rule: Rule; sentence: string }[], timeZone: string) {
  const hits = rules.filter((r) => matches(r.rule, event, timeZone));
  const first = (effect: Rule["effect"]) => hits.find((h) => h.rule.effect === effect);
  const [yes, no, ask] = [first("yes"), first("no"), first("ask")];
  const named = hits.some((h) => h.rule.effect !== "ask" && h.rule.conditions.some((c) => c.type === "from"));
  let verdict: Verdict;
  if (yes && no) {
    verdict = { answer: "accept", confidence: 0.5, reason: "Two of your rules disagree.", ask: { code: "rules-conflict", detail: `"${yes.sentence}" but also "${no.sentence}"` } };
  } else if (ask) {
    verdict = { answer: "accept", confidence: 0.5, reason: "You asked to decide these yourself.", ask: { code: "other", detail: `Your rule: "${ask.sentence}"` } };
  } else if (!yes && !no) {
    verdict = { answer: "accept", confidence: 0.5, reason: "No rule covers this one.", ask: { code: "no-rule", detail: "No rule covers this one." } };
  } else {
    verdict = { answer: yes ? "accept" : "decline", confidence: 0.95, reason: `Your rule: "${(yes ?? no)!.sentence}"` };
    if (!knownSender && !named) verdict.ask = { code: "unknown-sender", detail: `You don't seem to know ${event.organizer.email}.` };
  }
  return { verdict, hits };
}

/** The gate may turn an answer into a question, so these must be true both before and after it is sent. */
export const RHYMES = {
  accept: ["Your rule says come in, so I'm wearing a grin.", "It's on the nice list, and not to be missed."],
  decline: ["Not on your list? It won't be missed.", "Too early, too late? I'd close up the gate."],
  ask: ["A knock in the snow. Is it yes or no?", "I scratched at my ear. Do we want this one here?"],
};

function propose(invitation: Invitation, rules: { rule: Rule; sentence: string }[], index: number, ctx: ChoreContext): ProposedAction {
  const { event } = invitation;
  const { verdict, hits } = judge(invitation, rules, ctx.timeZone);
  const observedAt = ctx.now().toISOString();
  const accept = verdict.answer === "accept";
  const title = titleOf(event);
  const rhymes = RHYMES[verdict.ask ? "ask" : verdict.answer];
  const evidence: Evidence[] = [
    { type: "event", sourceId: event.id, url: event.url, summary: `${title}, ${when(event, ctx.timeZone)}, from ${event.organizer.email}`, observedAt },
    ...hits.map((h): Evidence => ({ type: "rule", sourceId: `rule-${rules.indexOf(h) + 1}`, summary: h.sentence, observedAt })),
  ];
  return {
    idempotencyKey: `${ctx.nightId}:invites:${verdict.answer}:${keyTail(event)}`, chore: "invites",
    payload: accept ? { kind: "calendar.admit", eventId: event.id } : { kind: "calendar.decline", eventId: event.id, templateId: "event-decline" },
    target: `${title}, ${when(event, ctx.timeZone)}`,
    plain: accept
      ? `Accept "${title}", ${when(event, ctx.timeZone)}.`
      : `Decline "${title}", ${when(event, ctx.timeZone)}.`,
    rhyme: rhymes[index % rhymes.length]!, reason: verdict.reason, evidence, confidence: verdict.confidence,
    // Undo restores your answer. Accepting is quiet; declining is a reply to a person, so only Trusted sends it alone.
    reversible: true, contactsPeople: !accept,
    sensitive: SENSITIVE.test(`${event.title} ${event.description}`),
    urgent: Date.parse(event.start) - ctx.now().getTime() < URGENT_MS,
    ...(verdict.ask && { ask: verdict.ask }),
  };
}

const answerFor = (action: ProposedAction): { eventId: string; response: ResponseStatus } => {
  const { payload } = action;
  if (payload.kind === "calendar.admit") return { eventId: payload.eventId, response: "accepted" };
  if (payload.kind === "calendar.decline") return { eventId: payload.eventId, response: "declined" };
  throw new Error(`Unsupported action for an invitation: ${payload.kind}`);
};

/** A deleted event counts as changed. */
async function reread(id: string, ctx: ChoreContext): Promise<CalendarEvent> {
  return ctx.connectors.calendar.get(id).catch((error: unknown) => {
    throw error instanceof NotFoundError ? new ConflictError("That event no longer exists") : error;
  });
}

export const invites: Chore<Invitation[]> = {
  id: "invites",
  title: "Invitations",

  async gather(ctx) {
    const { calendar } = ctx.connectors;
    const now = ctx.now().getTime();
    const iso = (days: number) => new Date(now + days * DAY_MS).toISOString();
    const [upcoming, past] = await Promise.all([
      calendar.list({ from: iso(0), to: iso(LOOK_AHEAD_DAYS) }), calendar.list({ from: iso(-LOOK_BACK_DAYS), to: iso(0) }),
    ]);
    const waiting = upcoming.filter((e) =>
      e.status !== "cancelled" && !e.organizer.self && Date.parse(e.start) > now && me(e)?.response === "needsAction");
    return Promise.all(waiting.map(async (event) => ({ event, knownSender: await isKnown(event, past, ctx) })));
  },

  async decide(invitations, ctx) {
    if (invitations.length === 0) return { actions: [], skipped: [] };
    const skip = (reason: string): SkippedItem => ({ target: invitations.length === 1 ? "1 invitation" : `${invitations.length} invitations`, reason });
    const saved = ctx.settings.inviteRules;
    if (!saved || saved.interpretation.length === 0) return { actions: [], skipped: [skip("You haven't given me any rules for invitations yet.")] };
    if (!saved.confirmedAt) return { actions: [], skipped: [skip("You haven't confirmed how I read your rules yet.")] };
    const rules = saved.interpretation.flatMap((sentence) => {
      const rule = sentenceToRule(sentence);
      return rule ? [{ rule, sentence }] : [];
    });
    return { actions: invitations.map((invitation, i) => propose(invitation, rules, i, ctx)), skipped: [] };
  },

  async act(action, ctx) {
    const { eventId, response } = answerFor(action);
    const event = await reread(eventId, ctx);
    if (event.status === "cancelled" || !action.idempotencyKey.endsWith(`:${keyTail(event)}`)) {
      throw new ConflictError("That event changed since the elf read it");
    }
    const current = me(event)?.response;
    if (current !== response) {
      if (current !== "needsAction") throw new ConflictError("You already answered that invitation");
      await ctx.connectors.calendar.setMyResponse(eventId, response);
    }
    return { undo: { set: response }, resultUrl: event.url };
  },

  async undo(action, record, ctx) {
    const { eventId, response } = answerFor(action);
    if (record.set !== response) throw new Error("This undo record doesn't match the invitation");
    const current = me(await reread(eventId, ctx))?.response;
    if (current === "needsAction") return;
    if (current !== response) throw new ConflictError("You changed that answer since, so the elf left it alone");
    await ctx.connectors.calendar.setMyResponse(eventId, "needsAction");
  },
};
export default invites;
