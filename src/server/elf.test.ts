import { expect, test } from "vitest";
import { DEFAULT_ELF, DEFAULT_LOOK } from "../shared/elf.ts";
import { elfInput, readElf } from "./elf.ts";

const look = { outfit: "plum", skin: "deep", hair: "silver", accessory: "holly" } as const;

test("the public demo takes listed names only", () => {
  expect(elfInput(false).safeParse({ name: "Bramble", look }).data).toEqual({ name: "Bramble", look });
  expect(elfInput(false).safeParse({ name: "Mary Ann", look }).success).toBe(false);
  expect(elfInput(true).safeParse({ name: " Mary Ann", look }).data?.name).toBe("Mary Ann");
  expect(elfInput(true).safeParse({ name: "<script>", look }).success).toBe(false);
});
test("a look that isn't on offer is refused", () => {
  for (const bad of [{ ...look, outfit: "neon" }, { outfit: "plum" }, null, "plum"]) expect(elfInput(true).safeParse({ name: "Bramble", look: bad }).success).toBe(false);
});
test("saved elves fall back one choice at a time", () => {
  expect(readElf(undefined)).toEqual(DEFAULT_ELF);
  expect(readElf("junk")).toEqual(DEFAULT_ELF);
  expect(readElf({ name: "Bramble" })).toEqual({ name: "Bramble", look: DEFAULT_LOOK });
  expect(readElf({ name: "", look: { ...look, hair: "tartan" } })).toEqual({ name: DEFAULT_ELF.name, look: { ...look, hair: "ginger" } });
});
