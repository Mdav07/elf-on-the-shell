import type { ActionKind, ActionPayload, Decision, ProposedAction, TrustLevel } from "../../shared/types.ts";

/** More than this many actions from one chore in one night counts as unusual. */
export const MAX_ACTIONS_PER_CHORE = 10;
export const MIN_CONFIDENCE = 0.75;

/**
 * What each kind of action needs. This table, not the chore or the model, decides what is routine.
 * "solo" actions affect only the user's own things and can be undone.
 * "routine" actions tell someone else something fixed, so only Trusted may do them unasked.
 * "ask" always needs permission.
 */
const POLICY: Record<ActionKind, "solo" | "routine" | "ask"> = {
  "sheet.suggest": "solo",
  "calendar.admit": "solo",
  "calendar.move": "solo",
  "task.complete": "solo",
  "task.shrink": "solo",
  "repo.open-pr": "solo",
  "calendar.decline": "routine",
  "message.template": "routine",
  "message.freeform": "ask",
};

const SENSITIVE = new RegExp(
  "\\b(" + [
    "doctor", "dentist", "medical", "medication", "prescription", "therap(y|ist)", "hospital", "clinic", "surgery", "diagnos\\w*", "oncolog\\w*", "psychiatr\\w*",
    "lawyer", "attorney", "legal", "lawsuit", "court", "custody", "visa", "immigration",
    "bank", "loan", "mortgage", "tax(es)?", "salary", "payroll", "invoice", "tuition", "financial aid", "insurance",
    "exams?", "midterms?", "finals?",
  ].join("|") + ")\\b", "i");

const ask = (rule: string, explanation: string): Decision => ({ verdict: "ask", rule, explanation });

/** The one gate every action passes through. `position` is the action's place in its chore tonight, from 1. */
export function decide(action: ProposedAction, { trustLevel, position }: { trustLevel: TrustLevel; position: number }): Decision {
  if (trustLevel === "watch") {
    return { verdict: "suggest", rule: "watch-only", explanation: "You asked me to only watch, so I changed nothing." };
  }
  if (trustLevel !== "helper" && trustLevel !== "trusted") return ask("unknown-trust", "I wasn't sure how much you trust me.");

  const policy = Object.hasOwn(POLICY, action.payload.kind) ? POLICY[action.payload.kind] : undefined;
  if (!policy) return ask("unknown-action", "I haven't done this kind of thing before.");
  if (action.sensitive || looksSensitive(action)) return ask("sensitive", "This looks private or important, so it's your call.");
  if (action.ask) return ask(action.ask.code, action.ask.detail);
  if (!(action.confidence >= MIN_CONFIDENCE && action.confidence <= 1)) return ask("low-confidence", "I wasn't sure enough to do this alone.");
  if (position > MAX_ACTIONS_PER_CHORE) return ask("too-many", `I'd already done ${MAX_ACTIONS_PER_CHORE} things like this tonight.`);
  if (policy === "ask") return ask("free-form-message", "I don't send messages in my own words without asking.");
  if (policy === "routine") {
    return trustLevel === "trusted"
      ? { verdict: "allow", rule: "trusted-routine", explanation: "You trust me with routine replies." }
      : ask("contacts-people", "Someone else would hear about this.");
  }
  if (action.contactsPeople) return ask("contacts-people", "Someone else would hear about this.");
  if (!action.reversible) return ask("not-reversible", "This can't be undone.");
  return { verdict: "allow", rule: "reversible", explanation: "This can be undone." };
}

function looksSensitive(action: ProposedAction): boolean {
  return SENSITIVE.test([action.target, action.plain, action.reason, ...payloadText(action.payload), ...action.evidence.map((e) => e.summary)].join("\n"));
}

/** Code is left out: a variable called `tax` is not private. */
function payloadText(payload: ActionPayload): string[] {
  switch (payload.kind) {
    case "sheet.suggest": return payload.cells.map((c) => c.value);
    case "task.shrink": return [payload.title, payload.notes];
    case "message.template": return Object.values(payload.params);
    default: return [];
  }
}
