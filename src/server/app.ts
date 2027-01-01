import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { z } from "zod";
import { TRUST_LEVELS, type InviteRules, type HouseState } from "../shared/types.ts";
import { getLatestReport, getSettings, getValue, saveSettings, setValue } from "./db/index.ts";
import { elfInput } from "./elf.ts";
import { ActionStateError, errorText, execute, getAction, refreshReport, refuse, undo } from "./gate/log.ts";
import { forget, forgetAll, learn, learnedKinds } from "./learned.ts";
import { contextFor, currentChore, isRunning, NightBusyError, recoverStaleNight, startNight, type RunnerDeps } from "./runner/index.ts";
import { audioResponse, readLetter } from "./voice.ts";
import { ConflictError } from "./connectors/types.ts";
import { CUSTOM_RULES } from "../shared/rule-presets.ts";

export interface DemoGuard {
  check(): { allowed: boolean; reason: "cooldown" | "cap" | null; nextRunAt: string | null; runsLeftToday: number };
  sampleData: boolean;
}
export interface AppDeps extends RunnerDeps {
  interpretRules(text: string): Promise<InviteRules>;
  /** False when Claude isn't connected. Ready-made rules still work, but typed ones can't be read. */
  canReadOwnWords?: boolean;
  demo: DemoGuard;
  /** In the public demo, each line of the rules must be one of these. Null means any text is fine. */
  allowedRuleTexts: readonly string[] | null;
}

const MAX_RULES = 1000;
/** One rule per line, tidied, so spacing and repeats can't fill the database with copies of the same rules. */
const tidyRules = (text: string) => [...new Set(text.split("\n").map((line) => line.trim()).filter(Boolean))].join("\n");
const interpretedKey = (text: string) => `rules.interpreted.${text}`;
const Onboarding = z.object({ trustLevel: z.enum(TRUST_LEVELS), inviteRules: z.object({ text: z.string().max(MAX_RULES) }), elf: z.unknown().optional() });
const RulesText = z.object({ text: z.string().trim().max(MAX_RULES) });
const Answer = z.object({ approve: z.boolean() });
const Forget = z.object({ kind: z.string().max(40) });

export function houseState(deps: AppDeps): HouseState {
  const { db } = deps;
  recoverStaleNight(db, (deps.now ?? (() => new Date()))());
  const last = db.prepare("SELECT status FROM runs ORDER BY started_at DESC, rowid DESC LIMIT 1").get() as { status: "running" | "done" | "failed" } | undefined;
  const report = getLatestReport(db);
  const demo = deps.demo.check();
  return {
    status: last?.status === "running" ? "running" : last?.status === "failed" ? "failed" : "idle",
    settings: getSettings(db), report: report && refreshReport(db, report),
    isReplay: report !== null && demo.reason === "cap", currentChore: currentChore(db), learned: learnedKinds(db), voice: deps.connectors.voice !== undefined,
    demo: { nextRunAt: demo.nextRunAt, runsLeftToday: demo.runsLeftToday, sampleData: deps.demo.sampleData },
  };
}

export function createApp(deps: AppDeps): Hono {
  const { db, log = console.error } = deps;
  const app = new Hono();
  app.use("*", secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:"], fontSrc: ["'self'", "data:"],
      objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
    },
    xFrameOptions: "DENY", referrerPolicy: "no-referrer",
  }));
  const choreFor = (id: string) => {
    const chore = deps.chores.find((c) => c.id === id);
    if (!chore) throw new Error(`No chore ${id}`);
    return chore;
  };
  const fail = (c: Context, error: string, status: 400 | 404 | 409 | 429 | 502 | 503) => c.json({ error }, status);
  const body = async <T>(c: Context, schema: z.ZodType<T>): Promise<T | null> => {
    const parsed = schema.safeParse(await c.req.json().catch(() => null));
    return parsed.success ? parsed.data : null;
  };
  const context = (runId: string) => {
    const run = db.prepare("SELECT night_id FROM runs WHERE id = ?").get(runId) as { night_id: string };
    return contextFor(deps, { runId, nightId: run.night_id });
  };

  app.use("/api/*", bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json({ error: "That's too much for one small elf." }, 413) }));
  // Browsers must send JSON here, which stops other sites from quietly submitting forms to the house.
  app.use("/api/*", async (c, next) => {
    if (c.req.method === "POST" && !c.req.header("content-type")?.startsWith("application/json")) return c.json({ error: "Please send JSON." }, 415);
    await next();
  });
  app.onError((error, c) => {
    if (error instanceof ActionStateError || error instanceof NightBusyError || error instanceof ConflictError) return c.json({ error: error.message }, 409);
    log(`Request failed: ${errorText(error)}`);
    return c.json({ error: "That didn't work, and the elf wrote it down. Please try again." }, 500);
  });

  app.get("/api/health", (c) => c.json({ ok: true }));
  app.get("/api/house", (c) => c.json(houseState(deps)));

  app.get("/api/letter/voice", async (c) => {
    const { voice } = deps.connectors;
    if (!voice) return fail(c, "I don't have a voice here.", 404);
    try {
      const audio = await readLetter(db, voice);
      return audio ? audioResponse(audio, c.req.header("range")) : fail(c, "There's no letter to read.", 404);
    } catch (error) {
      log(`Voice failed: ${errorText(error)}`);
      return fail(c, "I lost my voice. Please try again.", 502);
    }
  });

  app.post("/api/rules/interpret", async (c) => {
    const input = await body(c, RulesText);
    if (!input) return fail(c, `Please keep the rules under ${MAX_RULES} letters.`, 400);
    const text = tidyRules(input.text);
    const lines = text.split("\n");
    // One built rule each, so nobody can fill the shared house with combinations.
    if (deps.allowedRuleTexts && (!lines.every((line) => deps.allowedRuleTexts!.includes(line)) || lines.filter((line) => CUSTOM_RULES.has(line)).length > 1)) return fail(c, "In the demo house, please pick from the rules on the wall.", 400);
    const saved = getValue<InviteRules>(db, interpretedKey(text));
    if (saved) return c.json(saved);
    try {
      const rules = await deps.interpretRules(text);
      setValue(db, interpretedKey(text), rules);
      return c.json(rules);
    } catch (error) {
      log(`Rules failed: ${errorText(error)}`);
      if (deps.canReadOwnWords === false) return fail(c, "I need Claude to read your own words, and it isn't connected yet. The picture rules work without it.", 503);
      return fail(c, "I couldn't read those rules just now. Please try again.", 502);
    }
  });

  app.post("/api/onboarding", async (c) => {
    const input = await body(c, Onboarding);
    if (!input) return fail(c, "Something was missing from those choices.", 400);
    if (isRunning(db)) return fail(c, "The elf is already at work. Try again in the morning.", 409);
    // In the public demo everyone sees the same elf, so its name must come from the list.
    const elf = input.elf === undefined ? getSettings(db).elf : elfInput(deps.allowedRuleTexts === null).safeParse(input.elf).data;
    if (!elf) return fail(c, "I don't know that elf. Please pick a name and look from the shelf.", 400);
    const text = tidyRules(input.inviteRules.text);
    // Only the server's own reading of the rules is ever used, never one sent by the page.
    const rules = text === "" ? { text: "", interpretation: [] } : getValue<InviteRules>(db, interpretedKey(text));
    if (!rules) return fail(c, "Please check how I understood your rules first.", 409);
    const confirmedAt = (deps.now ?? (() => new Date()))().toISOString();
    saveSettings(db, { onboarded: true, trustLevel: input.trustLevel, inviteRules: { ...rules, confirmedAt }, elf });
    // The public house is shared, so a new visitor's elf starts with a blank page.
    if (deps.allowedRuleTexts) forgetAll(db);
    return c.json(houseState(deps));
  });

  app.post("/api/night", (c) => {
    if (!getSettings(db).onboarded) return fail(c, "Meet the elf first.", 409);
    recoverStaleNight(db, (deps.now ?? (() => new Date()))());
    if (isRunning(db)) return fail(c, "The elf is already at work.", 409);
    const demo = deps.demo.check();
    if (!demo.allowed) return fail(c, demo.reason === "cap" ? "The elf is all tuckered out for today." : "The elf is catching its breath.", 429);
    const { finished } = startNight(deps, { nightId: `demo-${crypto.randomUUID()}`, trigger: "demo" });
    finished.catch((error: unknown) => log(`Night failed: ${errorText(error)}`));
    return c.json(houseState(deps), 202);
  });

  app.post("/api/questions/:id", async (c) => {
    const input = await body(c, Answer);
    if (!input) return fail(c, "Please answer yes or no.", 400);
    const stored = getAction(db, c.req.param("id"));
    if (!stored) return fail(c, "I can't find that question.", 404);
    if (isRunning(db)) return fail(c, "The elf is already at work. Try again in the morning.", 409);
    if (input.approve) {
      const after = await execute(db, stored.id, "asked", choreFor(stored.chore), context(stored.runId));
      if (after.status === "asked") return fail(c, "That didn't go through. Your question is still here, so please try again.", 502);
    } else refuse(db, stored.id);
    return c.json(houseState(deps));
  });

  app.post("/api/actions/:id/undo", async (c) => {
    const stored = getAction(db, c.req.param("id"));
    if (!stored) return fail(c, "I can't find that.", 404);
    if (isRunning(db)) return fail(c, "The elf is already at work. Try again in the morning.", 409);
    await undo(db, stored.id, choreFor(stored.chore), context(stored.runId));
    learn(db, stored.action.payload.kind);
    return c.json(houseState(deps));
  });

  app.post("/api/learned/forget", async (c) => {
    const input = await body(c, Forget);
    if (!input) return fail(c, "I can't find that note.", 400);
    if (isRunning(db)) return fail(c, "The elf is already at work. Try again in the morning.", 409);
    forget(db, input.kind);
    return c.json(houseState(deps));
  });

  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));
  return app;
}
