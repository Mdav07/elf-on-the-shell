import { useRef } from "react";
import type { ReportedAction } from "../../shared/types";
import { Button } from "../theme";
import { Arrow, Mark, Sticker } from "./Art";
import { EvidenceList, ExactWords, OutsideLink } from "./Details";
import { MoreButton, useMore } from "./More";
import { doneRhyme, isGitHub, pastLine, plainLine, safeLink, statusText, undoNote, type Area } from "./note";
import { useTask } from "./useTask";

export interface EntryProps {
  area: Area;
  item: ReportedAction;
  /** The elf wrote this kind of change down, to ask first next time. */
  noted: boolean;
  onUndo: (id: string) => Promise<void>;
  announce: (text: string) => void;
}

/** One line of the letter: what happened to one thing. The rest waits behind "More". */
export function Entry({ area, item: reported, noted, onUndo, announce }: EntryProps) {
  const { state, run } = useTask();
  const more = useMore();
  const line = useRef<HTMLParagraphElement>(null);
  // Show a finished undo even if the page has not passed a newer report yet.
  const undoneHere = state.phase === "done" && reported.status === "done";
  const item: ReportedAction = undoneHere ? { ...reported, status: "undone", canUndo: false } : reported;
  const { action } = item;
  const { label, detail } = statusText(item);
  const note = undoNote(item);
  const done = item.status === "done";
  const rhyme = doneRhyme(item);
  const failed = item.status === "failed";
  const onGitHub = isGitHub(item.resultUrl);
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
    line.current?.focus();
  }

  return (
    <li className="m-entry" data-status={item.status} data-open={more.open}>
      {done ? <Sticker kind={area} /> : <Mark status={item.status} />}
      <p className="m-line" ref={line} tabIndex={-1}>
        <b className={done ? "m-hidden" : "m-status"}>{label}: </b>{rhyme && <span className="m-rhyme">{rhyme} </span>}<span className="m-plain">{done ? pastLine(action) : plainLine(action)}</span>
        {failed && detail && <> {detail}</>}
      </p>
      <div className="m-tools">
        <MoreButton {...more.button} about={action.target} />
        {done && !item.canUndo && <span className="m-final">Can't undo</span>}
        {done && item.canUndo && !conflict && (
          <Button tone="plain" className="m-undo" aria-disabled={pending} onClick={undo}>
            <Arrow kind="back" /><span className="m-undo__word">{pending ? "Undoing…" : state.phase === "error" ? "Try again" : "Undo"}</span><span className="m-hidden"> {action.target}</span>
          </Button>
        )}
      </div>
      {item.status === "undone" && noted && <p className="m-noted m-rhyme">Noted! Next time I'll ask you first.</p>}
      {done && conflict && <p className="m-problem"><b>Not undone.</b> This changed after I touched it, so I left it alone.</p>}
      {done && state.phase === "error" && <p className="m-problem"><b>I couldn't confirm the undo.</b> {state.message}</p>}
      {onGitHub && <p className="m-links"><OutsideLink url={item.resultUrl}>See it on GitHub</OutsideLink></p>}
      <div className="m-panel" {...more.panel}>
        {!failed && detail && <p>{detail}</p>}
        {action.reason && <p><b>Why:</b> {action.reason}</p>}
        <ExactWords payload={action.payload} />
        <EvidenceList action={action} />
        {safeLink(item.resultUrl) && !onGitHub && <p><OutsideLink url={item.resultUrl}>See the result</OutsideLink></p>}
        {note && <p>{note}</p>}
      </div>
    </li>
  );
}
