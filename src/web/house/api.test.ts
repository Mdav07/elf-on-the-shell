import { afterEach, expect, test, vi } from "vitest";
import { api } from "./api.ts";

const respond = (body: string, status = 200) => {
  const fetch = vi.fn(async (_path: string, _init?: RequestInit) => new Response(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

test("every POST sends JSON, even with nothing to say", async () => {
  const fetch = respond("{}");
  await api.makeNight();
  await api.undo("a/1");
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(["/api/night", "/api/actions/a%2F1/undo"]);
  for (const [, init] of fetch.mock.calls) expect(init).toMatchObject({ method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
});

test("shows the server's own words when it says no", async () => {
  respond(JSON.stringify({ error: "The elf is already at work." }), 409);
  await expect(api.makeNight()).rejects.toMatchObject({ message: "The elf is already at work.", status: 409 });
});

test("stays friendly when the answer isn't JSON or never comes", async () => {
  respond("<html>Bad gateway</html>", 502);
  await expect(api.house()).rejects.toThrow("I can't reach the house");
  vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
  await expect(api.house()).rejects.toThrow("I can't reach the house");
});
