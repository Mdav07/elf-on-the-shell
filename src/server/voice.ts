import { spokenLetter } from "../shared/letter.ts";
import type { VoiceClient } from "./connectors/types.ts";
import { getLatestReport, getValue, setValue, type Db } from "./db/index.ts";
import { refreshReport } from "./gate/log.ts";

/** Only the newest reading is kept, so replays are free and the database stays small. */
const KEY = "voice.last";
interface Saved { text: string; audio: string }
const busy = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

/** The latest letter as an MP3, or null when there is nothing to read. The page never chooses the words. */
export async function readLetter(db: Db, voice: VoiceClient): Promise<Uint8Array<ArrayBuffer> | null> {
  const report = getLatestReport(db);
  const text = report && spokenLetter(refreshReport(db, report));
  if (!text) return null;
  const saved = getValue<Saved>(db, KEY);
  if (saved?.text === text) return new Uint8Array(Buffer.from(saved.audio, "base64"));
  // Two visitors pressing play together should cost one reading.
  let reading = busy.get(text);
  if (!reading) {
    reading = voice.speak(text).then((audio) => {
      setValue(db, KEY, { text, audio: Buffer.from(audio).toString("base64") } satisfies Saved);
      return new Uint8Array(audio);
    }).finally(() => busy.delete(text));
    busy.set(text, reading);
  }
  return reading;
}

/** Safari only plays sound from servers that can send part of a file. */
export function audioResponse(audio: Uint8Array<ArrayBuffer>, range: string | undefined): Response {
  const headers: Record<string, string> = { "content-type": "audio/mpeg", "accept-ranges": "bytes", "cache-control": "no-store" };
  const match = /^bytes=(\d+)-(\d*)$/.exec(range ?? "");
  if (!match) return new Response(audio, { headers });
  const start = Number(match[1]), end = Math.min(match[2] ? Number(match[2]) : Infinity, audio.length - 1);
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${audio.length}` } });
  return new Response(audio.slice(start, end + 1), { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${audio.length}` } });
}
