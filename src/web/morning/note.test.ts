import { describe, expect, it } from "vitest";
import { nightReport } from "../../../fixtures/night-report";
import type { ActionStatus, NightReport, ReportedAction, Verdict } from "../../shared/types";
import {
  actionRhyme, answerOutcome, approvalNote, askedActions, groupByArea, isConflict, nightDate, nightMood, partRhyme,
  payloadDetails, questionRhyme, safeLink, signature, statusText, tallyLine, undoNote, whyAsking,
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
    expect(groups[0]!.parts.map((p) => p.chore)).toEqual(["bouncer", "crash"]);
  });
  it("drops parts with nothing to say but keeps silent failures", () => {
    expect(groupByArea([{ ...part, plain: " " }])).toEqual([]);
    expect(groupByArea([{ ...part, plain: "", status: "failed" }])).toHaveLength(1);
  });
  it("asks only about items still waiting", () => {
    expect(askedActions(nightReport).map((a) => a.id)).toEqual(["q1"]);
  });
});

describe("mood and totals", () => {
  it("tells busy, quiet and failed nights apart", () => {
    expect(nightMood(nightReport)).toBe("busy");
    expect(nightMood(night([]))).toBe("quiet");
    expect(nightMood(night([part]))).toBe("quiet");
    expect(nightMood(night([part, { ...part, status: "failed" }]))).toBe("failed");
    expect(nightMood(night([{ ...part, actions: [item("failed")] }]))).toBe("failed");
  });
  it("counts every outcome, and a failed part once", () => {
    expect(tallyLine(nightReport)).toBe("4 things done · 1 question for you · 1 thing that didn't work · 1 thing left alone");
    expect(tallyLine(night([{ ...part, status: "failed", actions: [item("failed")] }]))).toBe("1 thing that didn't work");
    expect(tallyLine(night([]))).toBe("Nothing needed changing.");
  });
});

describe("rhymes", () => {
  it("jokes only about finished, ordinary work", () => {
    expect(actionRhyme(item("done"))).toBe(sample.action.rhyme);
    for (const s of ["failed", "denied", "suggested", "undone", "asked"] as const) expect(actionRhyme(item(s))).toBe("");
    expect(actionRhyme(item("done", { sensitive: true }))).toBe("");
    expect(questionRhyme(item("asked", { sensitive: true }))).toBe("");
    expect(actionRhyme(item("done", { rhyme: "  " }))).toBe("");
  });
  it("silences a part with any failed or sensitive item", () => {
    expect(partRhyme({ ...part, actions: [item("done")] })).toBe(part.rhyme);
    expect(partRhyme({ ...part, actions: [item("done"), item("failed")] })).toBe("");
    expect(partRhyme({ ...part, actions: [item("asked", { sensitive: true })] })).toBe("");
    expect(partRhyme({ ...part, status: "failed" })).toBe("");
  });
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
    expect(approvalNote(item("asked", { reversible: false }))).toContain("can't be undone");
  });
  it("shows the exact message before approval", () => {
    expect(payloadDetails({ kind: "message.freeform", to: "ivy@example.com", text: "Hi" })).toEqual([
      { label: "To", text: "ivy@example.com" }, { label: "Message", text: "Hi" },
    ]);
  });
  it("does not repeat the reason for asking", () => {
    const r = item("asked", { ask: { code: "other", detail: sample.decision.explanation } });
    expect(whyAsking(r)).toEqual([sample.decision.explanation]);
  });
  it("reports what an approval really led to", () => {
    expect(answerOutcome({ ...item("failed"), error: "No reply." }, "X", true)).toBe('You said yes to "X", but it didn\'t work. No reply.');
    expect(answerOutcome(item("asked"), "X", true)).not.toContain("done");
    expect(answerOutcome(undefined, "X", false)).toContain("no");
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
