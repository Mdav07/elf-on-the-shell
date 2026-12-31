import { describe, expect, it } from "vitest";
import { RULE_PRESETS } from "../../shared/rule-presets.ts";
import { buildRulesText, FREE_TEXT_MAX, readableRules, splitRulesText } from "./rules.ts";

const [first, second] = RULE_PRESETS;

describe("buildRulesText", () => {
  it("gives the same text whatever order the presets were picked in", () => {
    expect(buildRulesText([second.id, first.id])).toBe(`${first.text}\n${second.text}`);
    expect(buildRulesText([first.id, second.id])).toBe(`${first.text}\n${second.text}`);
  });
  it("is empty without rules", () => {
    expect(buildRulesText([], "  \n ")).toBe("");
  });
  it("adds typed rules after presets, trimmed and capped", () => {
    expect(buildRulesText([first.id], " No karaoke \n\n")).toBe(`${first.text}\nNo karaoke`);
    expect(buildRulesText([], "x".repeat(FREE_TEXT_MAX + 50))).toHaveLength(FREE_TEXT_MAX);
  });
});

describe("splitRulesText", () => {
  it("undoes buildRulesText", () => {
    expect(splitRulesText(buildRulesText([second.id, first.id], "No karaoke"))).toEqual({ pickedIds: [first.id, second.id], freeText: "No karaoke" });
    expect(splitRulesText("")).toEqual({ pickedIds: [], freeText: "" });
  });
});

describe("readableRules", () => {
  it("drops blank lines and refuses an empty reading", () => {
    expect(readableRules({ text: "a", interpretation: [" One ", " "] })).toEqual({ text: "a", interpretation: ["One"] });
    expect(() => readableRules({ text: "a", interpretation: [" "] })).toThrow();
  });
});
