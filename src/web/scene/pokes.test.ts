import { expect, test } from "vitest";
import { nightReport } from "../../../fixtures/night-report.ts";
import type { ActionPayload, ActionStatus, NightReport } from "../../shared/types.ts";
import { fridgeNews, plansDone, POKES, pokeLine, type Poke } from "./pokes.ts";

test("every poke answers in one short line", () => {
  for (const poke of Object.keys(POKES) as Poke[]) expect(pokeLine(poke, null, null).length).toBeLessThanOrEqual(56);
});
test("poking the elf's own hiding spot gets a fib that doesn't name it", () => {
  expect(pokeLine("tree", "christmas-tree", null)).toContain("Nobody's here");
  expect(pokeLine("tree", "lamp", null)).toBe(POKES.tree.says);
  expect(pokeLine("jar", null, "stolen-cookie")).toContain("What crumbs");
});

const night = (...items: [ActionPayload["kind"], ActionStatus, sensitive?: boolean][]): NightReport => {
  const real = nightReport.chores.flatMap((c) => c.actions)[0]!;
  const actions = items.map(([kind, status, sensitive = false]) => ({ ...real, status, action: { ...real.action, sensitive, payload: { kind } as ActionPayload } }));
  return { ...nightReport, chores: [{ chore: "signups", status: "ok", plain: "", rhyme: "", actions, skipped: [] }] };
};
test("the fridge only tells of party-food work that is really done", () => {
  expect(fridgeNews(null)).toBeNull();
  expect(fridgeNews(night(["sheet.suggest", "undone"], ["sheet.suggest", "failed"], ["message.template", "asked"], ["sheet.suggest", "suggested"], ["sheet.suggest", "denied"]))).toBeNull();
  expect(fridgeNews(night(["sheet.suggest", "done", true]))).toBeNull();
  expect(fridgeNews(night(["sheet.suggest", "done"], ["sheet.suggest", "undone"]))).toEqual({ kind: "note", many: false });
  expect(fridgeNews(night(["message.template", "done"], ["message.template", "done"]))).toEqual({ kind: "letter", many: true });
});
test("the fridge's news is short, and a prank or a hidden elf comes first", () => {
  for (const kind of ["note", "letter"] as const) for (const many of [true, false]) {
    const said = pokeLine("fridge", null, null, { kind, many });
    expect(said).not.toBe(POKES.fridge.says);
    expect(said.length).toBeLessThanOrEqual(56);
  }
  expect(pokeLine("fridge", null, "snowman-in-fridge", { kind: "note", many: true })).toContain("shy");
});
test("the planner counts only plans that really changed", () => {
  const plans = (...items: Parameters<typeof night>) => { const r = night(...items); return { ...r, chores: r.chores.map((c) => ({ ...c, chore: "calendar" as const })) }; };
  expect(plansDone(null)).toBe(0);
  expect(plansDone(night(["sheet.suggest", "done"]))).toBe(0);
  expect(plansDone(plans(["calendar.move", "undone"], ["calendar.move", "asked"], ["calendar.move", "done", true]))).toBe(0);
  expect(plansDone(plans(["calendar.move", "done"], ["calendar.move", "done"]))).toBe(2);
  for (const n of [1, 2]) expect(pokeLine("planner", null, null, null, n).length).toBeLessThanOrEqual(56);
});
