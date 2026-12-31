import { describe, expect, test } from "vitest";
import type { ActionPayload, ProposedAction, TrustLevel } from "../../shared/types.ts";
import { decide, MAX_ACTIONS_PER_CHORE } from "./index.ts";

const complete: ActionPayload = { kind: "task.complete", taskId: "t" };
const decline: ActionPayload = { kind: "calendar.decline", eventId: "e", templateId: "event-decline" };
const nudge: ActionPayload = { kind: "message.template", templateId: "potluck-nudge", to: "ivy@example.com", params: {} };
const freeform: ActionPayload = { kind: "message.freeform", to: "ivy@example.com", text: "hi" };

function action(payload: ActionPayload = complete, extra: Partial<ProposedAction> = {}): ProposedAction {
  return {
    idempotencyKey: "k", chore: "coroner", payload, target: "Laundry", plain: "Mark Laundry as done.", rhyme: "", reason: "It is folded.",
    evidence: [], confidence: 0.95, reversible: true, contactsPeople: false, sensitive: false, urgent: false, ...extra,
  };
}
const run = (a: ProposedAction, trustLevel: TrustLevel, position = 1) => decide(a, { trustLevel, position });

test("Watch never acts, whatever the action", () => {
  for (const payload of [complete, decline, nudge, freeform]) expect(run(action(payload), "watch").verdict).toBe("suggest");
});
test("Helper does reversible things and asks before contacting people", () => {
  expect(run(action(), "helper").verdict).toBe("allow");
  expect(run(action(decline), "helper")).toMatchObject({ verdict: "ask", rule: "contacts-people" });
  expect(run(action(nudge), "helper").verdict).toBe("ask");
});
test("Trusted also sends routine replies", () => {
  expect(run(action(decline, { contactsPeople: true, reversible: false }), "trusted").verdict).toBe("allow");
  expect(run(action(nudge, { contactsPeople: true, reversible: false }), "trusted").verdict).toBe("allow");
});

describe.each(["helper", "trusted"] as const)("always asks at %s", (level) => {
  test.each<[string, ProposedAction, number, string]>([
    ["free-form messages", action(freeform), 1, "free-form-message"],
    ["low confidence", action(complete, { confidence: 0.5 }), 1, "low-confidence"],
    ["broken confidence", action(complete, { confidence: Number.NaN }), 1, "low-confidence"],
    ["too many actions", action(), MAX_ACTIONS_PER_CHORE + 1, "too-many"],
    ["conflicting rules", action(decline, { ask: { code: "rules-conflict", detail: "Two rules disagree." } }), 1, "rules-conflict"],
    ["unknown senders", action(decline, { ask: { code: "unknown-sender", detail: "Who is this?" } }), 1, "unknown-sender"],
    ["flagged sensitive", action(complete, { sensitive: true }), 1, "sensitive"],
    ["medical, unflagged", action(complete, { target: "Dentist appointment" }), 1, "sensitive"],
    ["legal, unflagged", action(complete, { reason: "The lawyer replied." }), 1, "sensitive"],
    ["financial, unflagged", action(complete, { target: "Pay tuition" }), 1, "sensitive"],
    ["exam, unflagged", action(complete, { target: "Chemistry midterm" }), 1, "sensitive"],
    ["irreversible", action(complete, { reversible: false }), 1, "not-reversible"],
    ["solo action that reaches people", action(complete, { contactsPeople: true }), 1, "contacts-people"],
    ["deleting", action({ kind: "task.delete", taskId: "t" } as unknown as ActionPayload), 1, "unknown-action"],
    ["merging", action({ kind: "repo.merge" } as unknown as ActionPayload), 1, "unknown-action"],
    ["inherited names", action({ kind: "toString" } as unknown as ActionPayload), 1, "unknown-action"],
  ])("%s", (_name, a, position, rule) => {
    expect(run(a, level, position)).toMatchObject({ verdict: "ask", rule });
  });
});

test("the tenth action is still normal", () => {
  expect(run(action(), "helper", MAX_ACTIONS_PER_CHORE).verdict).toBe("allow");
});
