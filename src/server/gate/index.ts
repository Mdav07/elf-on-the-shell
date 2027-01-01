import type { ActionKind, ActionPayload, ChoreId, Decision, ProposedAction, TrustLevel } from "../../shared/types.ts";

/** More changes than this from one chore in one night is unusual, so then all of them ask. */
export const MAX_ACTIONS_PER_CHORE = 10;
export const MIN_CONFIDENCE = 0.75;

/**
 * What each kind of action needs. This table, not the chore or the model, decides what is routine.
 * "solo" actions affect only the user's own things and can be undone.
 * "routine" actions tell someone else something fixed, so only Trusted may do them unasked.
 * "ask" always needs permission.
 */
const POLICY: Record<ActionKind, { need: "solo" | "routine" | "ask"; chore?: ChoreId; templateId?: string }> = {
  "sheet.suggest": { need: "solo", chore: "signups" },
  "calendar.admit": { need: "solo", chore: "invites" },
  "calendar.move": { need: "solo", chore: "calendar" },
  "task.complete": { need: "solo", chore: "todos" },
  "task.shrink": { need: "solo", chore: "todos" },
  "task.add": { need: "solo", chore: "reminders" },
  "repo.open-pr": { need: "solo", chore: "code" },
  "calendar.decline": { need: "routine", chore: "invites", templateId: "event-decline" },
  "message.template": { need: "routine", chore: "signups", templateId: "signup-nudge" },
  "message.freeform": { need: "ask" },
};

const SENSITIVE = new RegExp(
  "\\b(" + [
    "doctor", "dentist", "medical", "medication", "prescription", "therap(y|ist)", "hospital", "clinic", "surgery", "diagnos\\w*", "oncolog\\w*", "psychiatr\\w*",
    "lawyer", "attorney", "legal", "lawsuit", "court", "custody", "visa", "immigration",
    "bank", "loan", "mortgage", "tax(es)?", "salary", "payroll", "invoice", "tuition", "financial( aid)?", "insurance", "rent", "payments?", "debts?",
    "exams?", "midterms?", "finals?",
  ].join("|") + ")\\b", "i");

const ask = (rule: string, explanation: string): Decision => ({ verdict: "ask", rule, explanation });

export interface GateFacts { trustLevel: TrustLevel; /** The only repo the elf may touch. */ repo: string; /** Kinds of change the user undid before. */ learned?: readonly ActionKind[] }

/** The one gate every action passes through. Takes a chore's whole plan, so it can notice an unusually big one. */
export function decideAll(actions: ProposedAction[], facts: GateFacts): Decision[] {
  const decisions = actions.map((a) => {
    const decision = decideOne(a, facts);
    // Learning only ever turns a yes into a question, never the other way around.
    return decision.verdict === "allow" && facts.learned?.includes(a.payload.kind) ? ask("learned", "You undid one of these before, so I'm asking first.") : decision;
  });
  const changes = decisions.filter((d) => d.verdict === "allow").length;
  if (changes <= MAX_ACTIONS_PER_CHORE) return decisions;
  return decisions.map((d) => (d.verdict === "allow" ? ask("too-many", `That would be ${changes} changes like this in one night, far more than usual.`) : d));
}

function decideOne(action: ProposedAction, { trustLevel, repo }: GateFacts): Decision {
  const { payload } = action;
  if (payload.kind === "repo.open-pr" && (!repo || payload.repo !== repo)) {
    return { verdict: "deny", rule: "repo-not-allowed", explanation: "I may only touch the one code project you picked." };
  }
  if (trustLevel === "watch") {
    return { verdict: "suggest", rule: "watch-only", explanation: "You asked me to only watch, so I changed nothing." };
  }
  if (trustLevel !== "helper" && trustLevel !== "trusted") return ask("unknown-trust", "I wasn't sure how much you trust me.");

  const policy = Object.hasOwn(POLICY, payload.kind) ? POLICY[payload.kind] : undefined;
  if (!policy || (policy.chore && policy.chore !== action.chore)) return ask("unknown-action", "I haven't done this kind of thing before.");
  if (isSensitive(action)) return ask("sensitive", "This looks private or important, so it's your call.");
  if (action.ask) return ask(action.ask.code, action.ask.detail);
  if (policy.need === "ask") return ask("free-form-message", "I don't send messages in my own words without asking.");
  if (policy.templateId && !("templateId" in payload && payload.templateId === policy.templateId)) {
    return ask("unknown-template", "This isn't one of my usual messages.");
  }
  if (!(action.confidence >= MIN_CONFIDENCE && action.confidence <= 1)) return ask("low-confidence", "I wasn't sure enough to do this alone.");
  if (action.evidence.length === 0) return ask("no-evidence", "I had nothing to show you for this one.");
  if (policy.need === "routine") {
    return trustLevel === "trusted"
      ? { verdict: "allow", rule: "trusted-routine", explanation: "You trust me with routine replies." }
      : ask("contacts-people", "Someone else would hear about this.");
  }
  if (action.contactsPeople) return ask("contacts-people", "Someone else would hear about this.");
  if (!action.reversible) return ask("not-reversible", "This can't be undone.");
  return { verdict: "allow", rule: "reversible", explanation: "This can be undone." };
}

export const isSensitive = (action: ProposedAction): boolean => action.sensitive || looksSensitive(action);

function looksSensitive(action: ProposedAction): boolean {
  return SENSITIVE.test([action.target, action.plain, action.reason, ...payloadText(action.payload), ...action.evidence.map((e) => e.summary)].join("\n"));
}

/** Code is left out: a variable called `tax` is not private. */
function payloadText(payload: ActionPayload): string[] {
  switch (payload.kind) {
    case "sheet.suggest": return payload.cells.map((c) => c.value);
    case "task.add":
    case "task.shrink": return [payload.title, payload.notes];
    case "message.template": return Object.values(payload.params);
    default: return [];
  }
}
