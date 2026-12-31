import { expect, test } from "vitest";
import { houseStates } from "../../../fixtures/night-report.ts";
import type { HouseState } from "../../shared/types.ts";
import { CHORE_IDS, HIDING_SPOTS } from "../../shared/types.ts";
import { BUSY_WITH, firstPlace, nextPlace, openQuestions, sceneKey, type Place, roomOf, SIDE_SPOTS } from "./places.ts";

const { empty, morning, running } = houseStates;
const failed: HouseState = { ...morning, status: "failed" };

/** Repeatable random numbers. */
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("the elf starts the morning in the spot the night run chose", () => {
  expect(firstPlace(morning)).toEqual({ kind: "hidden", spot: "cookie-jar" });
  expect(firstPlace(empty)).toMatchObject({ kind: "floor", pose: "mischief" });
});

test("looking away always moves the elf", () => {
  for (const house of [empty, morning, running, failed]) {
    const random = seeded(7);
    let place = firstPlace(house);
    for (let i = 0; i < 300; i++) {
      const next = nextPlace(place, house, random);
      expect([next.kind, next.spot]).not.toEqual([place.kind, place.spot]);
      place = next;
    }
  }
});

test("it uses every hiding spot, and only holds up a card when there is a question", () => {
  const visit = (house: HouseState) => {
    const random = seeded(42);
    const seen: Place[] = [firstPlace(house)];
    for (let i = 0; i < 400; i++) seen.push(nextPlace(seen.at(-1)!, house, random));
    return seen;
  };
  const poses = (places: Place[]) => new Set(places.flatMap((p) => (p.kind === "floor" ? [p.pose] : [])));
  expect(new Set(visit(morning).flatMap((p) => (p.kind === "hidden" ? [p.spot] : []))).size).toBe(HIDING_SPOTS.length + Object.keys(SIDE_SPOTS).length);
  expect(openQuestions(morning)).toBe(1);
  expect(poses(visit(morning))).toContain("holding-card");
  expect(poses(visit(empty))).not.toContain("holding-card");
});

test("it works through the night and looks sorry after a failed one", () => {
  expect(nextPlace(firstPlace(running), running)).toMatchObject({ kind: "floor", pose: "working" });
  expect(nextPlace(firstPlace(failed), failed)).toMatchObject({ kind: "floor", pose: "sorry" });
});

test("the scene resets for a new night, not for progress within one", () => {
  expect(sceneKey({ ...running, currentChore: "calendar" })).toBe(sceneKey(running));
  expect(sceneKey(morning)).not.toBe(sceneKey(running));
});

test("internal chore names never show", () => {
  for (const id of CHORE_IDS) expect(BUSY_WITH[id]).not.toMatch(/\b(invites|todos|signups)\b/i);
});

test("only the side spots are outside the living room", () => {
  expect(roomOf({ kind: "hidden", spot: "lamp" })).toBe("home");
  expect(roomOf({ kind: "floor", spot: "left", pose: "caught" })).toBe("home");
  expect(roomOf({ kind: "hidden", spot: "terminal" })).toBe("shell");
  expect(roomOf({ kind: "hidden", spot: "toy-sack" })).toBe("workshop");
});

test("the elf stays in the living room until it is roaming", () => {
  const random = seeded(7);
  let place = firstPlace(morning);
  for (let i = 0; i < 300; i++) {
    place = nextPlace(place, morning, random, false);
    expect(roomOf(place)).toBe("home");
  }
});
