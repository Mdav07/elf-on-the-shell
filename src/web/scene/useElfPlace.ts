import { useEffect, useRef, useState } from "react";
import type { HouseState } from "../../shared/types.ts";
import { firstPlace, nextPlace, sceneKey, type Place } from "./places.ts";

/** Keep in step with the lights-out animation in scene.css. */
const LIGHTS_OUT_MS = 1100;

export interface Sighting {
  place: Place;
  /** The scene the place belongs to. Lags behind `house` until the lights are out. */
  shown: HouseState;
  lightsOut: boolean;
  /** How many times the elf has moved behind the viewer's back since this scene began. */
  moves: number;
}

/** Where the elf was last seen, so that reading the letter doesn't move it. */
let lastSeen: { place: Place; shown: HouseState; moves: number } | null = null;

/**
 * The elf moves only when it can't be seen: while the tab is hidden, or, when a night starts or
 * ends in front of the viewer, in the dark while the lights blink out.
 */
export function useElfPlace(house: HouseState): Sighting {
  const latest = useRef(house);
  latest.current = house;
  const [state, setState] = useState(() =>
    lastSeen && sceneKey(lastSeen.shown) === sceneKey(house) ? { ...lastSeen, shown: house } : { place: firstPlace(house), shown: house, moves: 0 });
  useEffect(() => { lastSeen = state; }, [state]);
  const [lightsOut, setLightsOut] = useState(false);

  useEffect(() => {
    const move = () => {
      if (!document.hidden) return;
      setState((s) => ({
        // The first move after a night stays in the living room, where the viewer is looking.
        place: nextPlace(s.place, latest.current, Math.random, s.moves > 0), shown: latest.current,
        moves: sceneKey(s.shown) === sceneKey(latest.current) ? s.moves + 1 : 0,
      }));
    };
    document.addEventListener("visibilitychange", move);
    return () => document.removeEventListener("visibilitychange", move);
  }, []);

  const key = sceneKey(house);
  const shownKey = sceneKey(state.shown);
  useEffect(() => {
    if (key === shownKey) return;
    const arrive = () => setState({ place: firstPlace(latest.current), shown: latest.current, moves: 0 });
    if (document.hidden) return arrive();
    setLightsOut(true);
    const swap = setTimeout(arrive, LIGHTS_OUT_MS / 2);
    return () => clearTimeout(swap);
  }, [key, shownKey]);

  useEffect(() => {
    if (!lightsOut) return;
    const done = setTimeout(() => setLightsOut(false), LIGHTS_OUT_MS);
    return () => clearTimeout(done);
  }, [lightsOut]);

  // Progress inside the same scene can show right away: it doesn't move the elf.
  return { ...state, shown: key === shownKey ? house : state.shown, lightsOut };
}
