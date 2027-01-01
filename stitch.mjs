#!/usr/bin/env node
// Puts both people's parts over the demo video. Each voice and face is used only during that person's lines.
// Usage: node stitch.mjs elf-madhav-12ms.mp4 elf-audrey-30ms.mp4      Makes elf-demo-final.mp4. Needs ffmpeg.
import { execFileSync as x } from "node:child_process"; import { existsSync, readFileSync, renameSync, rmSync } from "node:fs"; import { basename } from "node:path"; import { fileURLToPath } from "node:url";
const T = JSON.parse(readFileSync(new URL("times.json", import.meta.url), "utf8")), END = T.seconds + 1.5, dir = fileURLToPath(new URL(".", import.meta.url));
const parts = process.argv.slice(2).map((file) => {
  const [, name, ms] = /^elf-([a-z]+)-(\d+)ms.*\.(?:mp4|webm)$/.exec(basename(file)) ?? [];
  const spans = T.narration.map((l, i) => [l.who.toLowerCase(), l.start, T.narration[i + 1]?.start ?? END]).filter(([w]) => w === name);
  if (!spans.length) throw new Error(`I can't tell whose part ${basename(file)} is. Keep the name the recorder gave it.`);
  const kinds = x("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", file]).toString(), face = kinds.includes("video");
  if (!kinds.includes("audio")) throw new Error(`${basename(file)} has no sound. Check the microphone and record it again.`);
  return { file, name, late: Number(ms) / 1000, face, on: spans.map(([, a, b]) => `between(t,${a},${b - 0.001})`).join("+") };
});
if (new Set(parts.map((p) => p.name)).size !== new Set(T.narration.map((l) => l.who)).size) throw new Error("I need one part from each person.");
const { x: cx, y: cy, width: d } = T.freeCorner, r = d / 2;
const f = [`[0]fps=30,tpad=stop_mode=clone:stop_duration=1.5[v0]`]; let v = "v0";
parts.forEach((p, i) => {
  const n = i + 1;
  if (p.face) {
    f.push(`[${n}:v]fps=30,setpts=PTS-STARTPTS+${p.late}/TB,scale=${d}:${d},format=yuva444p,geq=lum='if(gt(hypot(X-${r},Y-${r}),${r - 6}),55,lum(X,Y))':cb='if(gt(hypot(X-${r},Y-${r}),${r - 6}),122,cb(X,Y))':cr='if(gt(hypot(X-${r},Y-${r}),${r - 6}),140,cr(X,Y))':a='if(lte(hypot(X-${r},Y-${r}),${r - 1}),255,0)'[f${n}]`);
    f.push(`[${v}][f${n}]overlay=${cx}:${cy}:eof_action=pass:enable='${p.on}'[v${n}]`); v = `v${n}`;
  }
  f.push(`[${n}:a]aresample=48000,asetpts=PTS-STARTPTS,adelay=${Math.round(p.late * 1000)}:all=1,loudnorm=I=-16:TP=-2,aresample=48000,volume='if(gt(${p.on},0),1,0)':eval=frame[a${n}]`);
});
f.push(`${parts.map((_, i) => `[a${i + 1}]`).join("")}amix=inputs=${parts.length}:normalize=0:duration=longest,apad[a]`, `[${v}]format=yuv420p[v]`);
// Never leaves a broken file behind or replaces an earlier one.
let out = "elf-demo-final.mp4"; for (let n = 2; existsSync(out); n++) out = `elf-demo-final-${n}.mp4`;
const working = "elf-demo-joining.mp4";
try { x("ffmpeg", ["-y", "-loglevel", "error", "-i", dir + T.video, ...parts.flatMap((p) => ["-i", p.file]), "-filter_complex", f.join(";"), "-map", "[v]", "-map", "[a]", "-t", String(END), "-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", working], { stdio: "inherit" }); } catch (e) { rmSync(working, { force: true }); throw e; }
renameSync(working, out);
console.log(`Made ${out}. Watch it all the way through before posting.`);
