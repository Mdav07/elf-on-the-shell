import { posix } from "node:path";
import type { FileChange } from "../../../shared/types.ts";
import { MAX_CONTEXT_BYTES, MAX_CONTEXT_FILES } from "./safety.ts";

const isDoc = (path: string) => /\.(md|mdx)$/i.test(path);

/** Which files to download first: ones the hint names, then docs, then the least nested. */
export function rankPaths(paths: string[], hint: string): string[] {
  const score = (path: string) => (names(hint, path) ? 100 : 0) + (isDoc(path) ? 10 : 0) - path.split("/").length;
  return [...paths].sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}

/** The few files most likely to matter for the hint, within the size limits. */
export function pickContext(pool: FileChange[], hint: string): FileChange[] {
  const quoted = [...hint.matchAll(/["'`“]([^"'`“”\n]{3,80})["'`”]/g)].map((m) => m[1] ?? "");
  const words = [...new Set(hint.toLowerCase().match(/[a-z]{5,}/g))].slice(0, 200);
  const score = ({ path, content }: FileChange) => {
    const text = content.toLowerCase();
    return (names(hint, path) ? 100 : 0) + quoted.filter((q) => content.includes(q)).length * 20
      + Math.min(words.filter((w) => text.includes(w)).length, 15) + (isDoc(path) ? 1 : 0);
  };
  const ranked = pool.map((file) => ({ file, score: score(file) })).sort((a, b) => b.score - a.score);
  const picked: FileChange[] = [];
  let bytes = 0;
  for (const { file } of ranked) {
    const size = Buffer.byteLength(file.content);
    if (picked.length === MAX_CONTEXT_FILES) break;
    if (bytes + size > MAX_CONTEXT_BYTES) continue;
    picked.push(file);
    bytes += size;
  }
  return picked;
}

const names = (hint: string, path: string) => hint.includes(path) || hint.includes(posix.basename(path));

/** Relative Markdown links that point at nothing in the repo. */
export function brokenLinks(files: FileChange[], allPaths: string[]): string[] {
  const known = new Set(allPaths.flatMap((path) => {
    const parts = path.split("/");
    return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
  }));
  return files.filter((file) => isDoc(file.path)).flatMap(({ path, content }) =>
    [...content.matchAll(/\]\(([^)\s]+)[^)]*\)/g)].flatMap((match) => {
      const link = (match[1] ?? "").replace(/[?#].*$/, "");
      if (!link || /^([a-z][a-z\d+.-]*:|\/\/)/i.test(link)) return [];
      const from = link.startsWith("/") ? "" : posix.dirname(path);
      const target = posix.join(from, safeDecode(link)).replace(/^\/|\/$/g, "");
      return target === "." || target === "" || known.has(target) ? [] : [`${path}: ${link}`];
    }));
}

function safeDecode(link: string) {
  try { return decodeURIComponent(link); } catch { return link; }
}
