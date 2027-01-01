import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { HouseState } from "../../shared/types.ts";
import { Elf } from "../elf/index.ts";
import { Bubble, palette as c, Tag } from "../theme/index.ts";
import { daylightAt, useMinutes } from "./daylight.ts";
import { BUSY_WITH, openQuestions, ROOM_NAMES, roomOf, sceneKey, SPOT_NAMES, type Place, type RoomId } from "./places.ts";
import { fridgeNews, plansDone, pokeLine, type Poke } from "./pokes.ts";
import { FLOOR_X, FloorElf, NightShade, PokesContext, Room, ROOM, RoomShade } from "./Room.tsx";
import { RoomSwitch } from "./rooms/RoomSwitch.tsx";
import { ShellRoom } from "./rooms/ShellRoom.tsx";
import { Workshop } from "./rooms/Workshop.tsx";
import { Thought } from "./Thought.tsx";
import { useElfPlace } from "./useElfPlace.ts";
import "./scene.css";

const WELCOME: Record<RoomId, string | null> = {
  home: null,
  shell: "Welcome inside! In the code, I can hide.",
  workshop: "Santa's own shop! The toys never stop.",
};

export interface LivingRoomProps {
  house: HouseState;
  onMakeNight: () => void;
  onOpenNote: () => void;
  /** Set once the elf has learned something. The planner then opens its notes. */
  onOpenNotebook?: (() => void) | undefined;
  /** True when this visitor pressed the button for the night that is running. */
  startedHere?: boolean;
  /** True until the visitor opens the latest letter. It then takes the middle of the rug. */
  unread?: boolean;
  /** This visitor just made it night, so they wake to a new morning, whatever their clock says. */
  wokeUp?: boolean;
  /** Plain message from a failed request, such as the demo limit. */
  error?: string | null;
}

export function LivingRoom({ house, onMakeNight, onOpenNote, onOpenNotebook, startedHere = false, unread = false, wokeUp = false, error }: LivingRoomProps) {
  const { place, shown, lightsOut, moves } = useElfPlace(house);
  const [found, setFound] = useState(false);
  const spotKey = `${place.kind}:${place.spot}`;
  useEffect(() => setFound(false), [spotKey]);

  // On a phone only part of the room fits. Show the elf when the page opens, after each night and whenever it stands
  // in the open. Once it has hidden behind the viewer's back, stay put and let them hunt.
  const pan = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const aim = () => {
    const el = pan.current;
    const elf = el?.querySelector(".room__elf")?.getBoundingClientRect();
    if (!el || !elf || !follow.current) return;
    const view = el.getBoundingClientRect();
    // A little left of the middle, because the moon hangs on the right.
    el.scrollLeft += elf.left + elf.width / 2 - (view.left + view.width * 0.43);
  };
  useLayoutEffect(() => {
    follow.current = place.kind === "floor" || moves === 0;
    aim();
  }, [spotKey, moves, sceneKey(shown)]);
  // Watching the size covers a page that is still being laid out, a resized window and a turned phone.
  useLayoutEffect(() => {
    if (!pan.current) return;
    const observer = new ResizeObserver(aim);
    observer.observe(pan.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => (pan.current ? nudge(pan.current) : undefined), []);

  const night = shown.status === "running";
  // The room keeps the visitor's own time, except during a night they can watch (3:00) and the morning after it (7:00).
  const now = useMinutes();
  const minutes = night ? 3 * 60 : wokeUp ? 7 * 60 : now;
  const light = daylightAt(Math.floor(minutes / 60));
  const hiding = place.kind === "hidden" ? place.spot : null;
  const prank = night ? null : (shown.report?.prank.id ?? null);

  const news = night ? null : fridgeNews(shown.report);
  const plans = night ? 0 : plansDone(shown.report);

  // What the visitor has opened or switched on. A new night puts everything back.
  const [open, setOpen] = useState<ReadonlySet<Poke>>(new Set());
  const [quip, setQuip] = useState<string | null>(null);
  const scene = sceneKey(shown);
  // Nights start and end in the living room.
  const [room, setRoom] = useState<RoomId>("home");
  useEffect(() => { setOpen(new Set()); setQuip(null); setRoom("home"); }, [scene]);
  const elfRoom = roomOf(place);
  const go = (to: RoomId) => {
    if (to === room) return;
    setRoom(to);
    setFound(false);
    // The welcome would cover an elf on top of the terminal.
    setQuip(to === elfRoom && place.spot === "terminal" ? null : WELCOME[to]);
  };
  // The other rooms open on the elf, if it is there, or on their middle. Coming home shows the elf again, unless it is hiding.
  useLayoutEffect(() => {
    const el = pan.current;
    if (!el) return;
    if (room === "home") aim();
    else {
      const elf = el.querySelector(".room__elf")?.getBoundingClientRect();
      const middle = (el.scrollWidth - el.clientWidth) / 2;
      el.scrollLeft = elf ? el.scrollLeft + elf.left + elf.width / 2 - el.getBoundingClientRect().left - el.clientWidth / 2 : middle;
    }
  }, [room]);
  useEffect(() => {
    if (!quip) return;
    const hush = setTimeout(() => setQuip(null), 5000);
    return () => clearTimeout(hush);
  }, [quip, open]);
  const poke = (it: Poke) => {
    if (it === "planner" && onOpenNotebook && !night) return onOpenNotebook();
    const next = new Set(open);
    if (next.delete(it)) setQuip(null);
    else {
      next.add(it);
      setQuip(pokeLine(it, hiding, prank, news, plans));
    }
    setOpen(next);
  };

  const wrapElf = (elf: ReactNode) => <ElfButton place={place} onFind={() => { setFound(true); setQuip(null); }}>{elf}</ElfButton>;

  return (
    <section className="room" aria-label={ROOM_NAMES[room]}>
      <div className="room__pan" ref={pan}>
        <svg className="room__art" viewBox={`0 0 ${ROOM.width} ${ROOM.height}`} preserveAspectRatio="xMidYMax slice" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <PokesContext.Provider value={{ open, poke }}>
            {room === "home" && <Room noted={onOpenNotebook !== undefined && !night} light={light} minutes={minutes} prank={prank} news={news} plans={plans} hiding={hiding} sheepish={found} wrapElf={wrapElf} />}
            {room === "shell" && <ShellRoom hiding={hiding} sheepish={found} wrapElf={wrapElf} />}
            {room === "workshop" && <Workshop hiding={hiding} sheepish={found} wrapElf={wrapElf} />}
          </PokesContext.Provider>
          {room === "home" && (night ? <NightShade /> : <RoomShade light={light} lamp={open.has("lamp")} tree={open.has("tree")} fire={hiding !== "fireplace" && !open.has("fire")} />)}
          {room === "home" && place.kind === "floor" && <g className="room__floor">
            {wrapElf(<FloorElf spot={place.spot} pose={place.pose} sheepish={found} />)}
            {night && <Thought x={FLOOR_X[place.spot] + 78} y={408} busyWith={shown.currentChore} sampleData={house.demo.sampleData} />}
          </g>}
        </svg>
      </div>
      {lightsOut && <div className="room__dark" />}
      {!night && !lightsOut && <RoomSwitch room={room} elfIn={elfRoom} onGo={go} />}
      <Things here={elfRoom === room} house={shown} pending={house.status === "running" && !night} place={place} found={found} startedHere={startedHere} unread={unread} quip={quip} error={error} onMakeNight={onMakeNight} onOpenNote={onOpenNote} />
    </section>
  );
}

let nudged = false;

/** Once per visit, sway a room that is wider than the screen, to show that it can be dragged. Any touch stops it. */
function nudge(el: HTMLElement): (() => void) | undefined {
  if (nudged || el.scrollWidth <= el.clientWidth || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const by = (left: number) => el.scrollBy({ left, behavior: "smooth" });
  const step = el.scrollLeft > (el.scrollWidth - el.clientWidth) / 2 ? -44 : 44;
  const timers = [setTimeout(() => { nudged = true; by(step); }, 900), setTimeout(() => by(-step), 1400)];
  const stop = () => { timers.forEach(clearTimeout); removeEventListener("pointerdown", stop); };
  addEventListener("pointerdown", stop);
  return stop;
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
function speech(house: HouseState, place: Place, found: boolean, unread: boolean): string | null {
  if (house.status === "running") return null;
  if (found) return place.kind === "hidden" ? "Oh! Um. Hello. I was just... on the go?" : "Who, me? Um. I'm just... a tree?";
  if (house.status === "failed") return "Oh, crumbs and muck! Your elf got stuck.";
  if (!house.report) return "Psst! Dim the light. I work at night.";
  if (unread) return "The night is through. A note for you!";
  return null;
}

/** The full story, for screen readers. */
function status(house: HouseState, found: boolean, place: Place, startedHere: boolean, unread: boolean): string {
  if (house.status === "running") {
    const busy = house.currentChore ? `The elf is ${BUSY_WITH[house.currentChore]}.` : "The elf is getting started.";
    return startedHere ? busy : `${busy} You can watch.`;
  }
  if (house.status === "failed") return `Last night didn't finish.${house.report ? " The note is from the last night that did." : ""}`;
  if (found) return place.kind === "hidden" ? `Found: the elf is ${SPOT_NAMES[place.spot]}.` : "Found: the elf is standing right there.";
  if (!house.report) return "Nothing has been done yet. Start a night and the elf gets to work.";
  if (house.isReplay) return "This is a replay of an earlier night. Today's live nights are used up.";
  if (unread) return "The night is over. The elf's letter is ready to read.";
  return "The elf is hiding in one of the rooms. It moves when you switch to another tab.";
}

interface ThingsProps extends Omit<LivingRoomProps, "startedHere" | "unread" | "wokeUp" | "onOpenNotebook"> {
  pending: boolean;
  /** The elf is in the room on screen. */
  here: boolean;
  place: Place;
  found: boolean;
  startedHere: boolean;
  unread: boolean;
  /** What the elf says about the thing just poked. */
  quip: string | null;
}

/** Things you can pick up in the room. Each has a full name for screen readers and as few printed words as possible. */
function Things({ house, here, pending, place, found, startedHere, unread, quip, error, onMakeNight, onOpenNote }: ThingsProps) {
  const running = house.status === "running" || pending;
  const wait = useSecondsUntil(house.demo.nextRunAt);
  const questions = openQuestions(house);
  const spent = house.demo.runsLeftToday <= 0;
  const line = error ?? quip ?? (pending || !here ? null : speech(house, place, found, unread));
  const resting = spent ? "Tomorrow" : wait > 0 ? formatWait(wait) : null;
  const moonName = running ? "It's night" : spent ? "No more live nights today" : wait > 0 ? `Make it night. Ready again in ${formatWait(wait)}` : "Make it night";
  return (
    <>
      <p className="sr-only" role="status">{quip ?? status(house, found, place, startedHere, unread)}</p>
      {line && <Bubble className={found && place.spot === "terminal" ? "room__says room__says--low" : "room__says"} tail="right" role={error ? "alert" : undefined}>
          {/* Tucked away, its face is tiny, so show the guilt up close. */}
          {found && place.kind === "hidden" && !quip && !error && !running && <span className="room__face"><Elf pose="sorry" sheepish label="" size={150} /></span>}
          {line}
        </Bubble>}
      {house.report && !running && (
        <button type="button" className="room__thing room__letter" data-unread={unread || undefined} onClick={onOpenNote}
          aria-label={`Read the elf's letter${questions > 0 ? `, ${questions} ${questions === 1 ? "question" : "questions"} for you` : ""}`}>
          <LetterArt />
          {questions > 0 && <span className="room__badge" aria-hidden="true">{questions}</span>}
          {house.isReplay && <span className="room__caption"><Tag color="mustard">Replay</Tag></span>}
        </button>
      )}
      {!running && (
        <button type="button" className="room__thing room__moon" data-small={(unread && house.report !== null) || undefined} onClick={onMakeNight} disabled={resting !== null} aria-label={moonName}>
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
