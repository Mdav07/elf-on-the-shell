import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { firstPage, type Flow } from "./flow.ts";
import { Onboarding } from "./Onboarding.tsx";
import { ConfirmPage, REPO_URL, RulesPage, TakeHomePage, TrustPage } from "./pages.tsx";

const noop = () => {};
const base = { send: noop };
const rulesPage = (allowFreeText: boolean) =>
  renderToStaticMarkup(<RulesPage {...base} flow={firstPage} allowFreeText={allowFreeText} onRead={noop} />);

describe("onboarding pages", () => {
  it("opens on a perfectly still elf", () => {
    const html = renderToStaticMarkup(<Onboarding interpretRules={async (text) => ({ text, interpretation: [] })} onFinish={async () => {}} />);
    expect(html).toContain('data-pose="caught"');
    expect(html).not.toContain("elf--animated");
  });
  it("offers both ways in, and says what is not included", () => {
    const html = renderToStaticMarkup(<Onboarding interpretRules={async (text) => ({ text, interpretation: [] })} onFinish={async () => {}} />);
    expect(html).toContain("Come on in<small>with pretend stuff");
    expect(html).toContain("Take me home<small>with your stuff");
    const home = renderToStaticMarkup(<TakeHomePage onBack={noop} onTry={noop} />);
    expect(home.match(/<li>/g)).toHaveLength(4);
    expect(home).toContain("and Todoist. No mail yet");
    expect(home).toContain("Composio may charge you");
    expect(home.match(/href="[^"]+"/g)).toEqual([`href="${REPO_URL}"`, 'href="https://fly.io/dashboard"', `href="${REPO_URL}#get-your-own-elf"`, `href="${REPO_URL}#add-your-google-calendar"`]);
  });
  it("calls nothing pretend in a copy with real accounts", () => {
    const html = renderToStaticMarkup(<Onboarding sampleData={false} interpretRules={async (text) => ({ text, interpretation: [] })} onFinish={async () => {}} />);
    expect(html).toContain("Come on in");
    expect(html).toContain("untangle the rest");
    expect(html).not.toContain("to-dos");
    expect(html).not.toMatch(/pretend|Take me home/);
  });
  it("preselects Helper with real radios and states what is always asked", () => {
    const html = renderToStaticMarkup(<TrustPage {...base} flow={firstPage} />);
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html.match(/<input[^>]*checked=""[^>]*>/g)).toEqual([expect.stringContaining('value="helper"')]);
    for (const word of ["Delete", "merge", "medical", "legal", "financial", "exams", "my own words", "clash", "sender"]) expect(html).toContain(word);
  });
  it("states exactly what Helper does", () => {
    expect(renderToStaticMarkup(<TrustPage {...base} flow={firstPage} />)).toContain("Does what can be undone. Else, asks.");
  });
  it("offers a way out only when there is somewhere to go", () => {
    const page = (onCancel?: () => void) => renderToStaticMarkup(
      <Onboarding interpretRules={async (text) => ({ text, interpretation: [] })} onFinish={async () => {}} onCancel={onCancel} />,
    );
    expect(page()).not.toContain("Leave without saving");
    expect(page(noop)).toContain("Leave without saving");
  });
  it("has no text box unless free text is allowed", () => {
    expect(rulesPage(false)).not.toMatch(/<textarea|type="text"/);
    expect(rulesPage(true)).toContain("<textarea");
  });
  it("shows the rule maker only once its card is ticked", () => {
    expect(rulesPage(false)).not.toContain("<select");
    const html = renderToStaticMarkup(<RulesPage {...base} flow={{ ...firstPage, customOn: true }} allowFreeText={false} onRead={noop} />);
    expect(html).toMatch(/<option[^>]*selected=""[^>]*>Say no to</);
    expect(html).toMatch(/<option[^>]*selected=""[^>]*>Fridays</);
  });
  it("shows only what interpretRules returned, as text", () => {
    const flow: Flow = { ...firstPage, page: "confirm", reading: { text: "a", status: "ready", rules: { text: "a", interpretation: ["<b>Only this</b>"] } } };
    const html = renderToStaticMarkup(<ConfirmPage {...base} flow={flow} onRead={noop} onConfirm={noop} />);
    expect(html).toContain("&lt;b&gt;Only this&lt;/b&gt;");
    expect(html.match(/<li>/g)).toHaveLength(1);
  });
});
