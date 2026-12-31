import { useRef, useState } from "react";
import { errorMessage, isConflict } from "./note";

export interface TaskState { phase: "idle" | "pending" | "done" | "error" | "conflict"; message: string }

/** Runs one async callback at a time. The ref blocks a double click before React re-renders. */
export function useTask() {
  const busy = useRef(false);
  const [state, setState] = useState<TaskState>({ phase: "idle", message: "" });

  async function run(work: () => Promise<unknown>): Promise<TaskState["phase"] | "ignored"> {
    if (busy.current) return "ignored";
    busy.current = true;
    setState({ phase: "pending", message: "" });
    try {
      await work();
      setState({ phase: "done", message: "" });
      return "done";
    } catch (error) {
      const phase = isConflict(error) ? "conflict" : "error";
      setState({ phase, message: errorMessage(error) });
      return phase;
    } finally {
      busy.current = false;
    }
  }

  return { state, run };
}
