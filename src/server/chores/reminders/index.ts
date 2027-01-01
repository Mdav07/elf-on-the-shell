import { emailText } from "../../../shared/messages.ts";
import type { ProposedAction, SkippedItem } from "../../../shared/types.ts";
import { ConflictError, type EmailHit, type TodoTask } from "../../connectors/types.ts";
import type { Chore, ChoreContext } from "../types.ts";
import { addresses } from "../todos/evidence.ts";
import { findDeadline, SEARCHES, senderName, type Deadline, type Kind } from "./find.ts";

const DAY_MS = 86_400_000;
const LOOK_BACK_DAYS = 30;
const LOOK_AHEAD_DAYS = 21;
/** A question this old is probably forgotten. */
const QUIET_DAYS = 2;
const MAX_REPLIES = 2;
/** A bill can be worded like a return or a trial. Bills always ask. */
const BILL_WORDS = /\b(bills?|invoices?|payments?|balance)\b/i;

const TITLES: Record<Kind, (from: string) => string> = {
  trial: (from) => `Cancel the ${from} trial`, return: (from) => `Send back the ${from} order`, bill: (from) => `Pay the ${from} bill`,
};
const RHYMES: Record<Kind, string> = {
  trial: "Free now, but not long! I'll ring you a gong.",
  return: "It pinches your toes? Then back it goes!",
  bill: "",
};

export interface Gathered { mails: EmailHit[]; tasks: TodoTask[]; waiting: EmailHit[] }

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const today = (ctx: ChoreContext) => new Intl.DateTimeFormat("en-CA", { timeZone: ctx.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ctx.now());
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const nice = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

async function gather(ctx: ChoreContext): Promise<Gathered> {
  const { evidence, tasks, calendar } = ctx.connectors;
  const now = ctx.now().getTime();
  const recent = (m: EmailHit) => { const age = now - Date.parse(m.date); return age >= 0 && age <= LOOK_BACK_DAYS * DAY_MS; };
  const [found, questions, all, events] = await Promise.all([
    Promise.all(SEARCHES.map((word) => evidence.searchEmail(word))), evidence.searchEmail("?"), tasks.list(),
    calendar.list({ from: new Date(now - LOOK_BACK_DAYS * DAY_MS).toISOString(), to: new Date(now + LOOK_AHEAD_DAYS * DAY_MS).toISOString() }),
  ]);
  const mine = new Set(events.flatMap((e) => [
    ...(e.organizer.self ? [e.organizer.email] : []), ...e.attendees.filter((a) => a.self).map((a) => a.email),
  ]).map((email) => email.toLowerCase()));
  const sender = (m: EmailHit) => addresses(m.from).at(-1) ?? "";
  const mails = [...new Map(found.flat().map((m) => [m.id, m])).values()].filter((m) => recent(m) && !mine.has(sender(m)));

  const waiting: EmailHit[] = [];
  for (const m of questions.filter((q) => recent(q) && now - Date.parse(q.date) >= QUIET_DAYS * DAY_MS && addresses(q.to).some((a) => mine.has(a)) && !mine.has(sender(q)))) {
    const thread = await evidence.searchEmail(sender(m));
    const written = thread.filter((t) => mine.has(sender(t)) && addresses(t.to).includes(sender(m)));
    // Only people the owner has written to before, and only if nothing went back since.
    if (written.length > 0 && !written.some((t) => Date.parse(t.date) > Date.parse(m.date))) waiting.push(m);
  }
  return { mails, tasks: all, waiting };
}

function remind(mail: EmailHit, { kind, from, date, quote }: Deadline, ctx: ChoreContext): ProposedAction {
  const title = TITLES[kind](from);
  // A trial has to be stopped before the day it renews.
  const wanted = kind === "trial" ? addDays(date, -1) : date;
  const due = wanted < today(ctx) ? today(ctx) : wanted;
  return {
    idempotencyKey: `${ctx.nightId}:reminders:${mail.id}:add`, chore: "reminders", target: title,
    payload: { kind: "task.add", title, due, notes: `From the email "${mail.subject.replace(/\s+/g, " ").slice(0, 80)}".` },
    plain: `Add "${title}" to your to-dos for ${nice(due)}.`, rhyme: RHYMES[kind],
    reason: `The email says: "${quote}"`,
    evidence: [{ type: "email", sourceId: mail.id, url: mail.url, summary: mail.subject, observedAt: ctx.now().toISOString() }],
    confidence: 0.9, reversible: true, contactsPeople: false, sensitive: kind === "bill" || BILL_WORDS.test(quote), urgent: false,
  };
}

function answer(mail: EmailHit, ctx: ChoreContext): ProposedAction | null {
  const name = senderName(mail.from);
  const to = addresses(mail.from).at(-1);
  if (!name || !to) return null;
  const sent = nice(new Date(mail.date).toISOString().slice(0, 10));
  return {
    idempotencyKey: `${ctx.nightId}:reminders:${mail.id}:reply`, chore: "reminders", target: `A reply to ${name}`,
    payload: { kind: "message.freeform", to, subject: "Your question", text: `Hi ${name},\n\nI haven't forgotten your question. I'll answer properly soon. Sorry for the wait!` },
    plain: `Email ${name} to say you'll answer soon.`, rhyme: "They asked, then it snowed. A reply is still owed.",
    reason: `${name} asked you something on ${sent}, and I found no reply.`,
    evidence: [{ type: "email", sourceId: mail.id, url: mail.url, summary: mail.subject, observedAt: ctx.now().toISOString() }],
    confidence: 0.8, reversible: false, contactsPeople: true, sensitive: false, urgent: false,
    ask: { code: "other", detail: "I wrote this one myself." },
  };
}

/** Finds what is about to slip: trials, returns and bills with a date, and questions nobody answered. Plain code, so email text can't talk it into anything. */
export const reminders: Chore<Gathered> = {
  id: "reminders",
  title: "Before you forget",
  gather,

  async decide({ mails, tasks, waiting }, ctx) {
    const actions: ProposedAction[] = [];
    const skipped: SkippedItem[] = [];
    const last = addDays(today(ctx), LOOK_AHEAD_DAYS);
    for (const mail of mails) {
      const deadline = findDeadline(mail);
      if (!deadline || deadline.date < today(ctx) || deadline.date > last) continue;
      const action = remind(mail, deadline, ctx);
      if (actions.some((a) => sameTitle(a.target, action.target))) continue;
      if (tasks.some((t) => sameTitle(t.title, action.target))) skipped.push({ target: action.target, reason: "It's already on your list." });
      else actions.push(action);
    }
    return { actions: [...actions, ...waiting.slice(0, MAX_REPLIES).flatMap((m) => answer(m, ctx) ?? [])], skipped };
  },

  async act({ payload }, ctx) {
    const { tasks, mail } = ctx.connectors;
    if (payload.kind === "message.freeform") {
      await mail.send({ to: payload.to, ...emailText(payload) });
      return { undo: null };
    }
    if (payload.kind !== "task.add") throw new Error(`Cannot do ${payload.kind} here`);
    if ((await tasks.list()).some((t) => t.status === "open" && sameTitle(t.title, payload.title))) throw new ConflictError("That's already on your list.");
    const task = await tasks.add({ title: payload.title, notes: payload.notes, due: payload.due });
    return { undo: { taskId: task.id, updated: task.updated }, resultUrl: task.url };
  },

  async undo({ payload }, record, ctx) {
    if (payload.kind !== "task.add" || typeof record.taskId !== "string") throw new Error("A sent email can't be undone");
    const { tasks } = ctx.connectors;
    const task = await tasks.get(record.taskId);
    if (task.updated !== record.updated) throw new ConflictError(`"${payload.title}" changed since I added it`);
    await tasks.remove(task.id);
  },
};
