import { expect, test } from "vitest";
import { createFakes } from "./fakes.ts";
import { createGoogleCalendar } from "./google-calendar.ts";
import { withLiveConnectors } from "./live.ts";
import { ConflictError, NotFoundError } from "./types.ts";

type Call = { url: string; body: { connected_account_id: string; version: string; arguments: Record<string, unknown> } };
const google = (extra: object = {}) => ({
  id: "e1", etag: '"1"', summary: "Cocoa", start: { dateTime: "2027-01-02T10:00:00-06:00" }, end: { dateTime: "2027-01-02T11:00:00-06:00" },
  organizer: { email: "me@example.com", self: true }, htmlLink: "https://calendar.example/e1", ...extra,
});
const ok = (data: unknown) => ({ successful: true, error: null, data });

/** Answers each call in turn. A thrown Error stands for a lost reply. */
function setup(...replies: unknown[]) {
  const calls: Call[] = [];
  const calendar = createGoogleCalendar({ baseUrl: "http://gw/composio/c1", accountId: "ca_1", fetch: async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return Response.json(reply);
  } });
  return { calendar, calls };
}
const tools = (calls: Call[]) => calls.map((c) => c.url.split("GOOGLECALENDAR_")[1]);
const to = { start: "2027-01-02T18:00:00.000Z", end: "2027-01-02T19:00:00.000Z" };
const moved = google({ etag: '"2"', start: { dateTime: "2027-01-02T12:00:00-06:00" }, end: { dateTime: "2027-01-02T13:00:00-06:00" } });

test("reads every page, wherever the reply puts the events", async () => {
  const { calendar, calls } = setup(
    ok({ items: [google()], nextPageToken: "p2", timeZone: "America/Chicago" }),
    ok({ response_data: { items: [google({ id: "e2", summary: undefined, start: { date: "2027-01-02" }, end: { date: "2027-01-03" } })] } }),
  );
  const events = await calendar.list({ from: "2027-01-02T06:00:00Z", to: "2027-01-03T06:00:00Z" });
  expect(events.map((e) => [e.id, e.title, e.allDay, e.timeZone])).toEqual([["e1", "Cocoa", false, "America/Chicago"], ["e2", "", true, "UTC"]]);
  expect(calls[0]!.url).toBe("http://gw/composio/c1/api/v3.1/tools/execute/GOOGLECALENDAR_EVENTS_LIST");
  expect(calls[0]!.body).toMatchObject({ connected_account_id: "ca_1", arguments: { singleEvents: true } });
  expect(calls[1]!.body.arguments.pageToken).toBe("p2");
});

test("never works from half a calendar or a reply it can't read", async () => {
  const endless = setup(...Array.from({ length: 10 }, () => ok({ items: [], nextPageToken: "more" })));
  await expect(endless.calendar.list({ from: to.start, to: to.end })).rejects.toThrow(/too many/);
  for (const bad of [ok({}), ok({ items: [{ id: "x" }] }), { successful: false, error: "rate limit", data: {} }, {}]) {
    await expect(setup(bad).calendar.list({ from: to.start, to: to.end })).rejects.toThrow();
  }
});

test("moves an event, and emails only when there are guests", async () => {
  const alone = setup(ok(google({ start: { dateTime: "2027-01-02T10:00:00-06:00", timeZone: "America/Chicago" } })), ok({}), ok(moved));
  expect((await alone.calendar.move("e1", to, '"1"')).etag).toBe('"2"');
  expect(tools(alone.calls)).toEqual(["EVENTS_GET", "PATCH_EVENT", "EVENTS_GET"]);
  expect(alone.calls[1]!.body.arguments).toEqual({ calendar_id: "primary", event_id: "e1", start_time: to.start, end_time: to.end, timezone: "America/Chicago", send_updates: "none" });
  const guests = { attendees: [{ email: "ivy@example.com", responseStatus: "accepted" }] };
  const shared = setup(ok(google(guests)), ok({}), ok({ ...moved, ...guests }));
  await shared.calendar.move("e1", to, '"1"');
  expect(shared.calls[1]!.body.arguments.send_updates).toBe("all");
});

test("leaves a changed or deleted event alone", async () => {
  const changed = setup(ok(google({ etag: '"9"' })));
  await expect(changed.calendar.move("e1", to, '"1"')).rejects.toThrow(ConflictError);
  expect(tools(changed.calls)).toEqual(["EVENTS_GET"]);
  await expect(setup({ successful: false, error: "404 Not Found", data: {} }).calendar.get("e1")).rejects.toThrow(NotFoundError);
  await expect(setup(ok({ id: "e1", etag: '"3"', status: "cancelled" })).calendar.get("e1")).rejects.toThrow(NotFoundError);
  await expect(setup(ok(google({ status: "cancelled" }))).calendar.get("e1")).rejects.toThrow(NotFoundError);
});

test("a lost reply counts as done only if the change really happened", async () => {
  expect((await setup(ok(google()), new Error("timed out"), ok(moved)).calendar.move("e1", to, '"1"')).etag).toBe('"2"');
  await expect(setup(ok(google()), new Error("timed out"), ok(google())).calendar.move("e1", to, '"1"')).rejects.toThrow("timed out");
});

test("answers an invitation for the owner only", async () => {
  const me = (responseStatus: string) => ok(google({ attendees: [{ email: "me@example.com", self: true, responseStatus }] }));
  const { calendar, calls } = setup(ok({}), me("accepted"));
  await calendar.setMyResponse("e1", "accepted");
  expect(calls[0]!.body.arguments).toMatchObject({ rsvp_response: "accepted", send_updates: "none" });
  await expect(setup(ok({}), me("needsAction")).calendar.setMyResponse("e1", "accepted")).rejects.toThrow(/not as expected/);
});

test("a real calendar is used only with an account and a private page", () => {
  const { connectors: base } = createFakes();
  const env = { COMPOSIO_GATEWAY_URL: "http://gw/c1", GOOGLE_CALENDAR_ACCOUNT: "ca_1" };
  expect(() => withLiveConnectors(base, { env, repo: "" })).toThrow(/private page/);
  expect(withLiveConnectors(base, { env: { ...env, GOOGLE_CALENDAR_ACCOUNT: "" }, repo: "" }).connectors.calendar).toBe(base.calendar);
  const on = withLiveConnectors(base, { env: { ...env, ELF_PRIVATE: "1" }, repo: "" });
  expect(on.live).toEqual(["Google Calendar"]);
  expect(on.connectors.calendar).not.toBe(base.calendar);
});
