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
    for (const text of ["Back to the room", "Accept", "Question 1 of 1", "No answer, no action", "The elf"]) expect(html).toContain(text);
    expect(html.indexOf("Question 1 of 1")).toBeLessThan(html.indexOf("Good morning!"));
    expect(html).not.toMatch(/\b(invites|todos)\b|helper-reversible|contacts-people/i);
    expect(html).not.toContain("Replay");
    expect(render(nightReport, { isReplay: true })).toContain("Replay");
    expect(render(nightReport, { elfName: "Pip" })).toContain("your elf Pip");
  });

  it("shows an undo button only when undo is possible", () => {
    const buttons = (r: NightReport) => render(r).match(/>Undo</g)?.length ?? 0;
    expect(buttons(nightReport)).toBe(4);
    expect(buttons(edit("todos", (a) => ({ ...a, canUndo: false })))).toBe(3);
  });

  it("leaves no empty rhyme for sensitive items on the letter or the card", () => {
    const html = render(edit("invites", (a) => ({ ...a, action: { ...a.action, sensitive: true, rhyme: "" } })));
    expect(html).toContain("Decline Sunrise Networking Mixer");
    expect(html).not.toMatch(/class="m-rhyme[^"]*"><\/p>/);
  });

  it("reads as a poem: a rhyme for each thing done, with the plain fact in the past tense", () => {
    const html = render(nightReport);
    expect(html).toContain("Beep boop, come on in!");
    expect(html).toContain("Accepted Robotics Club build night, Fri 6 PM.");
  });

  it("opens on the questions, and keeps them out of the other tab", () => {
    const html = render(nightReport);
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html).toMatch(/aria-selected="true"[^>]*>Questions/);
    const [questions, done] = html.split('class="m-page"').slice(1);
    expect(questions).toContain(">Approve<");
    expect(questions).not.toMatch(/^[^>]*hidden/);
    expect(done).toMatch(/^[^>]*hidden/);
    expect(done).not.toContain("Sunrise Networking Mixer");
  });

  it("has no tabs when there is nothing to ask", () => {
    const html = render(edit("invites", (a) => ({ ...a, status: "done" })));
    expect(html).not.toContain('role="tab"');
    expect(html).not.toMatch(/class="m-page"[^>]*hidden/);
  });

  it("folds the extras but never a failure or a message", () => {
    const visible = (r: NightReport) => render(r).replace(/<div class="m-panel"[^>]*hidden.*?<\/div>(?=<\/li>|<\/div>)/g, "");
    const html = visible(edit("invites", (a) => a.status !== "asked" ? a : { ...a, action: { ...a.action, payload: { kind: "message.freeform", to: "ivy@example.com", text: "Hello Ivy" } } }));
    for (const text of ["GitHub did not respond", "ivy@example.com", "Hello Ivy", "it can&#x27;t be unsent"]) expect(html).toContain(text);
    for (const text of ["Housing form, sent Dec 15", "You emailed the form", "Could you bring a main"]) expect(html).not.toContain(text);
  });

  it("shows what would be written before anyone approves it", () => {
    const html = render(edit("invites", (a) => a.status !== "asked" ? a : { ...a, action: { ...a.action, payload: { kind: "task.shrink", taskId: "t1", title: "Open the essay", notes: "Write one line" } as ReportedAction["action"]["payload"] } }));
    const beforeFold = html.slice(html.indexOf("m-card__words")).split('class="m-panel"')[0];
    expect(beforeFold).toContain("Open the essay");
    expect(beforeFold).toContain("Write one line");
  });

  it("never shows source IDs or links unsafe evidence", () => {
    const html = render(edit("todos", (a) => ({
      ...a, resultUrl: "data:text/html,x",
      action: { ...a.action, evidence: [{ ...a.action.evidence[0]!, sourceId: "hash-9f8e7d", url: "javascript:alert(1)" }] },
    })));
    expect(html).not.toMatch(/javascript:|data:text|hash-9f8e7d|See the result/);
    expect(html).toContain("Housing form, sent Dec 15");
    expect(render(nightReport)).toContain('href="https://mail.example.com/m1" target="_blank" rel="noopener noreferrer"');
  });

  it("says nothing changed when the elf only had ideas", () => {
    const html = render({ ...nightReport, chores: nightReport.chores.map((c) => ({ ...c, actions: c.actions.map((a) => ({ ...a, status: "suggested" as const, canUndo: false })) })) });
    expect(html).toContain("I changed nothing.");
    expect(html).not.toContain(nightReport.greeting);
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
