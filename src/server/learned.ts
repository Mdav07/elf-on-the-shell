import type { ActionKind } from "../shared/types.ts";
import { getValue, setValue, type Db } from "./db/index.ts";

/** What the elf learned from being corrected: kinds of change it now asks about first. It can only ever make the elf more careful. */
const KEY = "learned.ask-first";

export const learnedKinds = (db: Db): ActionKind[] => getValue<ActionKind[]>(db, KEY) ?? [];
export const learn = (db: Db, kind: ActionKind): void => setValue(db, KEY, [...new Set([...learnedKinds(db), kind])]);
export const forget = (db: Db, kind: string): void => setValue(db, KEY, learnedKinds(db).filter((k) => k !== kind));
export const forgetAll = (db: Db): void => setValue(db, KEY, []);
