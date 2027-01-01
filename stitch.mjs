#!/usr/bin/env node
// Puts both people's lines over the demo video: faces blend into each other in the corner, and voices fade instead of cutting.
// Usage: node stitch.mjs elf-madhav.part elf-audrey.part      Makes elf-demo-final.mp4. Needs ffmpeg.
import { execFileSync, spawn, spawnSync } from "node:child_process"; import { once } from "node:events"; import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL(".", import.meta.url)), T = JSON.parse(readFileSync(join(dir, "times.json"), "utf8")), L = T.narration, HOLD = 1.5, END = T.seconds + HOLD, BLEND = 0.3;
const tmp = mkdtempSync(join(tmpdir(), "elf-")); process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));
const ff = (...args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: ["ignore", "inherit", "inherit"] });
const probe = (file) => execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", file]).toString();

const clips = process.argv.slice(2).flatMap((file) => {
  const all = readFileSync(file), n = all.readUInt32BE(0), { who, takes } = JSON.parse(all.subarray(4, 4 + n).toString()); let at = 4 + n;
  return takes.map((t) => { const path = join(tmp, `${who}-${t.i}.${t.type.endsWith("mp4") ? "mp4" : "webm"}`); writeFileSync(path, all.subarray(at, (at += t.size))); const kinds = probe(path); if (!kinds.includes("audio")) throw new Error(`${who}'s line ${t.i + 1} has no sound`); return { ...t, who, path, face: kinds.includes("video") }; });
}).sort((a, b) => a.i - b.i);
const missing = L.flatMap((l, i) => (l.who !== "Elf" && !clips.some((c) => c.i === i && c.who === l.who) ? [`${l.who} at ${l.start}s`] : []));
if (missing.length) throw new Error(`Still missing: ${missing.join(", ")}`);

// One steady volume for each person, so no line jumps out.
const gain = {};
for (const who of new Set(clips.map((c) => c.who))) {
  const own = clips.filter((c) => c.who === who);
  const log = spawnSync("ffmpeg", ["-hide_banner", ...own.flatMap((c) => ["-i", c.path]), "-filter_complex", `${own.map((_, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono[a${i}]`).join(";")};${own.map((_, i) => `[a${i}]`).join("")}concat=n=${own.length}:v=0:a=1,highpass=f=80,ebur128`, "-f", "null", "-"]).stderr.toString();
  const level = Number(/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(log)?.[1]); if (!(level > -60)) throw new Error(`${who} can't be heard`);
  gain[who] = Math.max(-20, Math.min(26, -16 - level)).toFixed(1);
}
// Small separate steps on purpose: one big command with every clip in it can freeze ffmpeg.
const { x, y, width: d } = T.freeCorner, r = d / 2, FPS = 30, FRAMES = Math.round(END * FPS), BIG = 1 << 30;
const spans = clips.map((c) => { const next = clips.find((o) => o.i === c.i + 1), from = L[c.i].start, to = L[c.i + 1]?.start ?? END; return { ...c, from, to, move: from - c.late, next }; });

// Voices: each one cut, cleaned and faded, then all laid on one track with the video's own sound (the elf reading its letter).
const wavs = spans.map((c, n) => {
  const a = Math.max(0, c.from - 0.25), b = Math.min(END, c.to + 0.45), path = join(tmp, `voice-${n}.wav`);
  ff("-i", c.path, "-vn", "-af", `aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,highpass=f=80,afftdn=nr=8:nf=-45,volume=${gain[c.who]}dB,atrim=start=${a - c.move}:end=${b - c.move},asetpts=PTS-STARTPTS,afade=t=in:d=0.2,afade=t=out:st=${b - a - 0.35}:d=0.35`, path);
  return { path, delay: Math.round(a * 1000) };
});
if (probe(join(dir, T.video)).includes("audio")) { const path = join(tmp, "own.wav"); ff("-i", join(dir, T.video), "-vn", "-af", "aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo", path); wavs.push({ path, delay: 0 }); }
const sound = join(tmp, "sound.wav");
ff(...wavs.flatMap((w) => ["-i", w.path]), "-filter_complex", `${wavs.map((w, n) => `[${n}]adelay=${w.delay}:all=1[a${n}]`).join(";")};${wavs.map((_, n) => `[a${n}]`).join("")}amix=inputs=${wavs.length}:normalize=0:duration=longest,alimiter=limit=0.84:level=0,apad[a]`, "-map", "[a]", "-t", String(END), sound);

// Faces: drawn here, one picture at a time, as a round see-through layer.
const size = d * d * 3, cover = new Float32Array(d * d), face = new Float32Array(d * d), edge = (v) => Math.max(0, Math.min(1, v));
for (let p = 0; p < d * d; p++) { const away = Math.hypot((p % d) + 0.5 - r, Math.floor(p / d) + 0.5 - r); cover[p] = edge(r - 1 - away + 0.5); face[p] = edge(r - 7 - away + 0.5); }
const cache = new Map();
function pictures(c) {
  if (!cache.has(c)) {
    cache.clear(); if (c.before) cache.set(c.before, c.before.raw);
    c.raw = execFileSync("ffmpeg", ["-loglevel", "error", "-i", c.path, "-an", "-vf", `fps=${FPS}:start_time=0,crop='min(iw,ih)':'min(iw,ih)',scale=${d}:${d}:flags=lanczos`, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], { maxBuffer: BIG, stdio: ["ignore", "pipe", "inherit"] });
    if (c.raw.length < size) throw new Error(`${c.who}'s line ${c.i + 1} has no picture`);
    cache.set(c, c.raw);
  }
  return cache.get(c);
}
const shown = spans.filter((c) => c.face); shown.forEach((c, n) => { c.before = shown[n - 1]; });
/** How solid a face is at time t. The next face fades in on top, so the corner never goes empty between two lines. */
function solid(c, t) {
  const comingIn = c.from > 0 ? edge((t - c.from + BLEND) / BLEND) : 1;
  const goingOut = c.to >= END ? 1 : c.next?.face ? (t < c.to + 0.05 ? 1 : 0) : 1 - edge((t - c.to) / BLEND);
  return Math.min(comingIn, goingOut);
}
function layer(t) {
  const out = Buffer.alloc(d * d * 4);
  for (const c of shown) {
    const strength = solid(c, t); if (strength <= 0) continue;
    const raw = pictures(c), at = Math.max(0, Math.min(raw.length / size - 1, Math.round((t - c.move) * FPS))) * size;
    for (let p = 0; p < d * d; p++) {
      const top = cover[p] * strength; if (!top) continue;
      const under = (out[p * 4 + 3] / 255) * (1 - top), all = top + under;
      for (let k = 0; k < 3; k++) { const own = raw[at + p * 3 + k] * face[p] + [74, 43, 42][k] * (1 - face[p]); out[p * 4 + k] = Math.round((own * top + out[p * 4 + k] * under) / all); }
      out[p * 4 + 3] = Math.round(all * 255);
    }
  }
  return out;
}

// Never leaves a broken file behind or replaces an earlier one.
let out = "elf-demo-final.mp4"; for (let n = 2; existsSync(out); n++) out = `elf-demo-final-${n}.mp4`;
const working = "elf-demo-joining.mp4";
try {
  const job = spawn("ffmpeg", ["-y", "-loglevel", "error", "-i", join(dir, T.video), "-f", "rawvideo", "-pix_fmt", "rgba", "-video_size", `${d}x${d}`, "-framerate", String(FPS), "-i", "pipe:0", "-i", sound,
    "-filter_complex", `[0:v]fps=${FPS},tpad=stop_mode=clone:stop_duration=${HOLD}[v];[v][1:v]overlay=${x}:${y}:eof_action=pass,format=yuv420p[o]`, "-map", "[o]", "-map", "2:a", "-t", String(END), "-c:v", "libx264", "-crf", "19", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", working], { stdio: ["pipe", "inherit", "inherit"] });
  const ended = new Promise((ok, no) => { job.on("error", no); job.on("close", (code) => (code ? no(new Error(`ffmpeg stopped with code ${code}`)) : ok())); });
  job.stdin.on("error", () => {}); // The reason arrives through "close".
  for (let n = 0; n < FRAMES && job.exitCode === null; n++) if (!job.stdin.write(layer(n / FPS))) await Promise.race([once(job.stdin, "drain"), ended]);
  job.stdin.end(); await ended;
} catch (e) { rmSync(working, { force: true }); throw e; }
renameSync(working, out);
console.log(`Made ${out}. Watch it all the way through before posting.`);
