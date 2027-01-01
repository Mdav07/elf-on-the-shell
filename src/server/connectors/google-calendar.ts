import { z } from "zod";
import { gateway, type Fetch } from "./gateway.ts";
import { ConflictError, NotFoundError, type CalendarClient, type CalendarEvent, type ResponseStatus } from "./types.ts";

/** Fixed, so a new version can't change what the elf's requests mean. */
const TOOLS_VERSION = "20261221_00";
const MAX_PAGES = 10;

const when = z.object({ date: z.string().optional(), dateTime: z.string().optional(), timeZone: z.string().optional() })
  .refine((t) => !Number.isNaN(Date.parse(t.dateTime ?? t.date ?? "")), "has no usable time")
  // Without one, the server would read the time in its own zone.
  .refine((t) => !t.dateTime || /(Z|[+-]\d\d:\d\d)$/i.test(t.dateTime), "has no offset");
const response = z.enum(["needsAction", "accepted", "tentative", "declined"]);
const eventShape = z.object({
  id: z.string().min(1), etag: z.string().min(1), status: z.enum(["confirmed", "tentative", "cancelled"]).default("confirmed"),
  summary: z.string().default(""), description: z.string().default(""), location: z.string().optional(),
  start: when, end: when, htmlLink: z.string().default(""),
  organizer: z.object({ email: z.string().default(""), self: z.boolean().default(false) }).default({ email: "", self: false }),
  attendees: z.array(z.object({
    email: z.string().default(""), displayName: z.string().optional(), self: z.boolean().optional(), responseStatus: response.default("needsAction"),
  })).default([]),
  attendeesOmitted: z.boolean().default(false), recurringEventId: z.string().optional(),
  eventType: z.string().default("default"), transparency: z.enum(["opaque", "transparent"]).default("opaque"),
});
const pageShape = z.object({ items: z.array(z.unknown()), nextPageToken: z.string().optional(), timeZone: z.string().optional() });
const replyShape = z.object({ successful: z.boolean(), error: z.unknown(), data: z.unknown() });

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Some tools put Google's answer straight in `data`, others one or two levels down. */
function unwrap(data: unknown, key: string): unknown {
  for (let value = data, depth = 0; isObject(value) && depth < 4; depth++) {
    if (key in value) return value;
    value = value.response_data ?? value.event_data;
  }
  throw new Error(`Google Calendar sent a reply without "${key}"`);
}

function toEvent(value: unknown, calendarZone = "UTC"): CalendarEvent {
  // Google strips a deleted event down to little more than its id.
  if (isObject(value) && value.status === "cancelled" && !value.start) throw new NotFoundError("That event was deleted");
  const e = eventShape.parse(value);
  // Always UTC, so the same moment reads the same after the person changes their time zone.
  const time = (t: z.infer<typeof when>) => t.dateTime ? new Date(t.dateTime).toISOString() : t.date!;
  return {
    id: e.id, etag: e.etag, title: e.summary, description: e.description, ...(e.location ? { location: e.location } : {}),
    start: time(e.start), end: time(e.end), allDay: !e.start.dateTime, timeZone: e.start.timeZone ?? calendarZone,
    status: e.status, organizer: e.organizer,
    attendees: e.attendees.map((a) => ({
      email: a.email, ...(a.displayName ? { name: a.displayName } : {}), ...(a.self ? { self: true } : {}), response: a.responseStatus,
    })),
    attendeesOmitted: e.attendeesOmitted, ...(e.recurringEventId ? { recurringEventId: e.recurringEventId } : {}),
    eventType: e.eventType, transparency: e.transparency, url: e.htmlLink,
  };
}

/** The person's main Google calendar, reached through their own Composio account and the Sprites gateway. */
export function createGoogleCalendar({ baseUrl, accountId, fetch: doFetch }: { baseUrl: string; accountId: string; fetch?: Fetch }): CalendarClient {
  const call = gateway("Google Calendar", baseUrl, doFetch);

  async function run(tool: string, args: Record<string, unknown>): Promise<unknown> {
    const reply = replyShape.parse(await call("POST", `/api/v3.1/tools/execute/GOOGLECALENDAR_${tool}`, {
      connected_account_id: accountId, version: TOOLS_VERSION, arguments: args,
    }).catch((error: unknown) => {
      // Here a 404 is about the connection or the tool. It says nothing about the event.
      if (!(error instanceof NotFoundError)) throw error;
      console.error(error.message);
      throw new Error("Google Calendar isn't connected properly");
    }));
    if (reply.successful) return reply.data;
    const why = (typeof reply.error === "string" ? reply.error : JSON.stringify(reply.error) ?? "").slice(0, 200);
    if (/\b(404|410)\b|not ?found/i.test(why) && !/account|connect|tool/i.test(why)) throw new NotFoundError("That event no longer exists");
    // Google's own words can hold private details, so they go to the log and not to the page.
    console.error(`Google Calendar ${tool} failed: ${why}`);
    throw new Error("Google Calendar couldn't do that just now");
  }

  async function get(id: string): Promise<CalendarEvent> {
    return toEvent(unwrap(await run("EVENTS_GET", { calendar_id: "primary", event_id: id }), "id"));
  }

  /** Reads the event back, because a request that timed out may still have gone through. */
  async function change(id: string, patch: Record<string, unknown>, done: (event: CalendarEvent) => boolean): Promise<CalendarEvent> {
    let failure: unknown, reply: unknown;
    try { reply = await run("PATCH_EVENT", { calendar_id: "primary", event_id: id, ...patch }); } catch (error) { failure = error; }
    const event = await get(id).catch((error: unknown) => {
      if (failure) throw failure;
      // The change went through, so its own reply will do. Calling this a failure would lose the undo.
      try { return toEvent(unwrap(reply, "id")); } catch { throw error; }
    });
    if (event.id === id && event.status !== "cancelled" && done(event)) return event;
    throw failure ?? new Error("Google Calendar accepted the change, but the event is not as expected");
  }

  return {
    async list({ from, to }) {
      const events: CalendarEvent[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const data = pageShape.parse(unwrap(await run("EVENTS_LIST", {
          calendarId: "primary", timeMin: from, timeMax: to, singleEvents: true, orderBy: "startTime", ...(pageToken ? { pageToken } : {}),
        }), "items"));
        events.push(...data.items.filter((item) => !isObject(item) || item.status !== "cancelled").map((item) => toEvent(item, data.timeZone)));
        if (!data.nextPageToken) return events;
        pageToken = data.nextPageToken;
      }
      // Half a calendar would make busy times look free.
      throw new Error("There are too many events to read safely");
    },
    get,
    async move(id, { start, end }, etag) {
      // The tool can't make Google check the etag, so check right before the change.
      const event = await get(id);
      if (event.etag !== etag) throw new ConflictError("That event changed since I last looked, so I left it alone.");
      const shared = event.attendeesOmitted || event.attendees.some((a) => !a.self);
      return change(id, { start_time: start, end_time: end, send_updates: shared ? "all" : "none" },
        (e) => Date.parse(e.start) === Date.parse(start) && Date.parse(e.end) === Date.parse(end));
    },
    setMyResponse: (id: string, answer: ResponseStatus) =>
      change(id, { rsvp_response: answer, send_updates: "none" }, (e) => e.attendees.find((a) => a.self)?.response === answer),
  };
}
