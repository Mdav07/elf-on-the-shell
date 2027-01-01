/**
 * A local stand-in for Composio's Google Calendar tools, for tests only. It answers
 * POST /api/v3.1/tools/execute/<TOOL> the way the docs describe, with events in Google's own format.
 * Assumed, because Composio's docs don't show it: `data` holds Google's reply as is.
 */
export const ME = "holly@example.com";
export const BASE = "http://gw/calendar/c1", ACCOUNT = "ca_holly";

export type Answer = "needsAction" | "declined" | "tentative" | "accepted";
export interface GoogleTime { dateTime?: string; date?: string; timeZone?: string }
export interface GoogleGuest { email: string; self?: boolean; organizer?: boolean; responseStatus: Answer; displayName?: string; resource?: boolean }
export interface GoogleEvent {
  id: string; status?: string; etag?: string; summary?: string; description?: string; location?: string; htmlLink?: string;
  start?: GoogleTime; end?: GoogleTime; organizer?: { email?: string; self?: boolean; displayName?: string };
  attendees?: GoogleGuest[]; attendeesOmitted?: boolean; recurringEventId?: string; recurrence?: string[];
  eventType?: string; transparency?: string; visibility?: string; updated?: string;
}

export const LIST = "GOOGLECALENDAR_EVENTS_LIST", GET = "GOOGLECALENDAR_EVENTS_GET", PATCH = "GOOGLECALENDAR_PATCH_EVENT";
export interface Call { tool: string; args: Record<string, unknown>; headers: Headers }

/** What goes wrong with one call. "lost" and "garbled" happen after the work is done; the rest happen instead of it. */
export type Trouble =
  | { kind: "lost" } | { kind: "garbled"; reply: unknown } | { kind: "never-arrived" }
  | { kind: "http"; status: number; body?: string } | { kind: "unsuccessful"; error: string; status?: number };

const at = (t: GoogleTime) => Date.parse(t.dateTime ?? `${t.date}T00:00:00Z`);
const DAY_MS = 86_400_000;

/** The same moment written the way Google writes it: local time with an offset. */
export function inZone(moment: string | number, timeZone: string): string {
  const time = new Date(moment);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "longOffset",
  }).formatToParts(time).map((p) => [p.type, p.value]));
  const offset = parts.timeZoneName === "GMT" ? "Z" : parts.timeZoneName!.replace("GMT", "");
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
}

/** An event the user made. */
export const mine = (id: string, summary: string, start: string, end: string, more: Partial<GoogleEvent> = {}): GoogleEvent => ({
  id, summary, start: { dateTime: start }, end: { dateTime: end }, organizer: { email: ME, self: true }, ...more,
});
/** An event someone else made, with the user on the guest list. */
export const theirs = (id: string, summary: string, start: string, end: string, from: string, answer: Answer = "needsAction", more: Partial<GoogleEvent> = {}): GoogleEvent => ({
  id, summary, start: { dateTime: start }, end: { dateTime: end }, organizer: { email: from },
  attendees: [{ email: from, organizer: true, responseStatus: "accepted" }, { email: ME, self: true, responseStatus: answer }], ...more,
});

export interface MessyOptions { timeZone?: string; pageSize?: number; /** Put an empty page in the middle, as Google sometimes does. */ emptyPage?: boolean }

export function messyCalendar(seed: GoogleEvent[], { timeZone: firstZone = "America/Chicago", pageSize = 250, emptyPage = false }: MessyOptions = {}) {
  let timeZone = firstZone;
  let version = 0;
  const stamp = (e: GoogleEvent) => Object.assign(e, { etag: `"${3000 + ++version}"` });
  const events: GoogleEvent[] = structuredClone(seed).map(stamp);
  const calls: Call[] = [];
  const troubles: { tool: string; trouble: Trouble }[] = [];
  /** Runs just before a call is answered, to change things behind the elf's back. */
  let before: ((call: Call) => void) | undefined;

  const shown = (e: GoogleEvent, zone: string): GoogleEvent => {
    const time = (t?: GoogleTime): GoogleTime | undefined => (t?.dateTime ? { dateTime: inZone(t.dateTime, zone), timeZone: t.timeZone ?? timeZone } : t);
    const full = { kind: "calendar#event", status: "confirmed", eventType: "default", htmlLink: `https://www.google.com/calendar/event?eid=${e.id}`, ...e };
    return structuredClone({ ...full, ...(e.start && { start: time(e.start) }), ...(e.end && { end: time(e.end) }) });
  };
  const ok = (data: unknown) => Response.json({ data, error: null, successful: true, log_id: "log_1" });
  const refused = (status: number, message: string) =>
    Response.json({ data: { status_code: status, message }, error: message, successful: false, log_id: "log_1" });
  const find = (id: unknown) => events.find((e) => e.id === id);

  /** Weekly or daily series, expanded the way singleEvents does it. */
  function expand(e: GoogleEvent, from: number, to: number): GoogleEvent[] {
    const rule = e.recurrence?.find((r) => r.startsWith("RRULE:"));
    if (!rule) return [e];
    const step = rule.includes("FREQ=DAILY") ? DAY_MS : 7 * DAY_MS;
    const out: GoogleEvent[] = [];
    for (let shift = 0; at(e.start!) + shift < to; shift += step) {
      if (at(e.end!) + shift <= from) continue;
      const start = new Date(at(e.start!) + shift).toISOString(), end = new Date(at(e.end!) + shift).toISOString();
      const id = `${e.id}_${start.replace(/[-:]|\.000/g, "")}`;
      if (find(id)) continue; // This one was changed on its own.
      const { recurrence: _series, ...rest } = e;
      out.push({ ...rest, id, recurringEventId: e.id, start: { dateTime: start }, end: { dateTime: end } });
    }
    return out;
  }
  const findAny = (id: string): GoogleEvent | undefined => {
    const series = find(id.split("_")[0]!);
    return find(id) ?? (series?.recurrence ? expand(series, at(series.start!), at(series.start!) + 400 * DAY_MS).find((e) => e.id === id) : undefined);
  };

  function list(a: Record<string, unknown>): Response {
    const from = a.timeMin === undefined ? -Infinity : Date.parse(String(a.timeMin));
    const to = a.timeMax === undefined ? from + 400 * DAY_MS : Date.parse(String(a.timeMax));
    if (Number.isNaN(from) || Number.isNaN(to) || from >= to) return refused(400, "The specified time range is empty.");
    const single = a.singleEvents === true;
    const found = events
      .flatMap((e) => (single && e.start ? expand(e, from, to) : [e]))
      .filter((e) => (e.status !== "cancelled" || a.showDeleted === true || !e.start) && (!e.start || !e.end || (at(e.start) < to && at(e.end) > from)));
    if (a.orderBy === "startTime") found.sort((x, y) => (x.start ? at(x.start) : 0) - (y.start ? at(y.start) : 0));
    const pages: GoogleEvent[][] = [];
    for (let i = 0; i < found.length || i === 0; i += pageSize) pages.push(found.slice(i, i + pageSize));
    if (emptyPage) pages.splice(1, 0, []);
    const index = a.pageToken === undefined ? 0 : pages.findIndex((_, i) => a.pageToken === `page~${i}=`);
    if (index < 0) return refused(400, "Invalid page token value.");
    const zone = typeof a.timeZone === "string" ? a.timeZone : timeZone;
    return ok({
      kind: "calendar#events", summary: ME, timeZone, accessRole: "owner", items: pages[index]!.map((e) => shown(e, zone)),
      ...(index + 1 < pages.length ? { nextPageToken: `page~${index + 1}=` } : { nextSyncToken: "sync" }),
    });
  }

  function patch(a: Record<string, unknown>): Response {
    const known = findAny(String(a.event_id));
    if (!known || known.status === "cancelled") return refused(404, "Not Found");
    const next = structuredClone(known);
    if (a.rsvp_response !== undefined) {
      const self = next.attendees?.find((g) => g.self);
      if (!self || (next.eventType ?? "default") !== "default") return refused(400, "RSVP is not supported for this event.");
      self.responseStatus = a.rsvp_response as Answer;
    }
    if (Array.isArray(a.attendees)) next.attendees = a.attendees.map((email) => ({ email: String(email), responseStatus: "needsAction" }));
    if (a.start_time !== undefined || a.end_time !== undefined) {
      const length = at(next.end!) - at(next.start!);
      const start = a.start_time === undefined ? at(next.start!) : Date.parse(String(a.start_time));
      const end = a.end_time === undefined ? start + length : Date.parse(String(a.end_time));
      if (!(end > start)) return refused(400, "The specified time range is empty.");
      next.start = { dateTime: new Date(start).toISOString() }; next.end = { dateTime: new Date(end).toISOString() };
    }
    for (const field of ["summary", "description", "location", "status"] as const) if (a[field] !== undefined) next[field] = String(a[field]);
    stamp(next);
    const index = events.findIndex((e) => e.id === next.id);
    if (index < 0) events.push(next); else events[index] = next;
    return ok(shown(next, timeZone));
  }

  const fetchIt = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input instanceof Request ? input.url : input);
    const tool = url.replace(`${BASE}/api/v3.1/tools/execute/`, "");
    if (init.method !== "POST" || ![LIST, GET, PATCH].includes(tool)) return Response.json({ error: { message: "Tool not found" } }, { status: 404 });
    const body = JSON.parse(String(init.body)) as { connected_account_id?: string; arguments?: Record<string, unknown> };
    // Any other account would be somebody else's calendar.
    if (body.connected_account_id !== ACCOUNT) return Response.json({ error: { message: "No connected account found" } }, { status: 400 });
    const args = body.arguments ?? {};
    const call: Call = { tool, args, headers: new Headers(init.headers) };
    calls.push(call);
    before?.(call);
    const planned = troubles.findIndex((t) => t.tool === tool);
    const trouble = planned < 0 ? undefined : troubles.splice(planned, 1)[0]!.trouble;
    if (trouble?.kind === "never-arrived") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    if (trouble?.kind === "http") return new Response(trouble.body ?? JSON.stringify({ error: { message: "Too many requests" } }), { status: trouble.status });
    if (trouble?.kind === "unsuccessful") return refused(trouble.status ?? 500, trouble.error);
    const event = tool === GET ? findAny(String(args.event_id)) : undefined;
    const reply = tool === LIST ? list(args) : tool === PATCH ? patch(args) : event ? ok(shown(event, timeZone)) : refused(404, "Not Found");
    if (trouble?.kind === "lost") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    if (trouble?.kind === "garbled") return typeof trouble.reply === "string" ? new Response(trouble.reply) : Response.json(trouble.reply);
    return reply;
  }) as typeof fetch;

  return {
    events, calls, fetch: fetchIt,
    /** The next `times` calls to this tool go wrong. */
    trouble(tool: string, trouble: Trouble, times = 1) { for (let i = 0; i < times; i++) troubles.push({ tool, trouble }); },
    /** The user travels and changes the calendar's time zone. Nothing moves, but every time is written differently. */
    useZone(zone: string) { timeZone = zone; },
    onCall(hook: ((call: Call) => void) | undefined) { before = hook; },
    event(id: string): GoogleEvent { const e = findAny(id); if (!e) throw new Error(`No event ${id}`); return e; },
    /** Someone changes an event by hand, so it gets a new etag. */
    edit(id: string, change: Partial<GoogleEvent>) { stamp(Object.assign(find(id)!, change)); },
    patches: () => calls.filter((c) => c.tool === PATCH).map((c) => c.args),
    answer: (id: string) => findAny(id)?.attendees?.find((g) => g.self)?.responseStatus,
    /** Start and end as plain UTC moments. */
    times(id: string) { const e = findAny(id)!; return [new Date(at(e.start!)).toISOString(), new Date(at(e.end!)).toISOString()]; },
  };
}
export type MessyCalendar = ReturnType<typeof messyCalendar>;
