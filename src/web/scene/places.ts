import type { ChoreId, HidingSpot, HouseState } from "../../shared/types.ts";
import { HIDING_SPOTS } from "../../shared/types.ts";
import type { ElfPose } from "../elf/index.ts";

export const FLOOR_SPOTS = ["left", "middle", "right"] as const;
export type FloorSpot = (typeof FLOOR_SPOTS)[number];

export const ROOMS = ["home", "shell", "workshop"] as const;
export type RoomId = (typeof ROOMS)[number];
export const ROOM_NAMES: Record<RoomId, string> = { home: "The elf's living room", shell: "The Shell", workshop: "Santa's workshop" };

/** Hiding spots outside the living room. A night always ends in the living room, so the server never needs these. */
export const SIDE_SPOTS = { "server-rack": "shell", terminal: "shell", "toy-machine": "workshop", "toy-sack": "workshop" } as const;
export type Spot = HidingSpot | keyof typeof SIDE_SPOTS;
const ALL_SPOTS: readonly Spot[] = [...HIDING_SPOTS, ...(Object.keys(SIDE_SPOTS) as (keyof typeof SIDE_SPOTS)[])];

/** Which room the elf is in. */
export const roomOf = (place: Place): RoomId =>
  place.kind === "hidden" && place.spot in SIDE_SPOTS ? SIDE_SPOTS[place.spot as keyof typeof SIDE_SPOTS] : "home";

/** Where the elf is: tucked into a hiding spot, or out in the open on the floor. */
export type Place =
  | { kind: "hidden"; spot: Spot }
  | { kind: "floor"; spot: FloorSpot; pose: ElfPose };

export const SPOT_NAMES: Record<Spot, string> = {
  bookshelf: "behind the books",
  fireplace: "upside down in the chimney",
  "christmas-tree": "in the Christmas tree",
  lamp: "under the lampshade",
  stocking: "in a stocking",
  "cookie-jar": "in the cookie jar",
  window: "outside the window",
  "gift-pile": "behind the presents",
  "server-rack": "behind the server rack",
  terminal: "on top of the shell",
  "toy-machine": "in the toy machine",
  "toy-sack": "in the toy sack",
};

/** What the elf is busy with right now. Never the internal chore name. */
export const BUSY_WITH: Record<ChoreId, string> = {
  signups: "reading the party sheet",
  reminders: "checking what you might forget",
  invites: "sorting your invitations",
  todos: "tidying your to-dos",
  calendar: "running through tomorrow's calendar",
  code: "mending some code",
};

export const openQuestions = (house: HouseState): number =>
  house.report?.chores.flatMap((c) => c.actions).filter((a) => a.status === "asked").length ?? 0;

/** Changes exactly when something happened that has to put the elf somewhere new. */
export const sceneKey = (house: HouseState): string =>
  house.status === "running" ? "running" : `${house.status}:${house.report?.runId ?? "none"}`;

/** Where the elf is when the page opens, a night starts or a night ends. */
export function firstPlace(house: HouseState): Place {
  if (house.status === "running") return { kind: "floor", spot: "right", pose: "working" };
  if (house.status === "failed") return { kind: "floor", spot: "middle", pose: "sorry" };
  // Before the first night it stands in the open and whispers, so nobody has to hunt for it yet.
  if (!house.report) return { kind: "floor", spot: "middle", pose: "mischief" };
  return { kind: "hidden", spot: house.report.hidingSpot };
}

const pick = <T,>(items: readonly T[], random: () => number): T =>
  items[Math.min(items.length - 1, Math.floor(random() * items.length))]!;

/** Where the elf goes while nobody is looking. Always somewhere other than `now`. It leaves the living room only when `roaming`. */
export function nextPlace(now: Place, house: HouseState, random: () => number = Math.random, roaming = true): Place {
  const floor = FLOOR_SPOTS.filter((s) => now.kind !== "floor" || s !== now.spot);
  if (house.status === "running") return { kind: "floor", spot: pick(floor, random), pose: "working" };
  if (house.status === "failed") return { kind: "floor", spot: pick(floor, random), pose: "sorry" };

  // Now and then you come back to find it frozen in the open. Never twice in a row.
  if (now.kind === "hidden" && random() < 0.3) {
    const poses: ElfPose[] = ["caught", "mischief"];
    if (house.report) poses.push("proud");
    if (openQuestions(house) > 0) poses.push("holding-card", "holding-card");
    return { kind: "floor", spot: pick(floor, random), pose: pick(poses, random) };
  }
  return { kind: "hidden", spot: pick((roaming ? ALL_SPOTS : HIDING_SPOTS).filter((s) => now.kind !== "hidden" || s !== now.spot), random) };
}
