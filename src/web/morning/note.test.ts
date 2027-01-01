import { describe, expect, it } from "vitest";
import { nightReport } from "../../../fixtures/night-report";
import type { ActionStatus, NightReport, ReportedAction, Verdict } from "../../shared/types";
import {
  answerOutcome, approvalNote, askedActions, doneRhyme, freshEvidence, friendlyCells, groupByArea, isConflict, leftAlone, nightDate, nightMood,
  payloadDetails, plainLine, questionRhyme, readOnGitHub, safeLink, signature, statusText, undoNote, whyAsking,
} from "./note";

const sample = nightReport.chores[0]!.actions[0]!;
function item(status: ActionStatus, action: Partial<ReportedAction["action"]> = {}, verdict: Verdict = "allow"): ReportedAction {
  return { ...sample, status, canUndo: status === "done", decision: { ...sample.decision, verdict }, action: { ...sample.action, ...action } };
}
const night = (chores: NightReport["chores"]): NightReport => ({ ...nightReport, chores });
const part = { ...nightReport.chores[0]!, actions: [], skipped: [] };

describe("grouping", () => {
  it("puts both calendar parts together, in a fixed order", () => {
    const groups = groupByArea(nightReport.chores);
    expect(groups.map((g) => g.title)).toEqual(["Your calendar", "Your to-dos", "The party sheet", "Your code"]);
    expect(groups[0]!.items.map((a) => a.id)).toEqual(["a2", "a4"]);
  });
  it("leaves open questions to the cards and always keeps failures", () => {
    expect(groupByArea([{ ...part, actions: [item("asked")] }])).toEqual([]);
    expect(groupByArea([part])).toEqual([]);
    expect(groupByArea([{ ...part, status: "failed", error: "No reply.", actions: [item("done")] }])[0]).toMatchObject({
      failures: [{ plain: part.plain, error: "No reply." }], items: [{ status: "done" }],
    });
  });
  it("lists skipped items and quiet checks as left alone", () => {
    expect(leftAlone(nightReport)).toEqual([{ target: "Return library books", reason: "No proof that it's done." }]);
    expect(leftAlone(night([{ ...part, plain: "Nothing needed doing." }]))).toEqual([{ target: "The party sheet", reason: "Nothing needed doing." }]);
    expect(leftAlone(night([{ ...part, status: "failed" }, { ...part, plain: " " }]))).toEqual([]);
  });
  it("gives real GitHub issues their own line instead of hiding them", () => {
    const real = { target: "Issue #1: Typo", reason: "No fix.", url: "https://github.com/a/b/issues/1" };
    const fake = { target: "Issue #2: Trap", reason: "No fix.", url: "https://github.com.example.com/a" };
    const report = night([{ ...part, skipped: [real, fake] }]);
    expect(readOnGitHub(report)).toEqual([real]);
    expect(leftAlone(report)).toEqual([fake]);
    expect(leftAlone(night([{ ...part, plain: "Nothing needed doing.", skipped: [real] }]))).toEqual([]);
  });
  it("asks only about items still waiting", () => {
    expect(askedActions(nightReport).map((a) => a.id)).toEqual(["q1"]);
  });
});

describe("mood", () => {
  it("tells busy, quiet and failed nights apart", () => {
    expect(nightMood(nightReport)).toBe("busy");
    expect(nightMood(night([]))).toBe("quiet");
    expect(nightMood(night([part]))).toBe("quiet");
    expect(nightMood(night([part, { ...part, status: "failed" }]))).toBe("failed");
    expect(nightMood(night([{ ...part, actions: [item("failed")] }]))).toBe("failed");
    expect(nightMood(night([{ ...part, actions: [item("suggested"), item("asked"), item("denied")] }]))).toBe("ideas");
    expect(nightMood(night([{ ...part, actions: [item("suggested"), item("done")] }]))).toBe("busy");
  });
});

it("keeps jokes off sensitive or answered questions", () => {
  expect(questionRhyme(item("asked"))).toBe(sample.action.rhyme);
  expect(questionRhyme(item("asked", { sensitive: true }))).toBe("");
  expect(questionRhyme(item("asked", { rhyme: "  " }))).toBe("");
  expect(questionRhyme(item("done"))).toBe("");
});
it("never repeats a question's rhyme once it is done", () => {
  expect(doneRhyme(item("done"))).toBe(sample.action.rhyme);
  expect(doneRhyme(item("done", {}, "ask"))).toBe("");
});

it("names rows, not cells", () => {
  expect(friendlyCells("Write a swap idea for Robin in Signup!F7. It stays.")).toBe("Write a swap idea for Robin in row 7. It stays.");
  expect(friendlyCells("In 'Party list'!$AB$12, ok")).toBe("In row 12, ok");
  expect(friendlyCells("Hooray! B12 vitamins")).toBe("Hooray! B12 vitamins");
  expect(plainLine({ ...sample.action, plain: "See Signup!F7" })).toBe("See row 7");
  expect(payloadDetails({ kind: "sheet.suggest", sheetId: "s", cells: [{ range: "Signup!F7", value: "Soup?" }] })).toEqual([{ label: "Row 7", text: "Soup?" }]);
});

describe("plain words", () => {
  it("gives every status its own label", () => {
    const all = (["done", "asked", "suggested", "denied", "failed", "undone"] as const).map((s) => statusText(item(s)).label);
    expect(new Set(all).size).toBe(6);
    expect(statusText(item("denied", {}, "ask")).label).toBe("You said no");
    expect(statusText(item("denied", {}, "deny")).label).toBe("Not allowed");
  });
  it("is honest about messages and undo", () => {
    expect(undoNote({ ...item("done", { contactsPeople: true }), canUndo: false })).toContain("sent messages can't be undone");
    expect(undoNote(item("done", { contactsPeople: true }))).toContain("can't unsend");
    expect(undoNote({ ...item("done"), canUndo: false })).toBe("This one can't be undone.");
    expect(undoNote(item("done"))).toBe("");
    expect(undoNote(item("suggested"))).toBe("");
    expect(approvalNote(item("asked", { reversible: false }))).toBe("A yes can't be undone.");
    expect(approvalNote(item("asked", { contactsPeople: true }))).toContain("undo can't untell");
    expect(approvalNote(item("asked"))).toBe("");
    expect(approvalNote(item("asked", { contactsPeople: true, plain: "Email Ivy. A sent email can't be undone." }))).toBe("");
  });
  it("shows the exact message before approval", () => {
    expect(payloadDetails({ kind: "message.freeform", to: "ivy@example.com", text: "Hi" })).toEqual([
      { label: "To", text: "ivy@example.com" }, { label: "Subject", text: "Your potluck signup" }, { label: "Message", text: "Hi" },
    ]);
    const words = payloadDetails({ kind: "message.template", templateId: "signup-nudge", to: "robin@example.com", params: { name: "Robin", dish: "Brownies", swap: "a main dish" } });
    expect(words.at(-1)!.text).toMatch(/^Hi Robin,\n\nThank you for signing up to bring Brownies\..*a main dish instead\?/s);
  });
  it("does not repeat the reason for asking", () => {
    const r = item("asked", { ask: { code: "other", detail: sample.decision.explanation } });
    expect(whyAsking(r)).toEqual([sample.decision.explanation]);
  });
  it("reports what an approval really led to", () => {
    expect(answerOutcome({ ...item("failed"), error: "No reply." }, "X", true)).toBe('"X" didn\'t work. No reply.');
    expect(answerOutcome(item("asked"), "X", true)).not.toContain("done");
    expect(answerOutcome(undefined, "X", false)).toContain("left it alone");
  });
  it("copes with a bad date", () => expect(nightDate("nope")).toBe(""));
});

describe("signature", () => {
  it("falls back, adds the name, and never signs twice", () => {
    expect(signature(" ")).toBe("Your elf");
    expect(signature("With jingles, your elf")).toBe("With jingles, your elf");
    expect(signature("", "Pip")).toBe("Your elf Pip");
    expect(signature("With jingles, your elf", " Pip ")).toBe("With jingles, your elf Pip");
    expect(signature("Merrily yours,", "Pip")).toBe("Merrily yours, Pip");
    expect(signature("Love, PIP", "Pip")).toBe("Love, PIP");
  });
  it("matches whole names and survives odd ones", () => {
    expect(signature("Love, your elf", "El")).toBe("Love, your elf El");
    expect(signature("Love, your elf", "Pip (the 2nd)*")).toBe("Love, your elf Pip (the 2nd)*");
    expect(signature("Love, $&", "$&")).toBe("Love, $&");
  });
});

describe("safeLink", () => {
  it("allows only plain web addresses", () => {
    expect(safeLink("https://mail.example.com/m1")).toEqual({ href: "https://mail.example.com/m1", host: "mail.example.com" });
    expect(safeLink("http://example.com")?.host).toBe("example.com");
    for (const bad of [undefined, "", "/local", "javascript:alert(1)", " JaVaScRiPt:alert(1)", "java\nscript:alert(1)", "data:text/html,x", "file:///etc/passwd", "https://bank.example.com@evil.example.com"]) {
      expect(safeLink(bad)).toBeNull();
    }
  });
  it("allows the house's own sample pages and nothing near them", () => {
    expect(safeLink("/sample/email/form-sent")).toEqual({ href: "/sample/email/form-sent", host: "sample data" });
    for (const bad of ["//evil.example.com/sample/email/x", "/sample/email/../../api/night", "/sample/secrets/x", "/sample/email/x?next=//evil", "/sample/email/x\n"]) {
      expect(safeLink(bad)).toBeNull();
    }
  });
});

it("recognizes conflicts", () => {
  expect(isConflict(Object.assign(new Error("x"), { status: 409 }))).toBe(true);
  expect(isConflict(Object.assign(new Error("x"), { name: "ConflictError" }))).toBe(true);
  for (const other of [new Error("x"), null, "409", { status: 500 }]) expect(isConflict(other)).toBe(false);
});

it("doesn't repeat the title or a quoted rule as proof", () => {
  const action = {
    ...sample.action, target: "Mixer, Sat 6 AM", reason: 'Your rule: "No mornings."',
    evidence: [{ type: "event", summary: "Mixer, Sat 6 AM, from ivy@example.com" }, { type: "rule", summary: "No mornings." }] as typeof sample.action.evidence,
  };
  expect(freshEvidence(action).map((e) => e.summary)).toEqual(["From ivy@example.com"]);
});
