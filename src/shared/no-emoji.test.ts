import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("the app uses its own drawings, never emoji", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.(tsx?|css)$/.test(f) && !f.includes(".test."));
  expect(files.length).toBeGreaterThan(50);
  expect(files.filter((f) => /\p{Extended_Pictographic}|[✓✕✗⋯▶]/u.test(readFileSync(`src/${f}`, "utf8")))).toEqual([]);
});
