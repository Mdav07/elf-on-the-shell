import { useEffect, useRef, useState } from "react";
import type { ActionKind } from "../../shared/types";
import { Button, Letter } from "../theme";
import { Arrow, Mark } from "./Art";
import { LEARNED } from "./note";
import { useTask } from "./useTask";
import "./morning.css";

export interface NotebookProps {
  learned: readonly ActionKind[];
  /** Resolve once the note is gone. Reject with an Error whose message is safe to show. */
  onForget: (kind: ActionKind) => Promise<void>;
  onClose: () => void;
}

/** What the elf learned from being undone, in its planner. Every note can be crossed out. */
export function Notebook({ learned, onForget, onClose }: NotebookProps) {
  const screen = useRef<HTMLDivElement>(null);
  const [news, setNews] = useState("");
  useEffect(() => screen.current?.focus({ preventScroll: true }), []);
  return (
    <div className="m-screen" ref={screen} tabIndex={-1} role="region" aria-label="The elf's notes about you">
      <div className="m-top">
        <Button tone="plain" className="m-close" aria-label="Back to the room" onClick={onClose}><Arrow kind="close" /></Button>
      </div>
      <div className="m-page">
        <Letter className="m-letter" aria-label="The elf's notes about you">
          <h2 className="m-rhyme m-greeting">{learned.length ? "I got it wrong. I won't for long." : "All crossed out! Now I've no doubt."}</h2>
          {learned.length > 0 && <p>You undid these, so I ask first:</p>}
          <ul className="m-entries">
            {learned.map((kind) => <Note key={kind} kind={kind} onForget={async () => {
              await onForget(kind);
              setNews(`Crossed out: ${LEARNED[kind]}`);
              // The button is gone, so keep keyboard users in place.
              screen.current?.focus({ preventScroll: true });
            }} />)}
          </ul>
          <p className="m-hidden" role="status">{news}</p>
        </Letter>
      </div>
    </div>
  );
}

function Note({ kind, onForget }: { kind: ActionKind; onForget: () => Promise<void> }) {
  const { state, run } = useTask();
  const pending = state.phase === "pending";
  return (
    <li className="m-entry">
      <Mark status="asked" />
      <p className="m-line m-plain">{LEARNED[kind]}</p>
      <div className="m-tools"><Button tone="plain" className="m-forget" aria-disabled={pending} onClick={() => void run(onForget)}>Cross out<span className="m-hidden">: {LEARNED[kind]}</span></Button></div>
      {(state.phase === "error" || state.phase === "conflict") && <p className="m-problem">{state.message || "That didn't work. Please try again."}</p>}
    </li>
  );
}
