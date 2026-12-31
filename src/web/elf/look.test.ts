import { expect, test } from "vitest";
import { DEFAULT_LOOK, HAIRS, lookStyle, OUTFITS, SKINS, tint } from "./look.ts";

test("every choice gives the drawing every color it reads", () => {
  const names = Object.values(tint).map((v) => v.slice(4, -1)).sort();
  for (const outfit of OUTFITS) for (const skin of SKINS) for (const hair of HAIRS) {
    const style = lookStyle({ ...DEFAULT_LOOK, outfit, skin, hair });
    expect(Object.keys(style).sort()).toEqual(names);
    for (const color of Object.values(style)) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  }
});
