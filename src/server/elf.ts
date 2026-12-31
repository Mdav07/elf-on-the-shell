import { z } from "zod";
import { ACCESSORIES, DEFAULT_ELF, DEFAULT_LOOK, HAIRS, isListedName, OUTFITS, parseElfName, SKINS, type ElfProfile } from "../shared/elf.ts";

// Lives on the server so the page doesn't have to download zod.
const outfit = z.enum(OUTFITS);
const skin = z.enum(SKINS);
const hair = z.enum(HAIRS);
const accessory = z.enum(ACCESSORIES);
const Name = z.string().transform((raw, ctx) => {
  const name = parseElfName(raw);
  if (name === null) ctx.addIssue({ code: "custom", message: "Not a usable name" });
  return name ?? z.NEVER;
});

/** An elf sent by the page. Anything not on offer is refused. */
export const elfInput = (anyName: boolean) =>
  z.object({ name: anyName ? Name : Name.refine(isListedName), look: z.object({ outfit, skin, hair, accessory }) });

const SavedElf = z.object({
  name: Name.catch(DEFAULT_ELF.name),
  look: z.object({
    outfit: outfit.catch(DEFAULT_LOOK.outfit), skin: skin.catch(DEFAULT_LOOK.skin),
    hair: hair.catch(DEFAULT_LOOK.hair), accessory: accessory.catch(DEFAULT_LOOK.accessory),
  }).catch(DEFAULT_LOOK),
}).catch(DEFAULT_ELF);

/** Reads a saved elf. Each choice that is missing or no longer offered falls back to the default. */
export const readElf = (saved: unknown): ElfProfile => SavedElf.parse(saved);
