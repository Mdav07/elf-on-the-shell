import { expect, test } from "vitest";
import { demoWorld } from "../../../fixtures/world.ts";
import { createFakes } from "./fakes.ts";
import { ConflictError } from "./types.ts";

test("sheets read ranges and write single cells", async () => {
  const { connectors } = createFakes({ sheets: { s: { A1: "Name", B1: "Dish", A2: "Noel" } } });
  await connectors.sheets.write("s", [{ range: "Signup!C2", value: "Try a main" }]);
  expect(await connectors.sheets.read("s", "Signup!A1:C2")).toEqual([["Name", "Dish", ""], ["Noel", "", "Try a main"]]);
});

test("moving an event with an old etag is refused", async () => {
  const { connectors } = createFakes(demoWorld());
  const event = await connectors.calendar.get("study");
  const to = { start: "2027-01-01T20:00:00Z", end: "2027-01-01T21:00:00Z" };
  await connectors.calendar.move("study", to, event.etag);
  await expect(connectors.calendar.move("study", to, event.etag)).rejects.toThrow(ConflictError);
});

test("reset restores the starting state", async () => {
  const { connectors, world, reset } = createFakes(demoWorld());
  await connectors.tasks.complete("form");
  await connectors.github.createBranch("demo/repo", "elf/1");
  await connectors.github.openPr("demo/repo", { branch: "elf/1", title: "Fix", body: "" });
  reset();
  expect((await connectors.tasks.get("form")).status).toBe("open");
  expect(world.prs).toEqual([]);
});
