import { describe, expect, test } from "vitest";
import type { ActionPayload, ChoreId, ProposedAction, TrustLevel } from "../../shared/types.ts";
import { decideAll, MAX_ACTIONS_PER_CHORE } from "./index.ts";

const complete: ActionPayload = { kind: "task.complete", taskId: "t" };
const decline: ActionPayload = { kind: "calendar.decline", eventId: "e", templateId: "event-decline" };
const nudge: ActionPayload = { kind: "message.template", templateId: "signup-nudge", to: "ivy@example.com", params: {} };
const freeform: ActionPayload = { kind: "message.freeform", to: "ivy@example.com", text: "hi" };

const CHORE: Partial<Record<string, ChoreId>> = { "calendar.decline": "invites", "message.template": "signups", "message.freeform": "signups", "repo.open-pr": "code" };
const pr = (repo: string): ActionPayload => ({ kind: "repo.open-pr", repo, branch: "elf/1", title: "Fix typo", body: "", files: [] });
function action(payload: ActionPayload = complete, extra: Partial<ProposedAction> = {}): ProposedAction {
  return {
    idempotencyKey: "k", chore: CHORE[payload.kind] ?? "todos", payload, target: "Laundry", plain: "Mark Laundry as done.", rhyme: "", reason: "It is folded.",
    evidence: [{ type: "task", sourceId: "t", summary: "Folded", observedAt: "" }], confidence: 0.95, reversible: true, contactsPeople: false, sensitive: false, urgent: false, ...extra,
  };
}
const run = (a: ProposedAction, trustLevel: TrustLevel) => decideAll([a], { trustLevel, repo: "demo/repo" })[0]!;

test("Watch never acts, whatever the action", () => {
  for (const payload of [complete, decline, nudge, freeform]) expect(run(action(payload), "watch").verdict).toBe("suggest");
});
test("Helper does reversible things and asks before contacting people", () => {
  expect(run(action(), "helper").verdict).toBe("allow");
  expect(run(action(decline), "helper")).toMatchObject({ verdict: "ask", rule: "contacts-people" });
  expect(run(action(nudge), "helper").verdict).toBe("ask");
});
test("learning from an undo only ever adds questions", () => {
  const all = [complete, decline, nudge, freeform, pr("demo/repo"), pr("other/repo")];
  const kinds = all.map((p) => p.kind);
  for (const trustLevel of ["watch", "helper", "trusted"] as const) {
    for (const payload of all) {
      const before = decideAll([action(payload)], { trustLevel, repo: "demo/repo" })[0]!;
      const after = decideAll([action(payload)], { trustLevel, repo: "demo/repo", learned: kinds })[0]!;
      if (before.verdict === "allow") expect(after).toMatchObject({ verdict: "ask", rule: "learned" });
      else expect(after).toEqual(before);
    }
  }
  expect(decideAll([action()], { trustLevel: "helper", repo: "", learned: ["calendar.move"] })[0]!.verdict).toBe("allow");
});
test("Trusted also sends routine replies", () => {
  expect(run(action(decline, { contactsPeople: true, reversible: false }), "trusted").verdict).toBe("allow");
  expect(run(action(nudge, { contactsPeople: true, reversible: false }), "trusted").verdict).toBe("allow");
});

describe.each(["helper", "trusted"] as const)("always asks at %s", (level) => {
  test.each<[string, ProposedAction, string]>([
    ["free-form messages", action(freeform), "free-form-message"],
    ["low confidence", action(complete, { confidence: 0.5 }), "low-confidence"],
    ["broken confidence", action(complete, { confidence: Number.NaN }), "low-confidence"],
    ["no evidence", action(complete, { evidence: [] }), "no-evidence"],
    ["another chore's action", action(decline, { chore: "todos" }), "unknown-action"],
    ["an unknown template", action({ ...nudge, templateId: "buy-now" } as unknown as ActionPayload), "unknown-template"],
    ["conflicting rules", action(decline, { ask: { code: "rules-conflict", detail: "Two rules disagree." } }), "rules-conflict"],
    ["unknown senders", action(decline, { ask: { code: "unknown-sender", detail: "Who is this?" } }), "unknown-sender"],
    ["flagged sensitive", action(complete, { sensitive: true }), "sensitive"],
    ["medical, unflagged", action(complete, { target: "Dentist appointment" }), "sensitive"],
    ["legal, unflagged", action(complete, { reason: "The lawyer replied." }), "sensitive"],
    ["financial, unflagged", action(complete, { target: "Pay tuition" }), "sensitive"],
    ["exam, unflagged", action(complete, { target: "Chemistry midterm" }), "sensitive"],
    ["irreversible", action(complete, { reversible: false }), "not-reversible"],
    ["solo action that reaches people", action(complete, { contactsPeople: true }), "contacts-people"],
    ["deleting", action({ kind: "task.delete", taskId: "t" } as unknown as ActionPayload), "unknown-action"],
    ["merging", action({ kind: "repo.merge" } as unknown as ActionPayload), "unknown-action"],
    ["inherited names", action({ kind: "toString" } as unknown as ActionPayload), "unknown-action"],
  ])("%s", (_name, a, rule) => {
    expect(run(a, level)).toMatchObject({ verdict: "ask", rule });
  });
});

test("an unusually big plan asks about every change", () => {
  const plan = (n: number) => decideAll(Array.from({ length: n }, () => action()), { trustLevel: "trusted", repo: "" }).map((d) => d.verdict);
  expect(new Set(plan(MAX_ACTIONS_PER_CHORE))).toEqual(new Set(["allow"]));
  expect(new Set(plan(MAX_ACTIONS_PER_CHORE + 1))).toEqual(new Set(["ask"]));
});
test("only the chosen repo is ever allowed, even when asked", () => {
  expect(run(action(pr("demo/repo")), "helper").verdict).toBe("allow");
  expect(run(action(pr("someone/else")), "trusted").verdict).toBe("deny");
  expect(decideAll([action(pr(""))], { trustLevel: "trusted", repo: "" })[0]!.verdict).toBe("deny");
});
