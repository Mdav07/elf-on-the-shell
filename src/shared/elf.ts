/** Everything a person can choose about their elf. The art keeps the colors; these are only ids. */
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
export interface ElfProfile { name: string; look: ElfLook }

/** On the public demo everyone shares one elf, so its name always comes from this list. */
export const ELF_NAMES = [
  "Nutmeg", "Figwick", "Bramble", "Thimble", "Marzipan", "Tinsel", "Crumpet", "Juniper", "Bobbin", "Quince",
  "Truffle", "Clove", "Fidget", "Mulberry", "Thistle", "Biscuit", "Wisp", "Tansy", "Toffee", "Acorn",
  "Merribell", "Noodle", "Sorrel", "Button", "Treacle", "Fennel", "Tuppence", "Dapple", "Tumble", "Tinklewick",
] as const;

export const DEFAULT_LOOK: ElfLook = { outfit: "moss", skin: "peach", hair: "ginger", accessory: "none" };
export const DEFAULT_ELF: ElfProfile = { name: ELF_NAMES[0], look: DEFAULT_LOOK };

export const MAX_ELF_NAME = 20;
/** Letters of any alphabet, with single spaces, hyphens or apostrophes between them. */
const NAME_PATTERN = /^\p{L}\p{M}{0,2}(?:[ '’-]?\p{L}\p{M}{0,2})*$/u;

export const isListedName = (name: string): boolean => (ELF_NAMES as readonly string[]).includes(name);

/** The tidied name, or null if it can't be used. */
export function parseElfName(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 200) return null;
  const name = input.normalize("NFC").trim().replace(/\s+/g, " ");
  return [...name].length <= MAX_ELF_NAME && NAME_PATTERN.test(name) ? name : null;
}

const pick = <T>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))]!;

/** A random look. The outfit always changes, so the button never seems to do nothing. */
export const shuffleLook = (current: ElfLook, random: () => number = Math.random): ElfLook => ({
  outfit: pick(OUTFITS.filter((o) => o !== current.outfit), random),
  skin: pick(SKINS, random),
  hair: pick(HAIRS, random),
  accessory: pick(ACCESSORIES, random),
});

/** Different names from the list, leaving out the ones in `except`. */
export function drawNames(count: number, except: readonly string[] = [], random: () => number = Math.random): string[] {
  const left: string[] = ELF_NAMES.filter((n) => !except.includes(n));
  const drawn: string[] = [];
  while (drawn.length < count && left.length > 0) drawn.push(...left.splice(left.indexOf(pick(left, random)), 1));
  return drawn;
}
