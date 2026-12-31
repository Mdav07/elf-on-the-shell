import { useRef } from "react";
import type { ReportedAction } from "../../shared/types";
import { Button } from "../theme";
import { Mark } from "./Art";
import { EvidenceList, ExactWords, OutsideLink } from "./Details";
import { actionRhyme, statusText, undoNote } from "./note";
import { useTask } from "./useTask";

export interface EntryProps {
  item: ReportedAction;
  onUndo: (id: string) => Promise<void>;
  announce: (text: string) => void;
}

/** One line of the letter: what happened to one thing. */
export function Entry({ item: reported, onUndo, announce }: EntryProps) {
  const { state, run } = useTask();
  const status = useRef<HTMLParagraphElement>(null);
  // Show a finished undo even if the page has not passed a newer report yet.
  const undoneHere = state.phase === "done" && reported.status === "done";
  const item: ReportedAction = undoneHere ? { ...reported, status: "undone", canUndo: false } : reported;
  const { action } = item;
  const { label, detail } = statusText(item);
  const rhyme = actionRhyme(item);
  const note = undoNote(item);
  const pending = state.phase === "pending";
  const conflict = state.phase === "conflict";

  async function undo() {
    const result = await run(() => {
      announce(`Undoing: ${action.target}`);
      return onUndo(item.id);
    });
    if (result === "ignored") return;
    if (result === "error") return announce(`I couldn't confirm the undo for ${action.target}. You can try again.`);
    announce(result === "done" ? `Undone: ${action.target}` : `Not undone: ${action.target} changed since I touched it.`);
    // The button is about to disappear, so keep keyboard users in place.
    status.current?.focus();
  }

  return (
    <li className="m-entry" data-status={item.status}>
      <Mark status={item.status} />
      <div className="m-entry__body">
        <p className="m-status" ref={status} tabIndex={-1}>{label}</p>
        {rhyme && <p className="m-rhyme">{rhyme}</p>}
        <p className="m-plain">{action.plain}</p>
        {detail && <p>{detail}</p>}
        {action.reason && <p className="m-small"><b>Why:</b> {action.reason}</p>}
        <ExactWords item={item} />
        <EvidenceList evidence={action.evidence} />
        {item.resultUrl && <p className="m-small"><OutsideLink url={item.resultUrl}>See the result</OutsideLink></p>}
        {note && <p className="m-small">{note}</p>}
        {conflict && item.status === "done" && (
          <p className="m-problem"><b>Not undone.</b> This changed after I touched it, so I left the newer version alone. You can change it yourself.</p>
        )}
        {state.phase === "error" && item.status === "done" && (
          <p className="m-problem"><b>I couldn't confirm the undo.</b> {state.message}</p>
        )}
        {item.canUndo && item.status === "done" && !conflict && (
          <Button tone="plain" className="m-undo" aria-disabled={pending} aria-label={`${state.phase === "error" ? "Try undo again" : "Undo this"}: ${action.target}`} onClick={undo}>
            {pending ? "Undoing…" : state.phase === "error" ? "Try undo again" : "Undo this"}
          </Button>
        )}
      </div>
    </li>
  );
}
