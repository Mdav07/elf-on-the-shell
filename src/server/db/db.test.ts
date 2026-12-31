import { expect, test } from "vitest";
import { DEFAULT_ELF } from "../../shared/elf.ts";
import { getLatestReport, getSettings, openDb, saveSettings } from "./index.ts";

test("settings start with Helper and are saved", () => {
  const db = openDb();
  expect(getSettings(db)).toEqual({ onboarded: false, trustLevel: "helper", bouncerRules: null, elf: DEFAULT_ELF });
  saveSettings(db, { onboarded: true, trustLevel: "watch", bouncerRules: null });
  expect(getSettings(db).trustLevel).toBe("watch");
  expect(getLatestReport(db)).toBeNull();
});

test("only one night can run at a time", () => {
  const db = openDb();
  const start = db.prepare("INSERT INTO runs (id, night_id, trigger, status, started_at) VALUES (?, ?, 'demo', 'running', '2026-12-31')");
  start.run("a", "night-a");
  expect(() => start.run("b", "night-b")).toThrow(/UNIQUE/);
});
