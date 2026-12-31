import { useEffect, useState } from "react";

export type Daylight = "dawn" | "day" | "sunset" | "night";

/** What it looks like outside at this hour, in winter. */
export function daylightAt(hour: number): Daylight {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 16) return "day";
  if (hour >= 16 && hour < 19) return "sunset";
  return "night";
}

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
