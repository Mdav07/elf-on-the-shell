const MINUTE = 60_000;

/** Wall-clock parts of an instant in a time zone. */
function local(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", weekday: "short", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(at);
  const text = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const n = (type: string) => Number(text(type));
  return { weekday: text("weekday"), year: n("year"), month: n("month"), day: n("day"), hour: n("hour"), minute: n("minute"), second: n("second") };
}

function offset(at: number, timeZone: string): number {
  const l = local(at, timeZone);
  return Date.UTC(l.year, l.month - 1, l.day, l.hour, l.minute, l.second) - Math.floor(at / 1000) * 1000;
}

/** The instant of a wall-clock time. If the clocks skip that time, the first moment after the gap. */
function instant(wall: number, timeZone: string): number {
  const first = wall - offset(wall, timeZone);
  const second = wall - offset(first, timeZone);
  return offset(second, timeZone) === offset(first, timeZone) ? second : Math.max(first, second);
}

export const WAKE_HOUR = 8;
export const BED_HOUR = 22;

export interface Day { from: number; to: number; wake: number; bed: number }

/** The local calendar day that is `daysAhead` after the one containing `at`. May be 23 or 25 hours long. */
export function dayOf(at: number, timeZone: string, daysAhead = 0): Day {
  const { year, month, day } = local(at, timeZone);
  const hour = (h: number, extra = 0) => instant(Date.UTC(year, month - 1, day + daysAhead + extra, h), timeZone);
  return { from: hour(0), to: hour(0, 1), wake: hour(WAKE_HOUR), bed: hour(BED_HOUR) };
}

/** "Fri 3 PM" or "Fri 3:30 PM". */
export function clock(at: number, timeZone: string): string {
  const { weekday, hour, minute } = local(at, timeZone);
  return `${weekday} ${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${hour < 12 ? "AM" : "PM"}`;
}

export const iso = (at: number) => new Date(at).toISOString().replace(".000Z", "Z");
export const minutes = (n: number) => n * MINUTE;
