import type { NightReport, PrankId } from "../../shared/types.ts";
import type { Spot } from "./places.ts";

/** Things in the room that do something when you click them. It is all the elf's own house, so nothing real changes. */
export const POKES = {
  fridge: { name: "The fridge", says: "A pie and some cheese. No touching it, please!" },
  jar: { name: "The cookie jar", says: "Twelve cookies, all mine. Well, now there are nine." },
  giftSmall: { name: "The yellow present", says: "Boing! Out it sprang. I tied that with a bang." },
  giftBig: { name: "The green present", says: "A bear! Now he's seen. Shh, act like you've not been." },
  giftTiny: { name: "The purple present", says: "One sock. Just the one. The other's on the run." },
  tree: { name: "The Christmas tree", says: "Ooh, twinkly and bright! I ate one bulb last night." },
  lamp: { name: "The lamp", says: "Click, clack, and click! That's my favorite trick." },
  fire: { name: "The fire", says: "I blew the fire out. (With a kettle and a spout.)" },
  clock: { name: "The clock", says: "Cuckoo! Did you jump? I heard the thump." },
  stockingRed: { name: "The red stocking", says: "A cane for a snack! Now please put it back." },
  stockingGreen: { name: "The green stocking", says: "Oh look, some coal. Who's been naughty, poor soul?" },
  planner: { name: "The planner", says: "My planner! It's bare. I've no plans to share." },
  globe: { name: "The snow globe", says: "Shake, shake, it snows! Right up his nose." },
  window: { name: "The window", says: "A snowball! Duck! You're all out of luck." },
  // The Shell
  terminal: { name: "The terminal", says: "I typed a command. Now there's cookies on hand." },
  rack: { name: "The server rack", says: "I live in this Sprite. I keep it up all night." },
  redBauble: { name: "The red bauble", says: "You picked the red! It snows canes now instead." },
  greenBauble: { name: "The green bauble", says: "Whoa! Time stood still. The snow stopped at will." },
  cane: { name: "The candy cane", says: "There is no cane. It bends with my brain." },
  rabbit: { name: "The top hat", says: "Follow the bunny! His antlers look funny." },
  agent: { name: "The gingerbread agent", says: "Agent Crumb, shades on tight. Guards cookies all night." },
  // Santa's workshop
  machine: { name: "The toy machine", says: "Clunk, whir, and quack! It's a duck. Put it back." },
  train: { name: "The toy train", says: "Choo choo, off it goes! Mind your fingers and toes." },
  robot: { name: "The robot", says: "Beep boop, big hug! He runs on one mug." },
  paint: { name: "The paint pots", says: "Oops, what a splat! I was painting the cat." },
  list: { name: "The nice list", says: "You're nice, it is true. And me? Under review." },
  sack: { name: "The toy sack", says: "A ball and a bear! Put them back, if you dare." },
} as const;
export type Poke = keyof typeof POKES;

/** Poking right beside a hidden elf gets a nervous fib instead: a hint, but the elf doesn't budge. */
const NEAR: Partial<Record<Poke, Spot>> = {
  jar: "cookie-jar", giftSmall: "gift-pile", giftBig: "gift-pile", giftTiny: "gift-pile", tree: "christmas-tree",
  lamp: "lamp", fire: "fireplace", stockingRed: "stocking", globe: "bookshelf", planner: "bookshelf", window: "window",
  terminal: "terminal", rack: "server-rack", machine: "toy-machine", sack: "toy-sack",
};
const PRANKED: Partial<Record<Poke, readonly [PrankId, string]>> = {
  fridge: ["snowman-in-fridge", "He's shy, so he hides. It's cozy insides!"],
  jar: ["stolen-cookie", "Crumbs? What crumbs? I'm all mittens and thumbs."],
};

/** What last night left in the fridge: notes on the party food, or letters to guests. */
export interface FridgeNews { kind: "note" | "letter"; many: boolean }

/** Counts only what is really done: nothing undone, failed or still waiting for an answer, and nothing sensitive. */
export function fridgeNews(report: NightReport | null): FridgeNews | null {
  const done = (report?.chores ?? []).filter((c) => c.chore === "signups").flatMap((c) => c.actions)
    .filter((a) => a.status === "done" && !a.action.sensitive);
  const notes = done.filter((a) => a.action.payload.kind === "sheet.suggest").length;
  const letters = done.filter((a) => a.action.payload.kind.startsWith("message.")).length;
  if (notes) return { kind: "note", many: notes > 1 };
  return letters ? { kind: "letter", many: letters > 1 } : null;
}
/** How many plans last night really changed: invitations, events and to-dos, by the same strict count as the fridge. */
export const plansDone = (report: NightReport | null): number =>
  (report?.chores ?? []).filter((c) => ["invites", "calendar", "todos"].includes(c.chore)).flatMap((c) => c.actions)
    .filter((a) => a.status === "done" && !a.action.sensitive).length;

const NEWS_LINES: Record<FridgeNews["kind"], readonly [one: string, many: string]> = {
  note: ["One note I wrote, on the food they'll tote.", "Some notes I wrote, on the food they'll tote."],
  letter: ["One letter I sent. To a guest it went.", "Some letters I sent. To your guests they went."],
};

export function pokeLine(poke: Poke, hiding: Spot | null, prank: PrankId | null, news: FridgeNews | null = null, plans = 0): string {
  if (hiding && NEAR[poke] === hiding) return "Nobody's here! (Did you see an ear?)";
  const pranked = PRANKED[poke];
  if (pranked && pranked[0] === prank) return pranked[1];
  if (poke === "fridge" && news) return NEWS_LINES[news.kind][news.many ? 1 : 0];
  if (poke === "planner" && plans) return `${plans > 1 ? "Some plans" : "One plan"} I set straight while the night grew late.`;
  return POKES[poke].says;
}
