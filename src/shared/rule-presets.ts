/** Ready-made invitation rules. On the public demo, visitors pick from these or build one below instead of typing. Join the chosen `text`s with newlines. */
export const RULE_PRESETS = [
  { id: "no-mornings", label: "No early mornings", text: "Nothing before 10 AM" },
  { id: "robotics", label: "Always robotics", text: "Always say yes to robotics" },
  { id: "no-networking", label: "No networking", text: "No networking events" },
] as const satisfies readonly { id: string; label: string; text: string }[];
export type RulePresetId = (typeof RULE_PRESETS)[number]["id"];

/** Build your own. Both halves come from a list, because the public house is shared and nobody should see a stranger's words. */
export const CUSTOM_ANSWERS = [
  { label: "Say yes to", text: "Say yes to" },
  { label: "Say no to", text: "Say no to" },
  { label: "Ask me about", text: "Ask you about" },
] as const;
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const quoted = (words: string[]) => words.map((word) => `"${word}"`);
const titled = (label: string, last: string, ...first: string[]) => ({ label, text: `with ${[quoted(first).join(", "), ...quoted([last])].filter(Boolean).join(" or ")} in the title` });
export const CUSTOM_EVENTS: readonly { group: string; options: readonly { label: string; text: string }[] }[] = [
  { group: "Days", options: [...days.map((day) => ({ label: `${day}s`, text: `on ${day}` })), { label: "weekends", text: "on Saturday or Sunday" }] },
  { group: "Times", options: [
    ...["8", "9", "11"].map((h) => ({ label: `anything before ${h} AM`, text: `starting before ${h}:00 AM` })),
    { label: "anything before noon", text: "starting before 12:00 PM" },
    ...["3", "5", "7", "9"].map((h) => ({ label: `anything from ${h} PM`, text: `starting at or after ${h}:00 PM` })),
  ] },
  { group: "Length", options: [{ label: "anything over an hour", text: "longer than 60 minutes" }, { label: "anything over 2 hours", text: "longer than 120 minutes" }] },
  { group: "Kinds", options: [
    titled("classes and lessons", "class", "lesson", "lessons"), titled("parties", "party", "birthday"), titled("meetings", "meeting", "planning"),
    titled("swaps", "swap"), titled("trivia and games", "trivia", "game", "games"), titled("coffee", "coffee"),
  ] },
];
/** Places in the two lists above. */
export interface CustomRule { answer: number; event: number }
const events = CUSTOM_EVENTS.flatMap((group) => group.options);
/** The same exact sentence the elf confirms and enforces. */
export const customRuleText = ({ answer, event }: CustomRule): string => `${CUSTOM_ANSWERS[answer]!.text} events ${events[event]!.text}.`;
export const CUSTOM_RULES: ReadonlyMap<string, CustomRule> = new Map(
  CUSTOM_ANSWERS.flatMap((_, answer) => events.map((_, event) => [customRuleText({ answer, event }), { answer, event }] as const)),
);
