import { useCallback, useEffect, useRef, useState } from "react";
import type { HouseState } from "../../shared/types.ts";
import { api } from "./api.ts";

const NIGHT_POLL_MS = 1500;
const DAY_POLL_MS = 8000;

/** Keeps the page in step with the shared house, which other visitors can change too. */
export function useHouse() {
  const [house, setHouse] = useState<HouseState | null>(null);
  const [offline, setOffline] = useState<string | null>(null);
  /** Goes up with every change made here, so an older poll can't overwrite a newer answer. */
  const version = useRef(0);

  const refresh = useCallback(async () => {
    const asked = version.current;
    try {
      const fresh = await api.house();
      if (asked === version.current) setHouse(fresh);
      setOffline(null);
    } catch (error) {
      setOffline((error as Error).message);
    }
  }, []);

  /** Runs a change and shows the state it returns. Errors go to the caller. */
  const change = useCallback(async (action: Promise<HouseState>) => {
    version.current++;
    try {
      const fresh = await action;
      version.current++;
      setHouse(fresh);
      setOffline(null);
    } catch (error) {
      // The usual reason is that someone else got there first, so catch up.
      void refresh();
      throw error;
    }
  }, [refresh]);

  const running = house?.status === "running";
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const loop = async () => {
      await refresh();
      if (!stopped) timer = setTimeout(loop, running ? NIGHT_POLL_MS : DAY_POLL_MS);
    };
    void loop();
    const onShow = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [refresh, running]);

  return { house, offline, refresh, change };
}
