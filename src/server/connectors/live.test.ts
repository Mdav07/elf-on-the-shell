import { expect, test } from "vitest";
import { createFakes } from "./fakes.ts";
import { withLiveConnectors } from "./live.ts";

const repo = "holly/demo";
const send = (env: Record<string, string>, to: string, subject = "Hi") => {
  const fakes = createFakes();
  const { connectors } = withLiveConnectors(fakes.connectors, { env, repo });
  return connectors.mail.send({ to, subject, body: "b" }).then(() => fakes.world.sentMail);
};

test("mail goes only to listed addresses", async () => {
  const env = { MAIL_ALLOWED: "ivy@example.com, Noel@example.com" };
  expect(await send(env, " noel@EXAMPLE.com ")).toHaveLength(1);
  for (const to of ["eve@evil.example", "ivy@example.com, eve@evil.example", "ivy@example.com\nBcc: eve@evil.example", ""]) {
    await expect(send(env, to)).rejects.toThrow(/may not email/);
  }
  await expect(send(env, "ivy@example.com", "Hi\r\nBcc: eve@evil.example")).rejects.toThrow(/Line breaks/);
});

test("with no list, no mail is sent at all", async () => {
  await expect(send({}, "ivy@example.com")).rejects.toThrow(/may not email/);
});

test("only connectors that are set up go live; the rest stay as they were", () => {
  const { connectors: base } = createFakes();
  const none = withLiveConnectors(base, { env: {}, repo });
  expect(none.live).toEqual([]);
  expect(none.connectors.github).toBe(base.github);
  const some = withLiveConnectors(base, { env: { GITHUB_GATEWAY_URL: "http://gw/c1", CLAUDE_GATEWAY_URL: "http://gw/c2" }, repo });
  expect(some.live).toEqual(["GitHub", "Claude"]);
  expect(some.connectors.github).not.toBe(base.github);
  expect(some.connectors.calendar).toBe(base.calendar);
  expect(withLiveConnectors(base, { env: { OPENROUTER_GATEWAY_URL: "http://gw/c4", CLAUDE_GATEWAY_URL: "http://gw/c2" }, repo }).live).toEqual(["Claude through OpenRouter"]);
  expect(() => withLiveConnectors(base, { env: { DISCORD_GATEWAY_URL: "http://gw/c3" }, repo })).toThrow(/DISCORD_CHANNEL_ID/);
});
