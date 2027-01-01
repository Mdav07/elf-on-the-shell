import type { ChoreReport, HouseState, NightReport, ProposedAction, ReportedAction } from "../src/shared/types.ts";

const at = "2026-12-31T08:00:00Z";
const base = { confidence: 0.95, reversible: true, contactsPeople: false, sensitive: false, urgent: false };
const done = (id: string, action: ProposedAction, resultUrl?: string): ReportedAction => ({
  id, action, status: "done", canUndo: true, resultUrl,
  decision: { verdict: "allow", rule: "helper-reversible", explanation: "This can be undone." },
});

const chores: ChoreReport[] = [
  {
    chore: "signups", status: "ok", skipped: [],
    plain: "Added one swap idea to the potluck sheet: two people are bringing brownies and nobody has a main.",
    rhyme: "Brownies times two and no dinner in sight? I scribbled a swap in the soft candlelight.",
    actions: [done("a1", {
      ...base, idempotencyKey: "n1:signups:D4", chore: "signups", target: "Robin's brownies",
      payload: { kind: "sheet.suggest", sheetId: "signups", cells: [{ range: "D4", value: "Could you bring a main instead?" }] },
      plain: "Write a swap idea next to Robin's entry.", rhyme: "One brownie's a treat, but a stew can't be beat.",
      reason: "Ivy is also bringing brownies, and there is no main dish.",
      evidence: [{ type: "sheet", sourceId: "signups", summary: "Rows 2 and 4 both say Brownies", observedAt: at }],
    })],
  },
  {
    chore: "invites", status: "ok", skipped: [],
    plain: "Accepted Robotics Club build night. One event needs your answer.",
    rhyme: "Robots may enter, they're on the nice list. The sunrise mixer? I'd call that one missed.",
    actions: [
      done("a2", {
        ...base, idempotencyKey: "n1:invites:robotics", chore: "invites", target: "Robotics Club build night",
        payload: { kind: "calendar.admit", eventId: "robotics" }, plain: "Accept Robotics Club build night, Fri 6 PM.",
        rhyme: "Beep boop, come on in!", reason: "Your rule: always allow robotics.",
        evidence: [{ type: "rule", sourceId: "rule-2", summary: "Always allow robotics", observedAt: at }],
      }),
      {
        id: "q1", status: "asked", canUndo: false,
        decision: { verdict: "ask", rule: "contacts-people", explanation: "Declining tells the organizer." },
        action: {
          ...base, idempotencyKey: "n1:invites:early", chore: "invites", target: "Sunrise Networking Mixer",
          contactsPeople: true, urgent: true,
          payload: { kind: "calendar.decline", eventId: "early", templateId: "event-decline" },
          plain: "Decline Sunrise Networking Mixer, Fri 6:30 AM.", rhyme: "Half past six? Oh what a fright. Shall I tell them no, polite?",
          reason: "Your rule: nothing before 10 AM.",
          evidence: [{ type: "rule", sourceId: "rule-1", summary: "Nothing before 10 AM", observedAt: at }],
        },
      },
    ],
  },
  {
    chore: "todos", status: "ok", skipped: [{ target: "Return library books", reason: "No proof that it's done." }],
    plain: "Closed one to-do that was already done.", rhyme: "The form was long sent, so I laid it to rest, with a wee candy cane on its wee little chest.",
    actions: [done("a3", {
      ...base, idempotencyKey: "n1:todos:form", chore: "todos", target: "Send housing form to Ms. Frost",
      payload: { kind: "task.complete", taskId: "form" }, plain: "Mark \"Send housing form to Ms. Frost\" as done.",
      rhyme: "Signed, sealed, and sleighed.", reason: "You emailed the form on Dec 15.",
      evidence: [{ type: "email", sourceId: "m1", url: "https://mail.example.com/m1", summary: "Housing form, sent Dec 15", observedAt: at }],
    })],
  },
  {
    chore: "calendar", status: "ok", skipped: [], plain: "Moved your study block so it no longer overlaps Group project.",
    rhyme: "Crash, bang, jingle! Two plans in one spot. I nudged your study to a snug little slot.",
    actions: [done("a4", {
      ...base, idempotencyKey: "n1:calendar:study", chore: "calendar", target: "Study block",
      payload: { kind: "calendar.move", eventId: "study", etag: "study-1", start: "2027-01-01T16:30:00Z", end: "2027-01-01T17:30:00Z" },
      plain: "Move Study block from 3 PM to 4:30 PM on Friday.", rhyme: "Scoot, little block!", reason: "It overlapped Group project, and only you are on it.",
      evidence: [{ type: "event", sourceId: "group", summary: "Group project, 3:30 to 4:30 PM", observedAt: at }],
    })],
  },
  { chore: "code", status: "failed", skipped: [], actions: [], plain: "Could not reach GitHub, so nothing changed.", rhyme: "", error: "GitHub did not respond" },
];

export const nightReport: NightReport = {
  runId: "r1", nightId: "n1", trigger: "demo", trustLevel: "helper", startedAt: at, finishedAt: "2026-12-31T08:04:00Z",
  hidingSpot: "cookie-jar",
  prank: { id: "hat-on-lamp", plain: "The elf put a tiny hat on its own lamp.", rhyme: "The lamp looked chilly, so I gave it a hat. It's very distinguished. You're welcome for that." },
  greeting: "While you were snoring all snug in your bed, I did all your chores and ate gingerbread.",
  signOff: "With jingles and mischief, your elf",
  chores,
};

export const houseStates = {
  empty: { status: "idle", settings: { onboarded: true, trustLevel: "helper", inviteRules: null }, report: null, isReplay: false, currentChore: null, learned: [], demo: { nextRunAt: null, runsLeftToday: 20, sampleData: true } },
  morning: { status: "idle", settings: { onboarded: true, trustLevel: "helper", inviteRules: null }, report: nightReport, isReplay: false, currentChore: null, learned: [], demo: { nextRunAt: null, runsLeftToday: 19, sampleData: true } },
  running: { status: "running", settings: { onboarded: true, trustLevel: "helper", inviteRules: null }, report: nightReport, isReplay: false, currentChore: "todos", learned: [], demo: { nextRunAt: null, runsLeftToday: 18, sampleData: true } },
} satisfies Record<string, HouseState>;
