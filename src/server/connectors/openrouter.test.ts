import { expect, test } from "vitest";
import { createModel } from "./model.ts";
import { OPENROUTER_MODEL, openRouterFetch } from "./openrouter.ts";

const base = "http://gw/openrouter/c1";
const reply = { id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: '{"ok":true}' }], usage: { input_tokens: 1, output_tokens: 1 } };

test.each(["/v1/messages", "/messages", "/api/v1/messages"])("finds OpenRouter at %s, remembers it, and never sends the placeholder key", async (right) => {
  const calls: { url: string; key: string | null; model: string }[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, key: new Headers(init.headers).get("x-api-key"), model: JSON.parse(String(init.body)).model });
    return url === base + right ? Response.json(reply) : Response.json({ error: "no" }, { status: 404 });
  }) as typeof fetch;
  const model = createModel({ baseUrl: base, model: OPENROUTER_MODEL, fetch: openRouterFetch(base, fake) });
  const ask = () => model.json({ name: "t", system: "s", prompt: "p", parse: (v) => v });
  expect(await ask()).toEqual({ ok: true });
  const first = calls.length;
  await ask();
  expect(calls.length).toBe(first + 1);
  expect(calls.at(-1)).toEqual({ url: base + right, key: null, model: OPENROUTER_MODEL });
  expect(calls.every((c) => c.key === null)).toBe(true);
});
