import { RULE_PRESETS, type RulePresetId } from "../../shared/rule-presets.ts";
import type { BouncerRules } from "../../shared/types.ts";

export const FREE_TEXT_MAX = 500;

/** One rule per line, presets first and in list order, so the same choices always give the same text. */
export function buildRulesText(pickedIds: readonly RulePresetId[], freeText = ""): string {
  const picked = RULE_PRESETS.filter((rule) => pickedIds.includes(rule.id)).map((rule) => rule.text);
  const typed = freeText.slice(0, FREE_TEXT_MAX).split("\n").map((line) => line.trim()).filter(Boolean);
  return [...picked, ...typed].join("\n");
}

/** The other way around: which presets a saved text holds, and what was typed. */
export function splitRulesText(text: string): { pickedIds: RulePresetId[]; freeText: string } {
  const lines = text.split("\n");
  return {
    pickedIds: RULE_PRESETS.filter((rule) => lines.includes(rule.text)).map((rule) => rule.id),
    freeText: lines.filter((line) => !RULE_PRESETS.some((rule) => rule.text === line)).join("\n"),
  };
}

/** Drops blank lines. Throws when nothing is left, because there would be nothing to confirm. */
export function readableRules(rules: BouncerRules): BouncerRules {
  const interpretation = rules.interpretation.map((line) => line.trim()).filter(Boolean);
  if (interpretation.length === 0) throw new Error("I couldn't make sense of those rules.");
  return { ...rules, interpretation };
}
