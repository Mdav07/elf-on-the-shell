import { expect, test } from "vitest";
import { spokenLetter } from "../shared/letter.ts";
import type { NightReport, ReportedAction } from "../shared/types.ts";
import { createVoice } from "./connectors/deepgram.ts";
import { audioResponse } from "./voice.ts";

const item = (rhyme: string, extra: object = {}, action: object = {}) =>
  ({ status: "done", decision: { verdict: "allow" }, action: { rhyme, sensitive: false, ...action }, ...extra }) as unknown as ReportedAction;
const night = (actions: ReportedAction[]) =>
  ({ greeting: "Good morning!", signOff: "Love, Bramble.", prank: { rhyme: "I hid in the tree." }, chores: [{ actions }] }) as unknown as NightReport;

test("only finished, harmless things are read aloud", () => {
  const text = spokenLetter(night([
    item("One."), item("Undone.", { status: "undone" }), item("Private.", {}, { sensitive: true }),
    item("Approved.", { decision: { verdict: "ask" } }), item("Waiting.", { status: "asked" }),
  ]));
  expect(text).toBe("Good morning!\nOne.\nI hid in the tree.\nI have one question for you.\nLove, Bramble.");
  expect(spokenLetter(night([item("Waiting.", { status: "asked" })]))).toBe("");
  const long = spokenLetter(night(Array.from({ length: 90 }, () => item("x".repeat(60)))));
  expect(long.length).toBeLessThanOrEqual(1900);
  expect(long).toMatch(/Love, Bramble\.$/);
});

test("the voice goes through the connector, and anything but audio is refused", async () => {
  const calls: [string, RequestInit][] = [];
  const reply = (body: BodyInit, type: string, status = 200) => createVoice({ baseUrl: "http://gw/deepgram/c1/", fetch: (async (url: string, init: RequestInit) => {
    calls.push([url, init]);
    return new Response(body, { status, headers: { "content-type": type } });
  }) as unknown as typeof fetch });
  expect([...await reply("abc", "audio/mpeg").speak("Hi")]).toEqual([97, 98, 99]);
  expect(calls[0]![0]).toBe("http://gw/deepgram/c1/v1/speak?model=aura-2-aries-en&encoding=mp3");
  expect(calls[0]![1].body).toBe('{"text":"Hi"}');
  expect(JSON.stringify(calls[0]![1].headers)).not.toMatch(/authorization/i);
  await expect(reply("{}", "application/json").speak("Hi")).rejects.toThrow(/no usable audio/);
  await expect(reply("no", "text/plain", 402).speak("Hi")).rejects.toThrow(/402/);
});

test("Safari can ask for part of the sound", async () => {
  const audio = new Uint8Array([1, 2, 3, 4]);
  expect(audioResponse(audio, undefined).status).toBe(200);
  const part = audioResponse(audio, "bytes=0-1");
  expect([part.status, part.headers.get("content-range")]).toEqual([206, "bytes 0-1/4"]);
  expect([...new Uint8Array(await part.arrayBuffer())]).toEqual([1, 2]);
  expect(audioResponse(audio, "bytes=9-").status).toBe(416);
});
