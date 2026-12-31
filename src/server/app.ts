import { Hono } from "hono";
import type { HouseState } from "../shared/types.ts";
import { getLatestReport, getSettings, type Db } from "./db/index.ts";

export function houseState(db: Db): HouseState {
  const running = db.prepare("SELECT 1 FROM runs WHERE status = 'running'").get();
  return {
    status: running ? "running" : "idle", settings: getSettings(db), report: getLatestReport(db),
    isReplay: false, currentChore: null, demo: { nextRunAt: null, runsLeftToday: 0 },
  };
}

export function createApp(db: Db): Hono {
  const app = new Hono();
  app.get("/api/health", (c) => c.json({ ok: true }));
  app.get("/api/house", (c) => c.json(houseState(db)));
  return app;
}
