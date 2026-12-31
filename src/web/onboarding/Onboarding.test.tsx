import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { firstPage, type Flow } from "./flow.ts";
import { Onboarding } from "./Onboarding.tsx";
import { ConfirmPage, RulesPage, TrustPage } from "./pages.tsx";

const noop = () => {};
const base = { send: noop, headingRef: null };
const rulesPage = (allowFreeText: boolean) =>
  renderToStaticMarkup(<RulesPage {...base} flow={firstPage} allowFreeText={allowFreeText} onRead={noop} />);

describe("onboarding pages", () => {
  it("opens on a perfectly still elf", () => {
    const html = renderToStaticMarkup(<Onboarding interpretRules={async (text) => ({ text, interpretation: [] })} onFinish={async () => {}} />);
    expect(html).toContain('data-pose="caught"');
    expect(html).not.toContain("elf--animated");
  });
  it("preselects Helper with real radios and states what is always asked", () => {
    const html = renderToStaticMarkup(<TrustPage {...base} flow={firstPage} />);
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html.match(/<input[^>]*checked=""[^>]*>/g)).toEqual([expect.stringContaining('value="helper"')]);
    for (const word of ["Delete", "merge", "medical", "legal", "financial", "exams", "own words", "clash", "sender"]) expect(html).toContain(word);
  });
  it("has no text box unless free text is allowed", () => {
    expect(rulesPage(false)).not.toMatch(/<textarea|type="text"/);
    expect(rulesPage(true)).toContain("<textarea");
  });
  it("shows only what interpretRules returned, as text", () => {
    const flow: Flow = { ...firstPage, page: "confirm", reading: { text: "a", status: "ready", rules: { text: "a", interpretation: ["<b>Only this</b>"] } } };
    const html = renderToStaticMarkup(<ConfirmPage {...base} flow={flow} onRead={noop} onConfirm={noop} />);
    expect(html).toContain("&lt;b&gt;Only this&lt;/b&gt;");
    expect(html.match(/<li>/g)).toHaveLength(1);
  });
});
