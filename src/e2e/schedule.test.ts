import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, test } from "vitest";
import { getLatestReport, openDb, saveSettings } from "../server/db/index.ts";

let folder: string;
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), "elf-")); });
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** The real command the schedule runs, with no accounts connected. */
async function night() {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, DB_PATH: join(folder, "elf.db") };
  return (await promisify(execFile)(process.execPath, ["--import", "tsx", "src/server/night.ts"], { env })).stdout;
}
const report = () => { const db = openDb(join(folder, "elf.db")); try { return getLatestReport(db); } finally { db.close(); } };

test("the scheduled night waits until someone has picked a trust level", async () => {
  expect(await night()).toContain("stayed asleep");
  expect(report()).toBeNull();
}, 20_000);

test("after that it runs once per date", async () => {
  const db = openDb(join(folder, "elf.db"));
  saveSettings(db, { onboarded: true, trustLevel: "helper", bouncerRules: null });
  db.close();
  await night();
  const first = report();
  expect(first).toMatchObject({ trigger: "schedule" });
  await night();
  expect(report()).toEqual(first);
}, 20_000);
