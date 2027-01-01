import { DEFAULT_ELF, type ElfProfile } from "../../shared/elf.ts";
import type { CustomRule, RulePresetId } from "../../shared/rule-presets.ts";
import type { InviteRules, Settings, TrustLevel } from "../../shared/types.ts";
import type { ElfPose } from "../elf/poses.ts";
import { buildRulesText, splitRulesText } from "./rules.ts";

/** The pages in order. To add one, put it here and give it a pose, a line and a page component. */
export const PAGES = ["meet", "adopt", "trust", "rules", "confirm"] as const;
export type Page = (typeof PAGES)[number];

/** What came back for one exact rules text. */
export type Reading =
  | { text: string; status: "loading" }
  | { text: string; status: "failed"; error: string }
  | { text: string; status: "ready"; rules: InviteRules };

export type Saving = { status: "no" | "busy" | "done" } | { status: "failed"; error: string };

export interface Flow {
  page: Page;
  elf: ElfProfile;
  trustLevel: TrustLevel;
  pickedIds: readonly RulePresetId[];
  /** The rule they built themselves. It counts only while its card is ticked. */
  custom: CustomRule;
  customOn: boolean;
  freeText: string;
  /** The person tried to continue without any rule. */
  needsRule: boolean;
  reading: Reading | null;
  saving: Saving;
}

export const firstPage: Flow = {
  page: PAGES[0], elf: DEFAULT_ELF, trustLevel: "helper", pickedIds: [], custom: { answer: 1, event: 4 }, customOn: false, freeText: "", needsRule: false, reading: null, saving: { status: "no" },
};

/** Ticked for newcomers, so a hurried visitor isn't stopped. They still see and confirm these before anything is saved. */
const STARTER_RULES: readonly RulePresetId[] = ["no-mornings", "robotics"];

export type SavedChoices = Pick<Settings, "trustLevel" | "inviteRules" | "elf">;

/** Starts from choices that were saved before, if there are any. */
export function startFlow(saved: SavedChoices | undefined, allowFreeText: boolean): Flow {
  if (!saved) return { ...firstPage, pickedIds: STARTER_RULES };
  const { pickedIds, custom, freeText } = splitRulesText(saved.inviteRules?.text ?? "");
  return { ...firstPage, elf: saved.elf ?? DEFAULT_ELF, trustLevel: saved.trustLevel, pickedIds, custom: custom ?? firstPage.custom, customOn: custom !== null, freeText: allowFreeText ? freeText : "" };
}

export type FlowEvent =
  | { type: "next" | "back" }
  | { type: "elf"; elf: ElfProfile }
  | { type: "trust"; level: TrustLevel }
  | { type: "toggle-rule"; id: RulePresetId }
  | { type: "toggle-custom" }
  | { type: "custom"; custom: CustomRule }
  | { type: "free-text"; text: string }
  | { type: "read-rules" }
  | { type: "read"; reading: Exclude<Reading, { status: "loading" }> }
  | { type: "saving"; saving: Saving };

export const rulesText = (flow: Flow) => buildRulesText(flow.pickedIds, flow.freeText, flow.customOn ? flow.custom : null);

/** Text that must be interpreted if the person continues now, or null if it isn't needed. */
export function textToRead(flow: Flow): string | null {
  const text = rulesText(flow);
  if (!text) return null;
  return flow.reading?.text === text && flow.reading.status !== "failed" ? null : text;
}

export function step(flow: Flow, event: FlowEvent): Flow {
  // While choices are being saved, and after, they can no longer change.
  if ((flow.saving.status === "busy" || flow.saving.status === "done") && event.type !== "saving") return flow;

  switch (event.type) {
    case "next":
    case "back": {
      const page = PAGES[PAGES.indexOf(flow.page) + (event.type === "next" ? 1 : -1)] ?? flow.page;
      return { ...flow, page, needsRule: false, saving: { status: "no" } };
    }
    case "elf":
      return { ...flow, elf: event.elf };
    case "trust":
      return { ...flow, trustLevel: event.level };
    case "toggle-rule": {
      const on = flow.pickedIds.includes(event.id);
      const pickedIds = on ? flow.pickedIds.filter((id) => id !== event.id) : [...flow.pickedIds, event.id];
      return { ...flow, pickedIds, needsRule: false };
    }
    case "toggle-custom":
      return { ...flow, customOn: !flow.customOn, needsRule: false };
    case "custom":
      return { ...flow, custom: event.custom };
    case "free-text":
      return { ...flow, freeText: event.text, needsRule: false };
    case "read-rules": {
      if (!rulesText(flow)) return { ...flow, needsRule: true };
      const text = textToRead(flow);
      return { ...flow, page: "confirm", reading: text ? { text, status: "loading" } : flow.reading };
    }
    case "read":
      // An answer about rules that have since changed is ignored.
      return flow.reading?.text === event.reading.text && flow.reading.status === "loading"
        ? { ...flow, reading: event.reading }
        : flow;
    case "saving":
      return { ...flow, saving: event.saving };
  }
}

const MEET_POSES = ["caught", "mischief", "hiding"] as const;
export const TRUST_POSES = { watch: "hiding", helper: "working", trusted: "proud" } as const;

/** `looksAway` counts how often the tab was hidden: on the first page the elf changes only then. */
export function elfPose(flow: Flow, looksAway = 0): ElfPose {
  if (flow.saving.status === "done") return "proud";
  if (flow.saving.status === "failed") return "sorry";
  switch (flow.page) {
    case "meet": return MEET_POSES[looksAway % MEET_POSES.length] ?? "caught";
    case "trust": return TRUST_POSES[flow.trustLevel];
    case "adopt":
    case "rules": return "idle";
    case "confirm":
      if (flow.reading?.status === "ready") return "holding-card";
      return flow.reading?.status === "failed" ? "sorry" : "working";
  }
}

/** Rejects if the work takes too long, so nobody is stuck on a waiting page. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("That took too long.")), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
