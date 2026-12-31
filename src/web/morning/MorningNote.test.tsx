import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nightReport } from "../../../fixtures/night-report";
import type { NightReport, ReportedAction } from "../../shared/types";
import { MorningNote } from "./index";

const nothing = async () => {};
const render = (report: NightReport, extra: { isReplay?: boolean; elfName?: string } = {}) =>
  renderToStaticMarkup(<MorningNote report={report} isReplay={false} onAnswer={nothing} onUndo={nothing} onClose={() => {}} {...extra} />);

/** The fixture night with one part's actions rewritten. */
function edit(chore: string, change: (a: ReportedAction) => ReportedAction): NightReport {
  return { ...nightReport, chores: nightReport.chores.map((c) => (c.chore === chore ? { ...c, actions: c.actions.map(change) } : c)) };
}

describe("MorningNote", () => {
  it("shows the letter, the question card and the way back, without internal names", () => {
    const html = render(nightReport);
    for (const text of ["Back to the room", "Your calendar", "Question 1 of 1", "No answer means no action", "in my house only"]) expect(html).toContain(text);
    expect(html).not.toMatch(/bouncer|coroner|potluck load|crash test|repo.?fixer|helper-reversible|contacts-people/i);
    expect(html).not.toContain("Replay.");
    expect(render(nightReport, { isReplay: true })).toContain("Replay.");
    expect(render(nightReport, { elfName: "Pip" })).toContain("your elf Pip");
  });

  it("shows an undo button only when undo is possible", () => {
    const buttons = (r: NightReport) => render(r).match(/>Undo this</g)?.length ?? 0;
    expect(buttons(nightReport)).toBe(4);
    expect(buttons(edit("coroner", (a) => ({ ...a, canUndo: false })))).toBe(3);
  });

  it("leaves no empty rhyme for sensitive items on the letter or the card", () => {
    const html = render(edit("bouncer", (a) => ({ ...a, action: { ...a.action, sensitive: true, rhyme: "" } })));
    expect(html).toContain("Decline Sunrise Networking Mixer");
    expect(html).not.toMatch(/class="m-rhyme[^"]*"><\/p>/);
    expect(html).not.toContain("Robots may enter");
  });

  it("never shows source IDs or links unsafe evidence", () => {
    const html = render(edit("coroner", (a) => ({
      ...a, resultUrl: "data:text/html,x",
      action: { ...a.action, evidence: [{ ...a.action.evidence[0]!, sourceId: "hash-9f8e7d", url: "javascript:alert(1)" }] },
    })));
    expect(html).not.toMatch(/javascript:|data:text|hash-9f8e7d/);
    expect(html).toContain("Housing form, sent Dec 15");
    expect(render(nightReport)).toContain('href="https://mail.example.com/m1" target="_blank" rel="noopener noreferrer"');
  });

  it("doesn't boast on empty or failed nights", () => {
    const empty = render({ ...nightReport, chores: [] });
    const failed = render({ ...nightReport, chores: nightReport.chores.filter((c) => c.status === "failed") });
    expect(empty).toContain("A quiet night");
    expect(failed).toContain("Last night didn&#x27;t work");
    for (const html of [empty, failed]) {
      expect(html).not.toContain(nightReport.greeting);
      expect(html).not.toContain("Questions from the elf");
    }
    expect(failed).not.toContain("m-rhyme");
  });
});
