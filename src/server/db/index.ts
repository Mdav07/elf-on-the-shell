import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { ElfProfile } from "../../shared/elf.ts";
import type { ActionStatus, ChoreId, Decision, NightReport, ProposedAction, Settings } from "../../shared/types.ts";
import type { UndoRecord } from "../chores/types.ts";
import { readElf } from "../elf.ts";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY, night_id TEXT NOT NULL UNIQUE,
  trigger TEXT NOT NULL CHECK (trigger IN ('schedule','demo')),
  status TEXT NOT NULL CHECK (status IN ('running','done','failed')),
  started_at TEXT NOT NULL, finished_at TEXT, report TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_running_night ON runs(status) WHERE status = 'running';
CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY, idempotency_key TEXT NOT NULL UNIQUE,
  run_id TEXT NOT NULL REFERENCES runs(id), chore TEXT NOT NULL,
  status TEXT NOT NULL, action TEXT NOT NULL, decision TEXT NOT NULL,
  undo TEXT, result_url TEXT, error TEXT, updated_at TEXT NOT NULL
);
`;

export type Db = DatabaseSync;

export function openDb(path = ":memory:"): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

/** Small JSON values: settings, demo counters and similar. Prefix keys with your area, like "demo.cooldown". */
export function getValue<T>(db: Db, key: string): T | null {
  const row = db.prepare("SELECT value FROM kv WHERE key = ?").get(key) as { value: string } | undefined;
  return row ? (JSON.parse(row.value) as T) : null;
}
export function setValue(db: Db, key: string, value: unknown): void {
  db.prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, JSON.stringify(value));
}

const DEFAULT_SETTINGS: Settings = { onboarded: false, trustLevel: "helper", bouncerRules: null };
export function getSettings(db: Db): Settings & { elf: ElfProfile } {
  const saved = getValue<Settings>(db, "settings") ?? DEFAULT_SETTINGS;
  return { ...saved, elf: readElf(saved.elf) };
}
export const saveSettings = (db: Db, settings: Settings): void => setValue(db, "settings", settings);

/** Latest finished night. */
export function getLatestReport(db: Db): NightReport | null {
  const row = db.prepare("SELECT report FROM runs WHERE status = 'done' AND report IS NOT NULL ORDER BY finished_at DESC LIMIT 1")
    .get() as { report: string } | undefined;
  return row ? (JSON.parse(row.report) as NightReport) : null;
}

export interface StoredAction {
  id: string; runId: string; chore: ChoreId; status: ActionStatus | "ready" | "acting" | "undoing";
  action: ProposedAction; decision: Decision; undo: UndoRecord | null; resultUrl?: string; error?: string;
}
