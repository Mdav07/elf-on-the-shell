import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { HouseState } from "../../shared/types.ts";
import { Bubble, palette as c, Tag } from "../theme/index.ts";
import { BUSY_WITH, openQuestions, SPOT_NAMES, type Place } from "./places.ts";
import { FLOOR_X, FloorElf, NightShade, Room, ROOM } from "./Room.tsx";
import { Thought } from "./Thought.tsx";
import { useElfPlace } from "./useElfPlace.ts";
import "./scene.css";

export interface LivingRoomProps {
  house: HouseState;
  onMakeNight: () => void;
  onOpenNote: () => void;
  /** True when this visitor pressed the button for the night that is running. */
  startedHere?: boolean;
  /** Plain message from a failed request, such as the demo limit. */
  error?: string | null;
}

export function LivingRoom({ house, onMakeNight, onOpenNote, startedHere = false, error }: LivingRoomProps) {
  const { place, shown, lightsOut } = useElfPlace(house);
  const [found, setFound] = useState(false);
  const spotKey = `${place.kind}:${place.spot}`;
  useEffect(() => setFound(false), [spotKey]);

  // On a phone only part of the room fits. When the elf stands in the open, pan to it. When it hides, stay put and let them hunt.
  const pan = useRef<HTMLDivElement>(null);
  const elfX = place.kind === "floor" ? FLOOR_X[place.spot] : null;
  const lookAt = useRef(elfX);
  const aim = () => {
    const el = pan.current;
    if (!el) return;
    el.scrollLeft = lookAt.current === null
      ? (el.scrollWidth - el.clientWidth) / 2
      : (lookAt.current / ROOM.width) * el.scrollWidth - el.clientWidth * 0.4;
  };
  useLayoutEffect(() => {
    lookAt.current = elfX;
    if (elfX !== null) aim();
  }, [spotKey]);
  // Watching the size covers a page that is still being laid out, a resized window and a turned phone.
  useLayoutEffect(() => {
    if (!pan.current) return;
    aim();
    const observer = new ResizeObserver(aim);
    observer.observe(pan.current);
    return () => observer.disconnect();
  }, []);

  const night = shown.status === "running";
  const wrapElf = (elf: ReactNode) => <ElfButton place={place} onFind={() => setFound(true)}>{elf}</ElfButton>;

  return (
    <section className="room" aria-label="The elf's living room">
      <div className="room__pan" ref={pan}>
        <svg className="room__art" viewBox={`0 0 ${ROOM.width} ${ROOM.height}`} preserveAspectRatio="xMidYMax slice" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <Room night={night} prank={night ? null : (shown.report?.prank.id ?? null)} hiding={place.kind === "hidden" ? place.spot : null} wrapElf={wrapElf} />
          {night && <NightShade />}
          {place.kind === "floor" && <g className="room__floor">
            {wrapElf(<FloorElf spot={place.spot} pose={place.pose} />)}
            {night && <Thought x={FLOOR_X[place.spot] + 78} y={408} busyWith={shown.currentChore} />}
          </g>}
        </svg>
      </div>
      {lightsOut && <div className="room__dark" />}
      <Things house={shown} pending={house.status === "running" && !night} place={place} found={found} startedHere={startedHere} error={error} onMakeNight={onMakeNight} onOpenNote={onOpenNote} />
    </section>
  );
}

function ElfButton({ place, onFind, children }: { place: Place; onFind: () => void; children: ReactNode }) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onFind();
  };
  const where = place.kind === "hidden" ? SPOT_NAMES[place.spot] : "out in the open, frozen";
  return (
    <g className="room__elf" role="button" tabIndex={0} aria-label={`The elf, ${where}`} onClick={onFind} onKeyDown={onKeyDown}>
      {children}
    </g>
  );
}

/** The only words in the room: one short line, and only when there is something to say. */
function speech(house: HouseState, place: Place, found: boolean): string | null {
  if (house.status === "running") return null;
  if (found) return place.kind === "hidden" ? "You found me! Now blink, and I'm gone in a wink." : "I'm only a statue. Look away, I dare you!";
  if (house.status === "failed") return "Oh, crumbs. I got stuck.";
  if (!house.report) return "Psst! Turn out the light. I work best at night.";
  return null;
}

/** The full story, for screen readers. */
function status(house: HouseState, found: boolean, place: Place, startedHere: boolean): string {
  if (house.status === "running") {
    const busy = house.currentChore ? `The elf is ${BUSY_WITH[house.currentChore]}.` : "The elf is getting started.";
    return startedHere ? busy : `${busy} Another visitor started this night, and you can watch.`;
  }
  if (house.status === "failed") return `Last night didn't finish.${house.report ? " The note is from the last night that did." : ""}`;
  if (found) return place.kind === "hidden" ? `Found: the elf is ${SPOT_NAMES[place.spot]}.` : "Found: the elf is standing right there.";
  if (!house.report) return "Nothing has been done yet. Start a night and the elf gets to work.";
  if (house.isReplay) return "This is a replay of an earlier night. Today's live nights are used up.";
  return "The elf is hiding somewhere in this room. It moves when you switch to another tab.";
}

interface ThingsProps extends Omit<LivingRoomProps, "startedHere"> {
  pending: boolean;
  place: Place;
  found: boolean;
  startedHere: boolean;
}

/** Things you can pick up in the room. Each has a full name for screen readers and as few printed words as possible. */
function Things({ house, pending, place, found, startedHere, error, onMakeNight, onOpenNote }: ThingsProps) {
  const running = house.status === "running" || pending;
  const wait = useSecondsUntil(house.demo.nextRunAt);
  const questions = openQuestions(house);
  const spent = house.demo.runsLeftToday <= 0;
  const line = error ?? (pending ? null : speech(house, place, found));
  const resting = spent ? "Tomorrow" : wait > 0 ? formatWait(wait) : null;
  const moonName = running ? "It's night" : spent ? "No more live nights today" : wait > 0 ? `Make it night. Ready again in ${formatWait(wait)}` : "Make it night";
  return (
    <>
      <p className="sr-only" role="status">{status(house, found, place, startedHere)}</p>
      {line && <Bubble className="room__says" tail="right" role={error ? "alert" : undefined}>{line}</Bubble>}
      {house.report && !running && (
        <button type="button" className="room__thing room__letter" onClick={onOpenNote}
          aria-label={`Read the elf's letter${questions > 0 ? `, ${questions} ${questions === 1 ? "question" : "questions"} for you` : ""}`}>
          <LetterArt />
          {questions > 0 && <span className="room__badge" aria-hidden="true">{questions}</span>}
          {house.isReplay && <span className="room__caption"><Tag color="mustard">Replay</Tag></span>}
        </button>
      )}
      {!running && (
        <button type="button" className="room__thing room__moon" onClick={onMakeNight} disabled={resting !== null} aria-label={moonName}>
          <MoonArt />
          <span className="room__caption" aria-hidden="true">{resting ?? "Make it night"}</span>
        </button>
      )}
    </>
  );
}

function MoonArt() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" stroke={c.ink} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
      <circle cx={50} cy={50} r={45} fill={c.plum} />
      <path d="M62 20 A32 32 0 1 0 80 62 A26 26 0 0 1 62 20Z" fill={c.mustard} />
      <path d="M36 52 q4 4 8 0" fill="none" strokeWidth={4} />
      <path d="M46 65 q6 3 10 -2" fill="none" strokeWidth={4} />
      <path d="M74 28 l3 6 6 3 -6 3 -3 6 -3 -6 -6 -3 6 -3Z" fill={c.white} strokeWidth={3} />
    </svg>
  );
}

function LetterArt() {
  return (
    <svg viewBox="0 0 120 100" aria-hidden="true" stroke={c.ink} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
      <rect x={6} y={14} width={108} height={76} rx={9} fill={c.white} />
      <path d="M9 84 L46 52 M111 84 L74 52" fill="none" strokeWidth={4} />
      <path d="M9 19 L60 60 L111 19" fill={c.paperDeep} />
      <circle cx={60} cy={56} r={14} fill={c.berry} />
      <path d="M53 59 q1 -10 8 -11 q6 1 7 8 M52 60 h16" fill="none" stroke={c.white} strokeWidth={4} />
    </svg>
  );
}

const formatWait = (s: number) => (s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`);

function useSecondsUntil(iso: string | null): number {
  const left = () => (iso ? Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 1000)) : 0);
  const [, tick] = useState(0);
  const seconds = left();
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => tick((n) => n + 1), 1000);
    return () => clearTimeout(timer);
  });
  return seconds;
}
