import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { HouseState } from "../../shared/types.ts";
import { Bubble, Button, Tag } from "../theme/index.ts";
import { BUSY_WITH, openQuestions, SPOT_NAMES, type Place } from "./places.ts";
import { FLOOR_X, FloorElf, NightShade, Room, ROOM } from "./Room.tsx";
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
  const { place, shown, lightsOut, moves } = useElfPlace(house);
  const [found, setFound] = useState(false);
  const spotKey = `${place.kind}:${place.spot}`;
  useEffect(() => setFound(false), [spotKey]);

  // On a phone only part of the room fits. When the elf stands in the open, pan to it; when it hides, let them hunt.
  const pan = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = pan.current;
    if (el && place.kind === "floor") el.scrollLeft = (FLOOR_X[place.spot] / ROOM.width) * el.scrollWidth - el.clientWidth / 2;
  }, [spotKey]);

  const night = shown.status === "running";
  const wrapElf = (elf: ReactNode) => <ElfButton place={place} onFind={() => setFound(true)}>{elf}</ElfButton>;

  return (
    <section className="room" aria-label="The elf's living room">
      <div className="room__frame">
        <div className="room__pan" ref={pan}>
          <svg className="room__art" viewBox={`0 0 ${ROOM.width} ${ROOM.height}`} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <Room night={night} prank={night ? null : (shown.report?.prank.id ?? null)} hiding={place.kind === "hidden" ? place.spot : null} wrapElf={wrapElf} />
            {night && <NightShade />}
            {place.kind === "floor" && wrapElf(<FloorElf spot={place.spot} pose={place.pose} />)}
          </svg>
        </div>
        {lightsOut && <div className="room__dark" />}
      </div>
      <Shelf house={shown} pending={house.status === "running" && !night} place={place} found={found} moves={moves} startedHere={startedHere} error={error} onMakeNight={onMakeNight} onOpenNote={onOpenNote} />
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

const FOUND_LINES: Record<Place["kind"], string> = {
  hidden: "You found me! Well spotted, you've sharp little eyes. Now look away quickly, I'll plan a surprise.",
  floor: "I wasn't moving. I'm part of the floor. You didn't see tiptoes. Look somewhere else more!",
};

function speech(house: HouseState, place: Place, found: boolean, moves: number): string {
  if (house.status === "running") return "Hush now, the house is all snuggled and deep. I'm doing your chores while you're meant to be asleep.";
  if (house.status === "failed") return "I'm sorry. The night stopped before I was done.";
  if (found) return FOUND_LINES[place.kind];
  if (moves > 0) return "Did something just scurry? It couldn't be me. I've been here all day, quite as still as a tree.";
  if (!house.report) return "Your chores look so lonely, your lists look so long. Go make it night-time and I'll hum them a song.";
  return "I only move when nobody's peeking. Try switching tabs, then come back and go seeking.";
}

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

interface ShelfProps extends Omit<LivingRoomProps, "startedHere"> {
  pending: boolean;
  place: Place;
  found: boolean;
  moves: number;
  startedHere: boolean;
}

function Shelf({ house, pending, place, found, moves, startedHere, error, onMakeNight, onOpenNote }: ShelfProps) {
  const running = house.status === "running" || pending;
  const wait = useSecondsUntil(house.demo.nextRunAt);
  const questions = openQuestions(house);
  const spent = house.demo.runsLeftToday <= 0;
  return (
    <div className="room__shelf">
      <div className="room__words">
        <Bubble tail="right">{speech(house, place, found, moves)}</Bubble>
        <p className="room__status" role="status">
          {house.isReplay && <Tag color="mustard">Replay</Tag>} {status(house, found, place, startedHere)}
        </p>
        {error && <p className="room__error" role="alert">{error}</p>}
      </div>
      <div className="room__actions">
        {house.report && !running && (
          <Button tone={questions > 0 ? "main" : "plain"} onClick={onOpenNote}>
            Read the note{questions > 0 && ` (${questions} ${questions === 1 ? "question" : "questions"})`}
          </Button>
        )}
        <Button tone="yes" onClick={onMakeNight} disabled={running || spent || wait > 0}>
          {running ? "It's night" : "Make it night"}
        </Button>
        {!running && spent && <p className="room__hint">No more live nights today.</p>}
        {!running && !spent && wait > 0 && <p className="room__hint">Ready again in {formatWait(wait)}</p>}
      </div>
    </div>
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
