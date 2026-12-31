import { expect, test } from "vitest";
import type { ProposedAction, ReportedAction } from "../../shared/types.ts";
import { createFakes } from "../connectors/fakes.ts";
import { openDb } from "../db/index.ts";
import { formatPing, pingUrgent } from "./index.ts";

const houseUrl = "https://elf.example.com";
function question(action: Partial<ProposedAction> = {}, status: ReportedAction["status"] = "asked"): ReportedAction {
  return {
    id: action.idempotencyKey ?? "a1", status, canUndo: false,
    decision: { verdict: "ask", rule: "others-involved", explanation: "Two other people are invited." },
    action: {
      idempotencyKey: "a1", chore: "calendar", payload: { kind: "calendar.move", eventId: "e1", etag: "1", start: "", end: "" },
      target: "Standup", plain: "Move Standup to 9 AM.", rhyme: "", reason: "", evidence: [], confidence: 0.9,
      reversible: true, contactsPeople: true, sensitive: false, urgent: true, ...action,
    },
  };
}

test("pings only urgent questions that are still waiting", async () => {
  const { connectors, world } = createFakes();
  const items = [
    question(), question({ idempotencyKey: "calm", urgent: false }),
    question({ idempotencyKey: "done" }, "done"), question({ idempotencyKey: "denied" }, "denied"),
  ];
  const result = await pingUrgent(items, { db: openDb(), discord: connectors.discord, houseUrl });
  expect(result).toEqual({ sent: ["a1"], failed: [] });
  expect(world.discord).toHaveLength(1);
  expect(world.discord[0]).toContain("Move Standup to 9 AM.");
  expect(world.discord[0]).toContain(houseUrl);
});

test("a rerun does not repeat a ping", async () => {
  const { connectors, world } = createFakes();
  const deps = { db: openDb(), discord: connectors.discord, houseUrl };
  await pingUrgent([question()], deps);
  expect(await pingUrgent([question()], deps)).toEqual({ sent: [], failed: [] });
  expect(world.discord).toHaveLength(1);
});

test("a failed ping is reported, does not stop the others, and is retried", async () => {
  const db = openDb();
  const posts: string[] = [];
  let calls = 0;
  const discord = { async post(text: string) { if (++calls === 1) throw new Error("Discord is down"); posts.push(text); } };
  const items = [question(), question({ idempotencyKey: "a2" })];
  expect(await pingUrgent(items, { db, discord, houseUrl })).toEqual({ sent: ["a2"], failed: [{ id: "a1", error: "Discord is down" }] });
  expect((await pingUrgent(items, { db, discord, houseUrl })).sent).toEqual(["a1"]);
  expect(posts).toHaveLength(2);
});

test("sensitive details are left out", () => {
  const text = formatPing(question({ sensitive: true, plain: "Move the oncology visit." }), houseUrl);
  expect(text).not.toContain("oncology");
  expect(text).not.toContain("Two other people");
});

test("outside text cannot ping people, add links or overflow the message", () => {
  const text = formatPing(question({ plain: `@everyone <@123> [free](https://evil.example) ${"*".repeat(5000)}` }), houseUrl);
  expect(text).not.toContain("@everyone");
  expect(text).not.toContain("<@123>");
  expect(text).not.toContain("https://evil.example");
  expect(text.length).toBeLessThan(2000);
});
