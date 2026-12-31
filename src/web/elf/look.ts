import { createContext, type CSSProperties } from "react";
import { palette as c } from "../theme/palette.ts";

export const OUTFITS = ["moss", "frost", "plum", "gingerbread"] as const;
export const SKINS = ["peach", "honey", "tan", "brown", "deep"] as const;
export const HAIRS = ["ginger", "blond", "chestnut", "black", "silver"] as const;
export const ACCESSORIES = ["none", "glasses", "holly", "earring", "freckles"] as const;

export interface ElfLook {
  outfit: (typeof OUTFITS)[number];
  skin: (typeof SKINS)[number];
  hair: (typeof HAIRS)[number];
  accessory: (typeof ACCESSORIES)[number];
}

export const DEFAULT_LOOK: ElfLook = { outfit: "moss", skin: "peach", hair: "ginger", accessory: "none" };

/** The look of every elf below it. An elf's own `look` prop wins. */
export const ElfLookContext = createContext<ElfLook>(DEFAULT_LOOK);

/** Main color, shade and hat stripe. */
export const OUTFIT_COLORS: Record<ElfLook["outfit"], readonly [string, string, string]> = {
  moss: [c.moss, c.mossDark, c.mossLight],
  frost: ["#6fa9c4", "#4f87a3", "#a5d2e0"],
  plum: ["#9a74a8", "#775386", "#c0a0cb"],
  gingerbread: ["#c98549", "#a56632", "#e6b07a"],
};
/** Skin, nose and ear or cheek pink. */
export const SKIN_COLORS: Record<ElfLook["skin"], readonly [string, string, string]> = {
  peach: [c.skin, c.skinShade, c.blush],
  honey: ["#f3c08f", "#e2a570", "#ec8a72"],
  tan: ["#d99b6c", "#c38152", "#d9705c"],
  brown: ["#a96f4a", "#935a38", "#c4584f"],
  deep: ["#8b5a46", "#754737", "#bd5656"],
};
/** Hair and brows. */
export const HAIR_COLORS: Record<ElfLook["hair"], readonly [string, string]> = {
  ginger: [c.hair, c.bootDark],
  blond: ["#f0c766", "#a87a35"],
  chestnut: ["#8a5236", "#5c3526"],
  black: ["#4d3f47", "#332a30"],
  silver: ["#dcdbe0", "#8c8791"],
};

const NAMES = ["outfit", "outfit-dark", "outfit-light", "skin", "skin-dark", "blush", "hair", "brow"] as const;

/** Colors the drawing reads. Set once on the elf's <svg>. */
export const tint = Object.fromEntries(NAMES.map((n) => [n, `var(--elf-${n})`])) as Record<(typeof NAMES)[number], string>;

export function lookStyle({ outfit, skin, hair }: ElfLook): CSSProperties {
  const values = [...OUTFIT_COLORS[outfit], ...SKIN_COLORS[skin], ...HAIR_COLORS[hair]];
  return Object.fromEntries(NAMES.map((n, i) => [`--elf-${n}`, values[i]])) as CSSProperties;
}
