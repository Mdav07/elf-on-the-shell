import { HIDING_SPOTS, PRANKS, type ChoreId, type HidingSpot, type NightReport, type PrankId, type ReportedAction } from "../../shared/types.ts";

/** The elf's own lines. They are written here, not by the model, so they are always cute and never wrong. */
const GREETINGS = [
  "While you were snoring all snug in your bed, I tidied your day and ate gingerbread.",
  "The moon was up high and the cocoa was hot. I fixed a few things. Did I nap? I did not.",
  "I tiptoed, I tidied, I tumbled, I twirled. Good morning! Here's news from your own little world.",
  "Jingle, the night is all done, and look, so are chores! I may have left glitter on one of your floors.",
];
const SIGN_OFFS = ["With jingles and mischief, your elf", "Crumbs and kisses, your elf", "Warmly (I borrowed your mittens), your elf"];

const PRANK_LINES: Record<PrankId, { plain: string; rhyme: string }> = {
  "stolen-cookie": { plain: "The elf ate a cookie from its own jar.", rhyme: "One cookie is missing. I haven't a clue. (There were crumbs on my chin. There were crumbs on my shoe.)" },
  "hat-on-lamp": { plain: "The elf put a tiny hat on its own lamp.", rhyme: "The lamp looked so chilly, I gave it a hat. It's very distinguished. You're welcome for that." },
  "tangled-lights": { plain: "The elf tangled the lights in its own house.", rhyme: "I straightened the lights! Well, I gave it a go. They're now in a knot with a very nice bow." },
  "snowman-in-fridge": { plain: "The elf put a snowman in its own fridge.", rhyme: "There's somebody new in the fridge, by the cheese. He's shy and he's round and he'd like the door closed, please." },
  "upside-down-stocking": { plain: "The elf hung its own stocking upside down.", rhyme: "I hung up the stocking the wrong way around. The good news: the candy was easily found." },
};

const AREA: Record<ChoreId, { looked: string; quiet: string; busy: string; asking: string }> = {
  potluck: {
    looked: "the party sheet", quiet: "The table is balanced, from pudding to pie. I licked just one spoon and I waved it goodbye.",
    busy: "I counted the dishes by soft candlelight, and scribbled a swap so the feast comes out right.", asking: "The feast needs a word, but I thought I'd ask you.",
  },
  bouncer: {
    looked: "your invitations", quiet: "No knocks at the door and no bells in the snow. No one to let in, and no one to say no.",
    busy: "I stood by the door with my list and my light, and sorted the guests who came knocking tonight.", asking: "There's a knock at the door. Shall I open it, too?",
  },
  coroner: {
    looked: "your to-dos", quiet: "Your list looks quite lively, so I let it be. I hung one small bauble on number three.",
    busy: "Your list had some cobwebs, so I took my broom, and swept out a corner to give you some room.", asking: "Is this one all finished? I'd rather ask you.",
  },
  crash: {
    looked: "tomorrow's calendar", quiet: "I sledded your day from the start to the end. Not one single bump, not one hairpin bend!",
    busy: "I sledded your day and went bump, bonk and boing! So I moved a few things to keep everything going.", asking: "Two plans in one spot! Which is it, of the two?",
  },
  "repo-fixer": {
    looked: "your code", quiet: "I peeked at your code with my wee little light. It's cozy in there, so I left it all night.",
    busy: "A bug in your code had crawled in from the snow. I made a small fix. Take a look, then say go.", asking: "I found a small snag. Shall I show it to you?",
  },
};

const pick = <T>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))]!;
const pickOther = <T>(items: readonly T[], last: T | undefined, random: () => number): T => pick(items.filter((i) => i !== last), random);

export function decorate(previous: NightReport | null, random: () => number, elfName: string): Pick<NightReport, "hidingSpot" | "prank" | "greeting" | "signOff"> {
  const prank = pickOther(PRANKS, previous?.prank.id, random);
  return {
    hidingSpot: pickOther<HidingSpot>(HIDING_SPOTS, previous?.hidingSpot, random),
    prank: { id: prank, ...PRANK_LINES[prank] },
    greeting: pickOther(GREETINGS, previous?.greeting, random),
    signOff: `${pick(SIGN_OFFS, random)} ${elfName}`,
  };
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One plain sentence built from what really happened, plus a rhyme that fits it. */
export function summarize(chore: ChoreId, actions: ReportedAction[]): { plain: string; rhyme: string } {
  const area = AREA[chore];
  const n = (status: ReportedAction["status"]) => actions.filter((a) => a.status === status).length;
  const parts = [
    n("done") && `made ${count(n("done"), "change", "changes")}`,
    n("asked") && `have ${count(n("asked"), "question", "questions")} for you`,
    n("suggested") && `have ${count(n("suggested"), "suggestion", "suggestions")}`,
    n("failed") && `couldn't finish ${count(n("failed"), "thing", "things")}`,
  ].filter((p): p is string => Boolean(p));
  const list = parts.length < 2 ? `and ${parts[0]}` : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  const plain = parts.length === 0 ? `I checked ${area.looked} and nothing needed doing.` : `I checked ${area.looked}${parts.length < 2 ? " " : ", "}${list}.`;
  if (n("failed") || actions.some((a) => a.action.sensitive || a.decision.rule === "sensitive")) return { plain, rhyme: "" };
  return { plain, rhyme: n("done") ? area.busy : actions.length ? area.asking : area.quiet };
}

export const failedLine = (chore: ChoreId): string => `I couldn't check ${AREA[chore].looked} tonight. Nothing more was changed there.`;
