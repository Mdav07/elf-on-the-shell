import type { HidingSpot, PrankId } from "../../shared/types.ts";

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
  globe: { name: "The snow globe", says: "Shake, shake, it snows! Right up his nose." },
  window: { name: "The window", says: "A snowball! Duck! You're all out of luck." },
} as const;
export type Poke = keyof typeof POKES;

/** Poking right beside a hidden elf gets a nervous fib instead: a hint, but the elf doesn't budge. */
const NEAR: Partial<Record<Poke, HidingSpot>> = {
  jar: "cookie-jar", giftSmall: "gift-pile", giftBig: "gift-pile", giftTiny: "gift-pile", tree: "christmas-tree",
  lamp: "lamp", fire: "fireplace", stockingRed: "stocking", globe: "bookshelf", window: "window",
};
const PRANKED: Partial<Record<Poke, readonly [PrankId, string]>> = {
  fridge: ["snowman-in-fridge", "He's shy, so he hides. It's cozy insides!"],
  jar: ["stolen-cookie", "Crumbs? What crumbs? I'm all mittens and thumbs."],
};

export function pokeLine(poke: Poke, hiding: HidingSpot | null, prank: PrankId | null): string {
  if (hiding && NEAR[poke] === hiding) return "Nobody's here! (Did you see an ear?)";
  const pranked = PRANKED[poke];
  return pranked && pranked[0] === prank ? pranked[1] : POKES[poke].says;
}
