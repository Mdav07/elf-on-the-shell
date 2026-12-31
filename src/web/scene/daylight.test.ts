import { expect, test } from "vitest";
import { daylightAt } from "./daylight.ts";

test("the sky follows the hours of a winter day", () => {
  expect([0, 4, 5, 7, 8, 15, 16, 18, 19, 23].map(daylightAt)).toEqual(["night", "night", "dawn", "dawn", "day", "day", "sunset", "sunset", "night", "night"]);
});
