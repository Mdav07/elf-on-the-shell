import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_ELF } from "../../shared/elf.ts";
import { RULE_PRESETS } from "../../shared/rule-presets.ts";
import { elfPose, firstPage, startFlow, step, textToRead, withTimeout, type Flow, type FlowEvent } from "./flow.ts";

const run = (flow: Flow, ...events: FlowEvent[]) => events.reduce(step, flow);
const [one, two] = RULE_PRESETS;
const { text } = one;
const next = { type: "next" } as const;
const back = { type: "back" } as const;
const read: FlowEvent = { type: "read", reading: { text, status: "ready", rules: { text, interpretation: ["Say no to early events."] } } };
const misread: FlowEvent = { type: "read", reading: { text, status: "failed", error: "No luck." } };
const onTrust = run(firstPage, next, next);
const onRules = run(onTrust, next);
const elf = { name: "Figwick", look: { ...DEFAULT_ELF.look, outfit: "plum" as const } };
const picked = run(onRules, { type: "toggle-rule", id: one.id });
const loading = run(picked, { type: "read-rules" });
const failed = run(loading, misread);
const ready = run(loading, read);

describe("onboarding flow", () => {
  it("starts on Helper with no rules chosen", () => {
    expect(firstPage).toMatchObject({ page: "meet", trustLevel: "helper", pickedIds: [] });
    expect(run(firstPage, back).page).toBe("meet");
  });
  it("starts from saved choices, without typed rules when typing is off", () => {
    const current = { elf, trustLevel: "watch" as const, inviteRules: { text: `${text}\nNo karaoke`, interpretation: [] } };
    expect(startFlow(current, false)).toMatchObject({ elf, trustLevel: "watch", pickedIds: [one.id], freeText: "" });
    expect(startFlow(current, true).freeText).toBe("No karaoke");
  });
  it("ticks two rules for newcomers, but never adds any to saved choices", () => {
    expect(startFlow(undefined, false)).toEqual({ ...firstPage, pickedIds: ["no-mornings", "robotics"] });
    expect(startFlow({ elf, trustLevel: "helper", inviteRules: null }, false).pickedIds).toEqual([]);
  });
  it("needs a rule before it continues", () => {
    const flow = run(onRules, { type: "read-rules" });
    expect(flow).toMatchObject({ page: "rules", needsRule: true, reading: null });
    expect(run(flow, { type: "toggle-rule", id: two.id }).needsRule).toBe(false);
  });
  it("counts a built rule only while its card is ticked, and brings it back later", () => {
    const made = run(onRules, { type: "toggle-custom" }, { type: "custom", custom: { answer: 1, event: 6 } });
    expect(textToRead(made)).toBe("Say no to events on Sunday.");
    expect(textToRead(run(made, { type: "toggle-custom" }))).toBeNull();
    const saved = { elf, trustLevel: "helper" as const, inviteRules: { text: textToRead(made)!, interpretation: [] } };
    expect(startFlow(saved, false)).toMatchObject({ customOn: true, custom: { answer: 1, event: 6 }, freeText: "" });
  });
  it("keeps every choice when going back", () => {
    const flow = run(ready, back, back, { type: "trust", level: "watch" }, back, { type: "elf", elf }, back);
    expect(flow).toMatchObject({ page: "meet", elf, trustLevel: "watch", pickedIds: [one.id], reading: { status: "ready" } });
  });
  it("asks again only when the rules changed or the last try failed", () => {
    expect(textToRead(picked)).toBe(text);
    expect(textToRead(loading)).toBeNull();
    expect(textToRead(ready)).toBeNull();
    expect(textToRead(failed)).toBe(text);
    expect(textToRead(run(ready, back, { type: "toggle-rule", id: two.id }))).toBe(`${text}\n${two.text}`);
  });
  it("ignores an answer about rules that have since changed", () => {
    const changed = run(loading, back, { type: "toggle-rule", id: two.id }, { type: "read-rules" });
    expect(run(changed, read)).toBe(changed);
  });
  it("can retry a failed reading", () => {
    expect(failed.reading).toMatchObject({ status: "failed", error: "No luck." });
    expect(run(failed, { type: "read-rules" }).reading?.status).toBe("loading");
  });
  it("locks choices while saving and unlocks them after a failure", () => {
    const busy = run(ready, { type: "saving", saving: { status: "busy" } });
    expect(run(busy, back, { type: "trust", level: "trusted" })).toBe(busy);
    const unsaved = run(busy, { type: "saving", saving: { status: "failed", error: "No luck." } });
    expect(unsaved).toMatchObject({ page: "confirm", reading: { status: "ready" } });
    expect(run(unsaved, back)).toMatchObject({ page: "rules", saving: { status: "no" } });
  });
});

describe("elfPose", () => {
  it("reacts to the page and what happened on it", () => {
    expect(elfPose(onTrust)).toBe("working");
    expect(elfPose(run(onTrust, { type: "trust", level: "watch" }))).toBe("hiding");
    expect(elfPose(loading)).toBe("working");
    expect(elfPose(ready)).toBe("holding-card");
    expect(elfPose(failed)).toBe("sorry");
    expect(elfPose({ ...ready, saving: { status: "failed", error: "" } })).toBe("sorry");
  });
  it("moves on the first page only after a look away", () => {
    expect([0, 1, 2, 3].map((n) => elfPose(firstPage, n))).toEqual(["caught", "mischief", "hiding", "caught"]);
  });
});

describe("withTimeout", () => {
  afterEach(() => { vi.useRealTimers(); });
  it("passes results through and rejects slow work", async () => {
    await expect(withTimeout(Promise.resolve(1), 50)).resolves.toBe(1);
    await expect(withTimeout(Promise.reject(new Error("no")), 50)).rejects.toThrow("no");
    vi.useFakeTimers();
    const slow = expect(withTimeout(new Promise(() => {}), 50)).rejects.toThrow("too long");
    await vi.advanceTimersByTimeAsync(50);
    await slow;
  });
});
