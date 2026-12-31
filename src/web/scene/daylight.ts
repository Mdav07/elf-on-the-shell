import { useEffect, useState } from "react";
import { palette as c } from "../theme/index.ts";

export type Daylight = "dawn" | "day" | "sunset" | "night";

/** What it looks like outside at this hour, in winter. */
export function daylightAt(hour: number): Daylight {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 16) return "day";
  if (hour >= 16 && hour < 19) return "sunset";
  return "night";
}

/** Sky, sun and snow through every window in the house. */
export const OUTSIDE: Record<Daylight, { sky: string; sun: { y: number; r: number; fill: string } | null; snow: string }> = {
  dawn: { sky: "#f9c9b4", sun: { y: 206, r: 26, fill: "#ffd978" }, snow: "#fff3ea" },
  day: { sky: "#bfe3e6", sun: { y: 138, r: 22, fill: c.mustard }, snow: c.white },
  sunset: { sky: "#ee9a78", sun: { y: 210, r: 28, fill: "#f7c04f" }, snow: "#fbe0d8" },
  night: { sky: "#3d4a78", sun: null, snow: c.white },
};

/** Minutes since midnight on the visitor's own clock, also while the page stays open. */
export function useMinutes(): number {
  const now = () => new Date().getHours() * 60 + new Date().getMinutes();
  const [minutes, setMinutes] = useState(now);
  useEffect(() => {
    const look = () => setMinutes(now());
    const timer = setInterval(look, 10_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, []);
  return minutes;
}
