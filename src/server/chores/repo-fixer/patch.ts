import { z } from "zod";
import type { FileChange } from "../../../shared/types.ts";
import type { ChoreConfig } from "../types.ts";
import { addsSecret, forbiddenPath } from "./safety.ts";

export const FIX_KINDS = ["typo", "broken-link", "failing-test", "small-bug"] as const;
export type FixKind = (typeof FIX_KINDS)[number];

const fixSchema = z.strictObject({
  fix: z.strictObject({
    kind: z.enum(FIX_KINDS),
    summary: z.string().min(1).max(300),
    confidence: z.number().min(0).max(1),
    edits: z.array(z.strictObject({
      path: z.string().min(1).max(300),
      find: z.string().min(1).max(20_000),
      replace: z.string().max(20_000),
    })).min(1).max(50),
  }).nullable(),
});
export type Fix = NonNullable<z.infer<typeof fixSchema>["fix"]>;
export const parseFix = (value: unknown): Fix | null => fixSchema.parse(value).fix;

/** The patch can't be used. The message is safe to show. */
export class PatchError extends Error {}

/** Applies the edits to the files the model was shown, and to nothing else. */
export function applyEdits(edits: Fix["edits"], shown: FileChange[]): FileChange[] {
  const before = new Map(shown.map((file) => [file.path, file.content]));
  const after = new Map<string, string>();
  for (const { path, find, replace } of edits) {
    const current = after.get(path) ?? before.get(path);
    if (forbiddenPath(path) || current === undefined) throw new PatchError("The fix touched a file the elf must leave alone.");
    const at = current.indexOf(find);
    if (at < 0 || current.indexOf(find, at + 1) >= 0) throw new PatchError("The fix did not match the code.");
    after.set(path, current.slice(0, at) + replace + current.slice(at + find.length));
  }
  const files = [...after].filter(([path, content]) => content !== before.get(path)).map(([path, content]) => ({ path, content }));
  if (files.length === 0) throw new PatchError("The fix changed nothing.");
  for (const { path, content } of files) assertSafeChange(path, before.get(path) ?? "", content);
  return files;
}

export function assertSafeChange(path: string, before: string, after: string) {
  if (forbiddenPath(path)) throw new PatchError("The fix touched a file the elf must leave alone.");
  if (addsSecret(before, after)) throw new PatchError("The fix would have added something that looks like a password or key.");
}

/** Added plus removed lines, like `git diff --numstat`. */
export function changedLines(before: string, after: string): number {
  const a = before.split("\n");
  const b = after.split("\n");
  while (a.length && b.length && a[0] === b[0]) { a.shift(); b.shift(); }
  while (a.length && b.length && a.at(-1) === b.at(-1)) { a.pop(); b.pop(); }
  // Longest common subsequence, one row at a time.
  let row = new Array<number>(b.length + 1).fill(0);
  for (const line of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) {
      next[j] = line === b[j - 1] ? (row[j - 1] ?? 0) + 1 : Math.max(row[j] ?? 0, next[j - 1] ?? 0);
    }
    row = next;
  }
  return a.length + b.length - 2 * (row[b.length] ?? 0);
}

export interface PatchSize { files: number; lines: number }
export function patchSize(files: FileChange[], before: (path: string) => string): PatchSize {
  return { files: files.length, lines: files.reduce((sum, f) => sum + changedLines(before(f.path), f.content), 0) };
}
export const isTooLarge = (size: PatchSize, config: ChoreConfig) =>
  size.files > config.repoMaxFiles || size.lines > config.repoMaxChangedLines;
