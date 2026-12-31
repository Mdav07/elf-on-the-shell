import { stripVTControlCharacters } from "node:util";
import type { FileChange } from "../../../shared/types.ts";
import type { Issue } from "../../connectors/types.ts";
import type { Fix, FixKind } from "./patch.ts";
import { redactSecrets } from "./safety.ts";

export interface TestResult { status: "passed" | "failed" | "unfinished"; summary: string }

const LABEL: Record<FixKind, string> = {
  typo: "a typo", "broken-link": "a broken link", "failing-test": "a failing test", "small-bug": "a small bug",
};
const RHYME: Record<FixKind, string> = {
  typo: "One letter was lost in the snow overnight. I found it, I dressed it, I set it down right.",
  "broken-link": "This link led to nothing but snowdrifts and air. I nudged the sign over, and now it goes there.",
  "failing-test": "A light on the string had refused to glow green. One twist of the bulb, and it's fit to be seen.",
  "small-bug": "A bug in the garland was nibbling the bough. I showed it the door, and it's snow-sleeping now.",
};
export const rhymeFor = (kind: FixKind) => RHYME[kind];

const where = (files: FileChange[]) => files.length === 1 ? files[0]?.path ?? "" : `${files.length} files`;
export const titleFor = (kind: FixKind, files: FileChange[]) => `Fix ${LABEL[kind]} in ${where(files)}`;
export const plainFor = (repo: string, kind: FixKind, files: FileChange[], issue: Issue | null) =>
  `Open a pull request in ${repo} that fixes ${LABEL[kind]} in ${where(files)}${issue ? ` (issue #${issue.number})` : ""}. It will not be merged.`;

/** The model's words, minus anything that could ping people, link out, close issues or name our internals. */
export function cleanSummary(text: string): string {
  return redactSecrets(text)
    .replace(/\b(https?:\/\/|www\.)\S+/gi, "")
    .replace(/\bgh-\d+/gi, "")
    .replace(/\b(repo[-_ ]?fixer|potluck load balancer|the bouncer|the coroner|crash test dummy)\b/gi, "the elf")
    .replace(/[@#<>[\]`*_|\\]/g, "")
    .replace(/\s+/g, " ").trim().slice(0, 200);
}

export function bodyFor(fix: Fix, files: FileChange[], issue: Issue | null, command: string, tests: TestResult): string {
  const summary = cleanSummary(fix.summary);
  const result = {
    passed: `I ran \`${command}\` and it passed.`,
    failed: `I ran \`${command}\` and it did not pass, so please look closely.`,
    unfinished: `I tried to run \`${command}\`, but it did not finish, so please test this first.`,
  }[tests.status];
  return [
    "Hello! The elf made this small change overnight.",
    ...(summary ? [`**What changed:** ${summary}`] : []),
    `**Files:** ${files.map((f) => `\`${f.path}\``).join(", ")}`,
    `**Tests:** ${result}`,
    ...(issue ? [`Fixes #${issue.number}`] : []),
    "The elf never merges anything. That part is up to you.",
  ].join("\n\n");
}

/** The end of the output, where test tools put the result. */
export function summarizeOutput(output: string): string {
  const lines = stripVTControlCharacters(redactSecrets(output)).split("\n").map((line) => line.trim()).filter(Boolean);
  const text = lines.slice(-6).join(" / ");
  return text.length > 300 ? `…${text.slice(-300)}` : text || "No output.";
}
