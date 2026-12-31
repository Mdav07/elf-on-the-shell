import type { ElfProfile } from "./elf.ts";
import type { BouncerRules, HouseState, TrustLevel } from "./types.ts";

/** Page <-> server routes. Errors are `{ error: string }` with a 4xx or 5xx status. */
export interface Api {
  "GET /api/house": { response: HouseState };
  /** Leaving out `elf` keeps the current one. */
  "POST /api/onboarding": { body: { trustLevel: TrustLevel; bouncerRules: BouncerRules; elf?: ElfProfile }; response: HouseState };
  /** Returns how the elf understood the rules. Saves nothing. */
  "POST /api/rules/interpret": { body: { text: string }; response: BouncerRules };
  /** 409 if a night is already running, 429 if the demo cap or cooldown applies. */
  "POST /api/night": { body: Record<string, never>; response: HouseState };
  "POST /api/questions/:id": { body: { approve: boolean }; response: HouseState };
  "POST /api/actions/:id/undo": { body: Record<string, never>; response: HouseState };
}
