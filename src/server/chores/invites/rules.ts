import type { CalendarEvent } from "../../connectors/types.ts";

/**
 * Each rule has one exact sentence. The person confirms the sentence, and the night run reads the rule back
 * from that same sentence, so what they agreed to is always what the elf enforces.
 */
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export type Day = (typeof DAYS)[number];
export type Effect = "yes" | "no" | "ask";
export type Condition =
  /** Minutes after midnight, in the person's time zone. */
  | { type: "startsBefore" | "startsAfter" | "endsAfter"; minutes: number }
  | { type: "title"; words: string[] }
  | { type: "from"; email: string }
  | { type: "days"; days: Day[] }
  | { type: "longerThan"; minutes: number };
/** Every condition must match. No conditions means every event. */
export interface Rule { effect: Effect; conditions: Condition[] }

const EFFECT: Record<Effect, string> = { yes: "Say yes to", no: "Say no to", ask: "Ask you about" };
const TIMES = { startsBefore: "starting before", startsAfter: "starting at or after", endsAfter: "ending after" } as const;
const UNSUPPORTED = "I can't use this one yet: ";

const clock = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
const orList = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`);

function phrase(c: Condition): string {
  switch (c.type) {
    case "title": return `with ${orList(c.words.map((w) => `"${w}"`))} in the title`;
    case "from": return `from ${c.email}`;
    case "days": return `on ${orList(c.days)}`;
    case "longerThan": return `longer than ${c.minutes} minutes`;
    default: return `${TIMES[c.type]} ${clock(c.minutes)}`;
  }
}
export const ruleToSentence = (rule: Rule): string =>
  `${EFFECT[rule.effect]} ${rule.conditions.length ? `events ${rule.conditions.map(phrase).join(" and ")}` : "all events"}.`;
export const unsupportedSentence = (text: string): string => `${UNSUPPORTED}"${text.replace(/\s+/g, " ").replace(/"/g, "'").slice(0, 200)}"`;

const DAY = `(?:${DAYS.join("|")})`;
const PARTS: [RegExp, (m: RegExpExecArray) => Condition][] = [
  [/^(starting before|starting at or after|ending after) (\d{1,2}):(\d\d) (AM|PM)/, (m) => ({
    type: (Object.keys(TIMES) as (keyof typeof TIMES)[]).find((k) => TIMES[k] === m[1])!,
    minutes: (Number(m[2]) % 12) * 60 + Number(m[3]) + (m[4] === "PM" ? 720 : 0),
  })],
  [/^with ("[^"]+"(?:(?:, | or )"[^"]+")*) in the title/, (m) => ({ type: "title", words: [...m[1]!.matchAll(/"([^"]+)"/g)].map((w) => w[1]!) })],
  [/^from ([^\s@]+@[^\s@]+?)(?=\.$| and )/, (m) => ({ type: "from", email: m[1]! })],
  [new RegExp(`^on (${DAY}(?:(?:, | or )${DAY})*)`), (m) => ({ type: "days", days: m[1]!.split(/, | or /) as Day[] })],
  [/^longer than (\d+) minutes/, (m) => ({ type: "longerThan", minutes: Number(m[1]) })],
];

/** null for a line the person was told the elf can't use. Throws for anything it doesn't recognize. */
export function sentenceToRule(sentence: string): Rule | null {
  if (sentence.startsWith(UNSUPPORTED)) return null;
  const bad = () => new Error(`I don't recognize this rule: ${sentence}`);
  const effect = (Object.keys(EFFECT) as Effect[]).find((e) => sentence.startsWith(`${EFFECT[e]} `));
  if (!effect) throw bad();
  let rest = sentence.slice(EFFECT[effect].length + 1);
  if (rest === "all events.") return { effect, conditions: [] };
  if (!rest.startsWith("events ")) throw bad();
  rest = rest.slice("events ".length);
  const conditions: Condition[] = [];
  for (;;) {
    let m: RegExpExecArray | null = null;
    for (const [pattern, build] of PARTS) {
      m = pattern.exec(rest);
      if (m) { conditions.push(build(m)); break; }
    }
    if (!m) throw bad();
    rest = rest.slice(m[0].length);
    if (rest === ".") return { effect, conditions };
    if (!rest.startsWith(" and ")) throw bad();
    rest = rest.slice(" and ".length);
  }
}

function localStart(event: CalendarEvent, timeZone: string): { day: Day; minutes: number } {
  // An all-day event is a date, not a moment, so it must not shift with the time zone.
  const zone = event.allDay ? "UTC" : timeZone;
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(event.start));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { day: get("weekday") as Day, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasWord = (title: string, word: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, "iu").test(title);

export function matches(rule: Rule, event: CalendarEvent, timeZone: string): boolean {
  const start = localStart(event, timeZone);
  const length = (Date.parse(event.end) - Date.parse(event.start)) / 60_000;
  return rule.conditions.every((c) => {
    switch (c.type) {
      case "startsBefore": return !event.allDay && start.minutes < c.minutes;
      case "startsAfter": return !event.allDay && start.minutes >= c.minutes;
      case "endsAfter": return !event.allDay && start.minutes + length > c.minutes;
      case "title": return c.words.some((w) => hasWord(event.title, w));
      case "from": return event.organizer.email.toLowerCase() === c.email.toLowerCase();
      case "days": return c.days.includes(start.day);
      case "longerThan": return length > c.minutes;
    }
  });
}
