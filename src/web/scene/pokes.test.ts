import { expect, test } from "vitest";
import { POKES, pokeLine, type Poke } from "./pokes.ts";

test("every poke answers in one short line", () => {
  for (const poke of Object.keys(POKES) as Poke[]) expect(pokeLine(poke, null, null).length).toBeLessThanOrEqual(56);
});
test("poking the elf's own hiding spot gets a fib that doesn't name it", () => {
  expect(pokeLine("tree", "christmas-tree", null)).toContain("Nobody's here");
  expect(pokeLine("tree", "lamp", null)).toBe(POKES.tree.says);
  expect(pokeLine("jar", null, "stolen-cookie")).toContain("What crumbs");
});
