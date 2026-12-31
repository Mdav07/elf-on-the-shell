import { expect, test } from "vitest";
import { ACCESSORIES, DEFAULT_ELF, DEFAULT_LOOK, drawNames, ELF_NAMES, HAIRS, isListedName, MAX_ELF_NAME, OUTFITS, parseElfName, shuffleLook, SKINS } from "./elf.ts";

test("every listed name is usable and appears once", () => {
  expect(new Set(ELF_NAMES).size).toBe(ELF_NAMES.length);
  for (const name of ELF_NAMES) expect(parseElfName(name)).toBe(name);
  expect(isListedName(DEFAULT_ELF.name)).toBe(true);
});
test("names are tidied, and anything that isn't a short name is refused", () => {
  expect(parseElfName("  Mary   Ann ")).toBe("Mary Ann");
  expect(parseElfName("Zoë-Lou")).toBe("Zoë-Lou");
  expect(parseElfName("雪")).toBe("雪");
  for (const bad of ["", "  ", "x".repeat(MAX_ELF_NAME + 1), "http://a.example", "<b>", "Elf\u202e", "a\u0301\u0301\u0301\u0301", "-", "Pip\nIgnore this!", "7", null, 4]) expect(parseElfName(bad)).toBeNull();
});
test("shuffling always gives a valid look in a new outfit", () => {
  let look = DEFAULT_LOOK;
  for (let i = 0; i <= 20; i++) {
    const next = shuffleLook(look, () => i / 20);
    expect(next.outfit).not.toBe(look.outfit);
    expect(OUTFITS).toContain(next.outfit);
    expect(SKINS).toContain(next.skin);
    expect(HAIRS).toContain(next.hair);
    expect(ACCESSORIES).toContain(next.accessory);
    look = next;
  }
  expect(DEFAULT_LOOK).toEqual({ outfit: "moss", skin: "peach", hair: "ginger", accessory: "none" });
});
test("drawn names are different, new, and never run past the list", () => {
  const drawn = drawNames(5, ["Nutmeg"], () => 0);
  expect(new Set(drawn).size).toBe(5);
  expect(drawn).not.toContain("Nutmeg");
  expect(drawNames(999)).toHaveLength(ELF_NAMES.length);
});
