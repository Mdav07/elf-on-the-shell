#!/usr/bin/env node
// Puts both people's lines over the demo video: faces blend into each other in the corner, and voices fade instead of cutting.
// Usage: node stitch.mjs elf-madhav.part elf-audrey.part      Makes elf-demo-final.mp4. Needs ffmpeg.
import { execFileSync, spawnSync } from "node:child_process"; import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { fileURLToPath } from "node:url";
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
const { x, y, width: d } = T.freeCorner, r = d / 2;
// Drawn large and shrunk, for a smooth edge.
ff("-f", "lavfi", "-i", `color=black:s=${d * 4}x${d * 4},format=gray,geq=lum='if(lte(hypot(X-${r * 4},Y-${r * 4}),${r * 4 - 4}),255,0)',scale=${d}:${d}:flags=area`, "-frames:v", "1", join(tmp, "mask.png"));
ff("-f", "lavfi", "-i", `color=0x4a2b2a:s=${d * 4}x${d * 4},format=rgba,geq=r='74':g='43':b='42':a='if(between(hypot(X-${r * 4},Y-${r * 4}),${r * 4 - 28},${r * 4 - 4}),255,0)',scale=${d}:${d}:flags=area`, "-frames:v", "1", join(tmp, "ring.png"));

const f = [`[0:v]fps=30,tpad=stop_mode=clone:stop_duration=${HOLD}[v0]`], voices = []; let v = "v0", faces = clips.filter((c) => c.face);
if (faces.length) f.push(`[1:v]format=gray,split=${faces.length}${faces.map((_, n) => `[m${n}]`).join("")}`, `[2:v]format=rgba,split=${faces.length}${faces.map((_, n) => `[r${n}]`).join("")}`);
clips.forEach((c, n) => {
  const from = L[c.i].start, to = L[c.i + 1]?.start ?? END, move = from - c.late, next = clips.find((o) => o.i === c.i + 1);
  const k = faces.indexOf(c);
  if (c.face) {
    // The next face fades in on top of this one, so the corner never goes empty between two lines.
    const out = next?.face ? to + 0.05 : Math.min(to, END) + BLEND;
    f.push(`[${n + 3}:v]fps=30,crop='min(iw,ih)':'min(iw,ih)',scale=${d}:${d}:flags=lanczos,format=rgba[c${n}]`, `[c${n}][m${k}]alphamerge=shortest=1[k${n}]`, `[k${n}][r${k}]overlay=shortest=1:format=auto,format=yuva444p,setpts=PTS+(${move})/TB,trim=start=${Math.max(0, from - BLEND)}:end=${out}${from > 0 ? `,fade=t=in:st=${from - BLEND}:d=${BLEND}:alpha=1` : ""}${next?.face || to >= END ? "" : `,fade=t=out:st=${to}:d=${BLEND}:alpha=1`}[f${n}]`);
    f.push(`[${v}][f${n}]overlay=${x}:${y}:eof_action=pass[v${n + 1}]`); v = `v${n + 1}`;
  }
  const a = Math.max(0, from - 0.25), b = Math.min(END, to + 0.45);
  f.push(`[${n + 3}:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,afftdn=nr=8:nf=-45,volume=${gain[c.who]}dB,asetpts=PTS+(${move})/TB,atrim=start=${a}:end=${b},afade=t=in:st=${a}:d=0.2,afade=t=out:st=${b - 0.35}:d=0.35,aresample=async=1:first_pts=0[a${n}]`);
  voices.push(`[a${n}]`);
});
// The video's own sound is the elf reading its letter.
const own = probe(join(dir, T.video)).includes("audio"); if (own) { f.push("[0:a]aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo[own]"); voices.push("[own]"); }
f.push(`${voices.join("")}amix=inputs=${voices.length}:normalize=0:duration=longest,alimiter=limit=0.84:level=0,apad[a]`, `[${v}]format=yuv420p[v]`);

// Never leaves a broken file behind or replaces an earlier one.
let out = "elf-demo-final.mp4"; for (let n = 2; existsSync(out); n++) out = `elf-demo-final-${n}.mp4`;
const working = "elf-demo-joining.mp4";
try { ff("-i", join(dir, T.video), "-loop", "1", "-framerate", "30", "-i", join(tmp, "mask.png"), "-loop", "1", "-framerate", "30", "-i", join(tmp, "ring.png"), ...clips.flatMap((c) => ["-i", c.path]), "-filter_complex", f.join(";"), "-map", "[v]", "-map", "[a]", "-t", String(END), "-c:v", "libx264", "-crf", "19", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", working); } catch (e) { rmSync(working, { force: true }); throw e; }
renameSync(working, out);
console.log(`Made ${out}. Watch it all the way through before posting.`);
