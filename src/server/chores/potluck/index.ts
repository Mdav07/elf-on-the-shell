import { createHash } from "node:crypto";
import type { ProposedAction, SkippedItem } from "../../../shared/types.ts";
import { ConflictError } from "../../connectors/types.ts";
import type { Chore, ChoreContext } from "../types.ts";
import { classify, looksLikeLabel, type Classified } from "./classify.ts";
import { CATEGORIES, readSignup, type Category, type Entry, type Signup } from "./sheet.ts";

const PHRASE: Record<Category, string> = { main: "a main dish", side: "a side dish", dessert: "a dessert", drink: "drinks" };
const IDEAS: Record<Category, string> = {
  main: "chili or a veggie lasagna", side: "a salad or warm bread", dessert: "a fruit crumble or fudge", drink: "hot cider or juice",
};
const RHYMES: Record<Reason, string[]> = {
  duplicate: ["Two of a kind on one table tonight? I penciled a swap in by candlelight.", "The same dish twice? Oh, what a sight! I left a wee note to set it right."],
  crowded: ["The table leans one way, as all elves can see. I scribbled a swap by the light of the tree.", "So much of one thing! My ears gave a twitch. I left a small note with a tasty switch."],
  undecided: ["A name with no dish? I gave it a think, and left an idea in peppermint ink."],
};
type Reason = "duplicate" | "crowded" | "undecided";
interface Swap { entry: Classified; reason: Reason; to: Category; matches?: Classified }

const fingerprint = (e: Entry) => createHash("sha256").update(JSON.stringify([e.name, e.dish])).digest("hex").slice(0, 12);
/** Ties the action to what the person had written, so act() can tell if the entry changed. */
const keyTail = (e: Entry) => `${e.cell}:${fingerprint(e)}`;
const label = (text: string, fallback: string) => (text && looksLikeLabel(text) ? text.replace(/\s+/g, " ") : fallback);
const nameOf = (e: Entry) => label(e.name, `the person in row ${e.row}`);
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const SENSITIVE = /\b(allerg\w*|celiac|coeliac|diabet\w*|medical|epipen|anaphyla\w*)\b/i;

function findSwaps(entries: Classified[]): { swaps: Swap[]; uncovered: Category[] } {
  const readable = entries.filter((e) => e.clear);
  const counts = new Map(CATEGORIES.map((c) => [c, readable.filter((e) => e.dish && e.category === c).length]));
  // Dishes a category could give up. Rows with an idea waiting may already be on their way out.
  const spare = new Map(CATEGORIES.map((c) => [c, readable.filter((e) => e.dish && e.category === c && !e.suggestion).length]));
  // An idea already in the sheet covers its gap, so later nights don't pile on more.
  const pending = (c: Category) => entries.some((e) => e.suggestion.toLowerCase().includes(`bring ${PHRASE[c]}`));
  const gaps = CATEGORIES.filter((c) => counts.get(c) === 0 && !pending(c));
  const swaps: Swap[] = [];
  const free = (e: Classified) => !e.suggestion && !swaps.some((s) => s.entry === e);

  for (const entry of readable.filter((e) => !e.dish && free(e))) {
    const to = gaps.shift();
    if (to) swaps.push({ entry, reason: "undecided", to });
  }
  const first = new Map<string, Classified>();
  for (const entry of readable.filter((e) => e.dish)) {
    const matches = first.get(entry.key);
    if (!matches) { first.set(entry.key, entry); continue; }
    if (!free(entry)) continue;
    const to = gaps.shift() ?? entry.category;
    if (!to) continue;
    swaps.push({ entry, reason: "duplicate", to, matches });
    if (entry.category && to !== entry.category) spare.set(entry.category, spare.get(entry.category)! - 1);
  }
  // Ask someone from a category that can spare a dish. Diet-specific dishes stay put.
  for (const to of [...gaps]) {
    const donor = readable.toReversed().find((e) => e.dish && e.category && free(e) && !e.key.includes("[") && spare.get(e.category)! >= 3);
    if (!donor) break;
    swaps.push({ entry: donor, reason: "crowded", to });
    spare.set(donor.category!, spare.get(donor.category!)! - 1);
    gaps.splice(gaps.indexOf(to), 1);
  }
  return { swaps, uncovered: gaps };
}

function describe({ entry, reason, to, matches }: Swap) {
  const dish = label(entry.dish, "this dish");
  const why = reason === "duplicate" ? `${nameOf(matches!)} is also bringing ${label(matches!.dish, "the same dish")}`
    : reason === "crowded" ? `There are plenty of ${entry.category === "drink" ? "drinks" : `${entry.category}s`} already`
    : "No dish is listed yet";
  const same = to === entry.category && reason === "duplicate";
  const ask = same ? `Could you bring a different ${to} instead?` : `Could you bring ${PHRASE[to]}${reason === "undecided" ? "" : " instead"}, like ${IDEAS[to]}?`;
  return { dish, why, note: `Swap idea: ${why}. ${ask}`, swap: same ? `a different ${to}` : PHRASE[to] };
}

function actionsFor(swap: Swap, sheet: Signup, ctx: ChoreContext, usedModel: boolean): ProposedAction[] {
  const { entry, reason, matches } = swap;
  const { dish, why, note, swap: idea } = describe(swap);
  const who = nameOf(entry);
  const rhymes = RHYMES[reason];
  const base = {
    chore: "potluck" as const, target: entry.dish ? `${who}: ${dish}` : who, reason: `${why}.`,
    evidence: [{
      type: "sheet" as const, sourceId: `${sheet.sheetId}:${entry.cell}`, observedAt: ctx.now().toISOString(),
      summary: matches ? `Rows ${matches.row} and ${entry.row} list the same dish` : `Row ${entry.row} of the signup sheet`,
    }],
    confidence: usedModel ? 0.9 : 0.85, urgent: false,
    sensitive: SENSITIVE.test(`${entry.dish} ${matches?.dish ?? ""}`),
  };
  const actions: ProposedAction[] = [{
    ...base, idempotencyKey: `${ctx.nightId}:potluck:suggest:${keyTail(entry)}`,
    payload: { kind: "sheet.suggest", sheetId: sheet.sheetId, cells: [{ range: entry.cell, value: note }] },
    plain: `Write a swap idea for ${who} in ${entry.cell}. Their own entry stays as it is.`,
    rhyme: rhymes[entry.row % rhymes.length]!, reversible: true, contactsPeople: false,
  }];
  if (EMAIL.test(entry.email) && entry.dish) {
    actions.push({
      ...base, idempotencyKey: `${ctx.nightId}:potluck:nudge:${keyTail(entry)}`,
      payload: { kind: "message.template", templateId: "potluck-nudge", to: entry.email, params: { name: who, dish, swap: idea } },
      plain: `Email ${who} at ${entry.email} to ask about bringing ${idea}. A sent email can't be undone.`,
      rhyme: "A jingle, a nudge, a polite little note: \"One swap, if you please?\" is all that I wrote.",
      reversible: false, contactsPeople: true,
    });
  }
  return actions;
}

/** No template covers "what did you mean?", so this always asks first. */
function clarify(entry: Classified, sheet: Signup, ctx: ChoreContext): ProposedAction {
  const who = nameOf(entry);
  return {
    idempotencyKey: `${ctx.nightId}:potluck:clarify:${keyTail(entry)}`, chore: "potluck", target: `Row ${entry.row} of the signup sheet`,
    payload: { kind: "message.freeform", to: entry.email, text: "Hi! We couldn't tell which dish you signed up to bring to the potluck. Could you update your row in the signup sheet?" },
    plain: `Email ${who} at ${entry.email} to ask which dish they meant. A sent email can't be undone.`,
    rhyme: "I squinted, I pondered, I scratched at my hat. A dish, I am certain, does not look like that.",
    reason: "The dish entry doesn't name a dish.", confidence: 0.6, reversible: false, contactsPeople: true, urgent: false,
    sensitive: SENSITIVE.test(entry.dish),
    evidence: [{ type: "sheet", sourceId: `${sheet.sheetId}:${entry.cell}`, summary: `Row ${entry.row} of the signup sheet`, observedAt: ctx.now().toISOString() }],
    ask: { code: "other", detail: "This message isn't one of the elf's fixed templates." },
  };
}

async function currentEntry(action: ProposedAction, ctx: ChoreContext): Promise<Entry> {
  const sheet = await readSignup(ctx.connectors.sheets, ctx.config.potluckSheetId, ctx.config.potluckRange);
  const entry = sheet.entries.find((e) => action.idempotencyKey.endsWith(`:${keyTail(e)}`));
  if (!entry) throw new ConflictError("That signup changed since the elf read it");
  return entry;
}

const undoShape = (record: Record<string, unknown>) => {
  const { cell, wrote } = record;
  if (typeof cell !== "string" || typeof wrote !== "string") throw new Error("This undo record doesn't belong to a sheet suggestion");
  return { cell, wrote };
};

export const potluck: Chore<Signup> = {
  id: "potluck",
  title: "Potluck Load Balancer",

  gather: (ctx) => readSignup(ctx.connectors.sheets, ctx.config.potluckSheetId, ctx.config.potluckRange),

  async decide(sheet, ctx) {
    if (!sheet.entries.some((e) => e.dish)) return { actions: [], skipped: [{ target: "Potluck sheet", reason: "Nobody has signed up with a dish yet." }] };
    const { entries, usedModel } = await classify(sheet.entries, ctx.connectors.model);
    const { swaps, uncovered } = findSwaps(entries);
    const actions = swaps.flatMap((s) => actionsFor(s, sheet, ctx, usedModel));
    const skipped: SkippedItem[] = [];
    for (const entry of entries.filter((e) => !e.clear)) {
      if (EMAIL.test(entry.email)) actions.push(clarify(entry, sheet, ctx));
      else skipped.push({ target: `Row ${entry.row} of the signup sheet`, reason: "The entry doesn't name a dish, so I left it alone." });
    }
    for (const c of uncovered) skipped.push({ target: `Missing: ${PHRASE[c]}`, reason: "Nobody is bringing this, and nobody had a dish to spare." });
    if (!usedModel) skipped.push({ target: "Look-alike dishes", reason: "I could only compare dish names tonight, so I may have missed some." });
    return { actions, skipped };
  },

  async act(action, ctx) {
    const { payload } = action;
    const { sheets, mail } = ctx.connectors;
    switch (payload.kind) {
      case "sheet.suggest": {
        const entry = await currentEntry(action, ctx);
        const [write] = payload.cells;
        if (payload.cells.length !== 1 || !write || write.range !== entry.cell || payload.sheetId !== ctx.config.potluckSheetId) {
          throw new Error("The elf may only write in its own suggestions column");
        }
        if (entry.suggestion && entry.suggestion !== write.value) throw new ConflictError("Someone already wrote in that suggestion cell");
        if (!entry.suggestion) await sheets.write(payload.sheetId, [write]);
        return { undo: { cell: write.range, wrote: write.value } };
      }
      case "message.template": {
        const entry = await currentEntry(action, ctx);
        if (entry.email !== payload.to) throw new ConflictError("That email address changed since the elf read it");
        const { name, dish, swap } = payload.params;
        await mail.send({
          to: payload.to, subject: "A small potluck swap idea",
          body: `Hi ${name},\n\nThank you for signing up to bring ${dish}. To balance the table, could you bring ${swap} instead? If you'd rather keep your dish, that's fine too.\n\nSent by a small, helpful elf`,
        });
        return { undo: null };
      }
      case "message.freeform": {
        const entry = await currentEntry(action, ctx);
        if (entry.email !== payload.to) throw new ConflictError("That email address changed since the elf read it");
        await mail.send({ to: payload.to, subject: "Your potluck signup", body: payload.text });
        return { undo: null };
      }
      default: throw new Error(`Unsupported action for the signup sheet: ${payload.kind}`);
    }
  },

  async undo(action, record, ctx) {
    if (action.payload.kind !== "sheet.suggest") throw new Error("A sent email can't be undone");
    const { cell, wrote } = undoShape(record);
    const { sheets } = ctx.connectors;
    const sheet = await readSignup(sheets, ctx.config.potluckSheetId, ctx.config.potluckRange);
    // The entry may be gone by now, but the cell must still hold exactly what the elf wrote.
    const [[now = ""] = []] = await sheets.read(sheet.sheetId, cell);
    if (now === "") return;
    if (now !== wrote) throw new ConflictError("Someone edited that suggestion, so the elf left it alone");
    await sheets.write(sheet.sheetId, [{ range: cell, value: "" }]);
  },
};
export default potluck;
