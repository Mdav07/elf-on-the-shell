import { useEffect, useRef, useState } from "react";
import { Button } from "../theme";
import { Arrow } from "./Art";

/** A little faster and higher, so it sounds like someone who fits on a shelf. */
const ELF_PITCH = 1.18;

/** Plays the letter in the elf's voice. Show it only when a voice is connected. */
export function ReadAloud() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [phase, setPhase] = useState<"still" | "loading" | "playing" | "failed">("still");
  const stop = () => {
    const sound = audio.current;
    audio.current = null;
    if (sound) { sound.onended = sound.onerror = sound.onplaying = null; sound.pause(); sound.removeAttribute("src"); sound.load(); }
  };
  useEffect(() => stop, []);

  function toggle() {
    if (audio.current) { stop(); setPhase("still"); return; }
    const sound = new Audio("/api/letter/voice");
    audio.current = sound;
    sound.preservesPitch = false;
    sound.defaultPlaybackRate = sound.playbackRate = ELF_PITCH;
    const end = (next: "still" | "failed") => { if (audio.current === sound) { stop(); setPhase(next); } };
    sound.onplaying = () => setPhase("playing");
    sound.onended = () => end("still");
    sound.onerror = () => end("failed");
    setPhase("loading");
    sound.play().catch(() => end("failed"));
  }
  const on = phase === "loading" || phase === "playing";
  return (
    <div className="m-aloud">
      <Button tone="plain" onClick={toggle}><Arrow kind={on ? "stop" : "play"} />{on ? "Stop" : "Read it to me"}</Button>
      <span role="status">{phase === "failed" && "I lost my voice. Please try again."}</span>
    </div>
  );
}
