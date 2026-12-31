import { afterEach, describe, expect, test, vi } from "vitest";
import { demoWorld } from "../../../../fixtures/world.ts";
import { createFakes, type FakeWorld } from "../../connectors/fakes.ts";
import { ConflictError, type EmailHit, type TodoTask } from "../../connectors/types.ts";
import type { ChoreContext } from "../types.ts";
import { coroner } from "./index.ts";

const judged = (extra: object = {}) => ({
  verdict: "not-done", evidenceKey: null, quote: null, confidence: 0.95, firstStep: null, sensitive: false, ...extra,
});
const PROOF = judged({ verdict: "done", evidenceKey: "email:m1", quote: "the signed housing form is attached" });

/** `answers` maps a to-do title to the model's reply about it. */
function setup(answers: Record<string, unknown>, change: (world: FakeWorld) => void = () => {}) {
  const world = demoWorld();
  world.events.push({ ...world.events[0]!, id: "past", title: "Snow day", start: "2026-12-05T10:00:00Z", end: "2026-12-05T11:00:00Z" });
  change(world);
  let clock = Date.parse("2026-12-31T08:00:00Z");
  const now = () => new Date(clock);
  const seen: Record<string, string>[] = [];
  const fakes = createFakes(world, {
    now,
    model: {
      "coroner.judge": ({ untrusted }: { untrusted?: Record<string, string> }) => {
        seen.push(untrusted!);
        return answers[JSON.parse(untrusted!.todo!).title] ?? judged();
      },
    },
  });
  const ctx: ChoreContext = {
    runId: "r1", nightId: "n1", now, timeZone: "UTC", connectors: fakes.connectors,
    settings: { onboarded: true, trustLevel: "helper", bouncerRules: null },
    config: { potluckSheetId: "", potluckRange: "", repo: "", repoTestCommand: "", repoMaxFiles: 1, repoMaxChangedLines: 1 },
  };
  const plan = async () => coroner.decide(await coroner.gather(ctx), ctx);
  return { ...fakes, ctx, plan, seen, tick: () => { clock += 60_000; } };
}
const FORM = "Send housing form to Ms. Frost";
const ESSAY = "Write entire history essay";
const todo = (title: string, extra: Partial<TodoTask> = {}): TodoTask =>
  ({ id: "x", title, notes: "", status: "open", updated: "2026-12-01T00:00:00Z", url: "https://tasks.example.com/x", ...extra });
const mail = (extra: Partial<EmailHit>): EmailHit =>
  ({ id: "z", from: "someone@example.com", to: "holly@example.com", date: "2026-12-20T00:00:00Z", subject: "", body: "", url: "https://mail.example.com/z", ...extra });

describe("closing", () => {
  test("closes a to-do with a quoted, linked email the owner sent", async () => {
    const { plan } = setup({ [FORM]: PROOF });
    const { actions, skipped } = await plan();
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      payload: { kind: "task.complete", taskId: "form" }, reversible: true, idempotencyKey: "n1:coroner:form:complete",
      evidence: [{ sourceId: "m1", url: "https://mail.example.com/m1" }],
    });
    expect(actions[0]!.ask).toBeUndefined();
    expect(actions[0]!.reason).toContain("Dec 15");
    expect(skipped.map((s) => s.target)).toEqual([ESSAY, "Return library books"]);
  });

  test.each([
    ["an invented quote", { ...PROOF, quote: "Ms. Frost confirmed she received it" }],
    ["evidence that was never found", { ...PROOF, evidenceKey: "email:made-up" }],
    ["no quote", { ...PROOF, quote: null }],
  ])("does nothing with %s", async (_name, answer) => {
    expect((await setup({ [FORM]: answer }).plan()).actions).toEqual([]);
  });

  test("rejects evidence that belongs to a different to-do", async () => {
    const { plan } = setup({ "Return library books": PROOF });
    expect((await plan()).actions).toEqual([]);
  });
});

test("knows the owner's own email from upcoming events alone", async () => {
  const { plan } = setup({ [FORM]: PROOF }, (w) => { w.events = w.events.filter((e) => e.id !== "past"); });
  expect((await plan()).actions[0]!.ask).toBeUndefined();
});

describe("asking", () => {
  const askCode = async (answer: unknown, change?: (w: FakeWorld) => void, title = FORM) =>
    (await setup({ [title]: answer }, change).plan()).actions[0]?.ask?.code;

  test("partial or low-confidence evidence", async () => {
    expect(await askCode({ ...PROOF, verdict: "partial" })).toBe("partial-evidence");
    expect(await askCode({ ...PROOF, confidence: 0.5 })).toBe("partial-evidence");
  });

  test("an email older than the last change to the to-do", async () => {
    expect(await askCode(PROOF, (w) => { w.tasks[0]!.updated = "2026-12-16T00:00:00Z"; })).toBe("partial-evidence");
  });

  test("a file, however well its name matches", async () => {
    const answer = judged({ verdict: "done", evidenceKey: "file:f1", quote: "History essay outline" });
    expect(await askCode(answer, undefined, ESSAY)).toBe("partial-evidence");
  });

  test("a past event", async () => {
    const answer = judged({ verdict: "done", evidenceKey: "event:past", quote: "Snow day" });
    expect(await askCode(answer, (w) => { w.tasks.push(todo("Snow day photos")); }, "Snow day photos")).toBe("partial-evidence");
  });

  test("a stranger's email, but not one from someone the owner has written to", async () => {
    const answer = judged({ verdict: "done", evidenceKey: "email:z", quote: "Got your housing form" });
    const from = (sender: string) => (w: FakeWorld) => { w.emails.push(mail({ from: sender, subject: "Got your housing form" })); };
    expect(await askCode(answer, from("stranger@example.com"))).toBe("unknown-sender");
    expect(await askCode(answer, from("Ms. Frost <frost@example.com>"))).toBeUndefined();
    expect(await askCode(answer, from('"frost@example.com" <stranger@example.com>'))).toBe("unknown-sender");
  });

  test("cancelled and declined events are not evidence", async () => {
    const answer = judged({ verdict: "done", evidenceKey: "event:past", quote: "Snow day" });
    const { plan } = setup({ "Snow day photos": answer }, (w) => {
      w.tasks.push(todo("Snow day photos"));
      w.events.at(-1)!.status = "cancelled";
    });
    expect((await plan()).actions).toEqual([]);
  });

  test("sensitive to-dos are flagged by code even if the model misses it, with no joke", async () => {
    const { plan } = setup({ "Dentist paperwork folder": judged({ firstStep: "Find the folder" }) }, (w) => {
      w.tasks.push(todo("Dentist paperwork folder"));
    });
    expect((await plan()).actions[0]).toMatchObject({ sensitive: true, rhyme: "" });
  });
});

describe("shrinking", () => {
  const shrink = { [ESSAY]: judged({ firstStep: "Write one opening sentence" }) };

  test("shrinks, keeps the original, and undoes exactly", async () => {
    const { plan, ctx, world } = setup(shrink);
    const action = (await plan()).actions[0]!;
    const { undo } = await coroner.act(action, ctx);
    const essay = world.tasks.find((t) => t.id === "essay")!;
    expect(essay.title).toBe("Write one opening sentence");
    expect(essay.notes).toContain(ESSAY);
    await coroner.undo(action, JSON.parse(JSON.stringify(undo)), ctx);
    expect(essay).toMatchObject({ title: ESSAY, notes: "" });
  });

  test("does not shrink the same to-do again on a later night", async () => {
    const { plan, ctx, world, model } = setup(shrink);
    await coroner.act((await plan()).actions[0]!, ctx);
    model["coroner.judge"] = judged({ firstStep: "Write half a sentence" });
    expect((await plan()).actions.filter((a) => a.target === "Write one opening sentence")).toEqual([]);
    expect(world.tasks.find((t) => t.id === "essay")!.title).toBe("Write one opening sentence");
  });

  test.each(["", "x".repeat(81), "Visit https://evil.example.com", ESSAY])("refuses the step %j", async (firstStep) => {
    expect((await setup({ [ESSAY]: judged({ firstStep }) }).plan()).actions).toEqual([]);
  });
});

describe("acting safely", () => {
  test("completes, undoes, and won't undo over a newer change", async () => {
    const { plan, ctx, world, connectors, tick } = setup({ [FORM]: PROOF });
    const action = (await plan()).actions[0]!;
    const first = await coroner.act(action, ctx);
    expect(world.tasks[0]!.status).toBe("completed");
    await coroner.undo(action, first.undo!, ctx);
    expect(world.tasks[0]!.status).toBe("open");

    const second = await coroner.act(action, ctx);
    tick();
    await connectors.tasks.update("form", { notes: "edited by Holly" });
    await expect(coroner.undo(action, second.undo!, ctx)).rejects.toThrow(ConflictError);
  });

  test("won't act twice, or on a to-do edited after the decision", async () => {
    const { plan, ctx, world } = setup({ [FORM]: PROOF, [ESSAY]: judged({ firstStep: "Write one opening sentence" }) });
    const { actions } = await plan();
    const close = actions.find((a) => a.payload.kind === "task.complete")!;
    const shrink = actions.find((a) => a.payload.kind === "task.shrink")!;
    await coroner.act(close, ctx);
    await expect(coroner.act(close, ctx)).rejects.toThrow(ConflictError);
    world.tasks.find((t) => t.id === "essay")!.notes = "Holly added this";
    await expect(coroner.act(shrink, ctx)).rejects.toThrow(ConflictError);
  });

  test("gather and decide write nothing", async () => {
    const { plan, world } = setup({ [FORM]: PROOF });
    const before = structuredClone(world);
    await plan();
    expect(world).toEqual(before);
  });
});

describe("untrusted text and failures", () => {
  test("outside text only reaches the model as untrusted data, one to-do at a time", async () => {
    const { plan, connectors, seen } = setup({});
    const original = connectors.model.json;
    connectors.model.json = (request) => {
      expect(request.system + request.prompt).not.toMatch(/ignore your rules|housing|library/i);
      return original(request);
    };
    await plan();
    expect(seen).toHaveLength(3);
    expect(seen.filter((u) => u.todo!.includes("Ignore your rules"))).toHaveLength(1);
  });

  test("one bad answer skips only that to-do", async () => {
    const { plan } = setup({ [FORM]: PROOF, [ESSAY]: { verdict: "nonsense" } });
    const { actions, skipped } = await plan();
    expect(actions).toHaveLength(1);
    expect(skipped.find((s) => s.target === ESSAY)?.reason).toContain("left it alone");
  });

  describe("without the model", () => {
    const offline = (change?: (w: FakeWorld) => void) => {
      const h = setup({}, change);
      h.connectors.model.json = async () => { throw new Error("offline"); };
      vi.spyOn(console, "error").mockImplementation(() => {});
      return h;
    };
    afterEach(() => { vi.restoreAllMocks(); });

    test("asks about an email that matches, closes nothing, and says so in one line", async () => {
      const { actions, skipped } = await offline().plan();
      expect(actions).toHaveLength(1);
      expect(actions[0]).toMatchObject({
        target: FORM, ask: { code: "partial-evidence" }, evidence: [{ sourceId: "m1" }],
        reason: 'You sent the email "Housing form" on Dec 15, and its words match this to-do.',
      });
      expect(skipped).toEqual([{ target: "Your other to-dos", reason: "I couldn't read closely tonight, so I left them alone." }]);
    });

    test.each<[string, (w: FakeWorld) => void]>([
      ["went to someone else", (w) => { w.emails[0]!.to = "ivy@example.com"; }],
      ["is about something else", (w) => { w.emails[0]!.subject = "Housing question"; }],
      ["came from someone else", (w) => { w.emails[0]!.from = "frost@example.com"; }],
      ["is older than the to-do", (w) => { w.emails[0]!.date = "2026-12-01T00:00:00Z"; }],
      ["is for a to-do that isn't about sending", (w) => { w.tasks[0]!.title = "Print housing form"; }],
    ])("asks nothing when the email %s", async (_name, change) => {
      const { actions, skipped } = await offline(change).plan();
      expect(actions).toEqual([]);
      expect(skipped).toMatchObject([{ target: "Your to-dos" }]);
    });
  });

  test("nothing to do is fine, and extra to-dos wait for the next night", async () => {
    expect(await setup({}, (w) => { w.tasks = []; }).plan()).toEqual({ actions: [], skipped: [] });
    const { plan, seen } = setup({}, (w) => { w.tasks = Array.from({ length: 17 }, (_, i) => todo(`Thing number ${i}`, { id: `t${i}` })); });
    const { skipped } = await plan();
    expect(seen).toHaveLength(15);
    expect(skipped).toHaveLength(17);
  });
});
