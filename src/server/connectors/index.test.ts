import { expect, test } from "vitest";
import { createFakes } from "./fakes.ts";
import { ConfigError, createConnectors, NotSetUpError } from "./index.ts";

test("a connector that isn't set up fails by name, only when used", async () => {
  const connectors = createConnectors({});
  await expect(connectors.calendar.get("x")).rejects.toThrow(new NotSetUpError("calendar"));
  await expect(connectors.discord.post("hi")).rejects.toThrow("Discord isn't set up yet");
  expect(await connectors.sheets).toBe(connectors.sheets);
});

test("sample data is used only for the connectors named", async () => {
  const { connectors: samples } = createFakes();
  const connectors = createConnectors({ SAMPLE_CONNECTORS: "calendar, tasks" }, { samples });
  expect(connectors.calendar).toBe(samples.calendar);
  expect(await connectors.tasks.list()).toEqual([]);
  await expect(connectors.sheets.read("s", "A1")).rejects.toThrow(NotSetUpError);
});

test("a sample beats a real client, and other clients are kept", () => {
  const real = createFakes().connectors;
  const { connectors: samples } = createFakes();
  const connectors = createConnectors({ SAMPLE_CONNECTORS: "calendar" }, { clients: real, samples });
  expect(connectors.calendar).toBe(samples.calendar);
  expect(connectors.github).toBe(real.github);
});

test("asking for a sample that doesn't exist stops startup", () => {
  expect(() => createConnectors({ SAMPLE_CONNECTORS: "mail" })).toThrow(ConfigError);
});

test("every malformed setting is reported at once, without its value", () => {
  const env = {
    GOOGLE_PROVIDER: "google", GOOGLE_CONNECTION_ID: "https://secret.example.com", GITHUB_REPO: "../etc", DEMO_MODE: "maybe",
    MAIL_ALLOWED_RECIPIENTS: "a@example.com, nope", SAMPLE_CONNECTORS: "calender",
  };
  const attempt = () => createConnectors(env);
  for (const key of Object.keys(env).slice(1)) expect(attempt).toThrow(key);
  expect(attempt).not.toThrow(/secret\.example/);
});

test("half a Google setup is refused", () => {
  expect(() => createConnectors({ GOOGLE_CONNECTION_ID: "conn_1" })).toThrow("must be set together");
});
