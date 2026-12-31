/** Ready-made invitation rules. On the public demo, visitors pick from these instead of typing. Join the chosen `text`s with newlines. */
export const RULE_PRESETS = [
  { id: "no-mornings", label: "No early mornings", text: "Nothing before 10 AM" },
  { id: "robotics", label: "Always robotics", text: "Always say yes to robotics" },
  { id: "no-networking", label: "No networking", text: "No networking events" },
  { id: "free-sundays", label: "Free Sundays", text: "Keep Sundays free" },
] as const satisfies readonly { id: string; label: string; text: string }[];
export type RulePresetId = (typeof RULE_PRESETS)[number]["id"];
