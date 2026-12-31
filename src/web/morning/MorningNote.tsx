import { useState } from "react";
import type { NightReport } from "../../shared/types";
import { Elf } from "../elf";
import { Button, Letter, WaxSeal } from "../theme";
import { Mark, Postmark, Sticker } from "./Art";
import { Entry } from "./Entry";
import { MoreButton, useMore } from "./More";
import { groupByArea, leftAlone, nightDate, nightMood, signature, type LeftAlone } from "./note";
import { QuestionCards } from "./QuestionCards";
import "./morning.css";

export interface MorningNoteProps {
  /** Pass the refreshed report after each answer or undo. */
  report: NightReport;
  /** An older night shown again. */
  isReplay: boolean;
  /** What the person named their elf, for the signature. */
  elfName?: string | undefined;
  /** Both reject with an Error whose message is safe to show. Add `status: 409` to it for a conflict. */
  onAnswer: (id: string, approve: boolean) => Promise<void>;
  onUndo: (id: string) => Promise<void>;
  onClose: () => void;
}

/** The whole morning screen: the question cards, then the letter. */
export function MorningNote({ report, isReplay, elfName, onAnswer, onUndo, onClose }: MorningNoteProps) {
  // The run ID as key gives each new night fresh undo and answer messages.
  return (
    <div className="m-screen">
      <div className="m-top">
        <Button tone="plain" onClick={onClose}>Back to the room</Button>
        {isReplay && <p className="m-replay"><b>Replay</b> of an earlier night</p>}
      </div>
      <QuestionCards report={report} onAnswer={onAnswer} />
      <NightLetter key={report.runId} report={report} elfName={elfName} onUndo={onUndo} />
    </div>
  );
}

function NightLetter({ report, onUndo, elfName }: Pick<MorningNoteProps, "report" | "onUndo" | "elfName">) {
  const [news, setNews] = useState("");
  const mood = nightMood(report);
  const date = nightDate(report.finishedAt);
  const greeting = report.greeting.trim();
  const prankRhyme = mood === "failed" ? "" : report.prank.rhyme.trim();
  const rest = leftAlone(report);

  return (
    <Letter className="m-letter" aria-label="The elf's morning letter">
      <header className="m-head">
        <div className="m-stamp" aria-hidden="true"><Elf pose={mood === "failed" ? "sorry" : "proud"} size="100%" label="" /><Postmark /></div>
        {date && <p className="m-date">{date}</p>}
        {mood === "busy" && <><h2>Good morning!</h2>{greeting && <p className="m-rhyme">{greeting}</p>}</>}
        {mood === "quiet" && <><h2>A quiet night</h2><p>I changed nothing.</p></>}
        {mood === "failed" && <><h2>Last night didn't work</h2><p>I'm sorry. I didn't get anything done.</p></>}
      </header>

      {groupByArea(report.chores).map((group) => (
        <section key={group.area} className="m-area" aria-labelledby={`m-${group.area}`}>
          <h3 id={`m-${group.area}`}><Sticker kind={group.area} />{group.title}</h3>
          <ul className="m-entries">
            {group.failures.map((f, i) => (
              <li key={`failure-${i}`} className="m-entry" data-status="failed">
                <Mark status="failed" />
                <p className="m-line"><b className="m-status">Didn't work: </b><span className="m-plain">{f.plain}</span>{f.error && ` ${f.error}`}</p>
              </li>
            ))}
            {group.items.map((a) => <Entry key={a.id} item={a} onUndo={onUndo} announce={setNews} />)}
          </ul>
        </section>
      ))}
      {rest.length > 0 && <Rest items={rest} />}

      <footer className="m-foot">
        <section className="m-prank" aria-labelledby="m-prank">
          <h3 id="m-prank">A tiny prank, in my house only</h3>
          {prankRhyme && <p className="m-rhyme">{prankRhyme}</p>}
          <p>{report.prank.plain}</p>
        </section>
        <div className="m-signed">
          <p className="m-sign">{signature(mood === "failed" ? "Sorry again, your elf" : report.signOff, elfName)}</p>
          <WaxSeal size={64} />
        </div>
      </footer>
      <p className="m-hidden" role="status">{news}</p>
    </Letter>
  );
}

function Rest({ items }: { items: LeftAlone[] }) {
  const more = useMore();
  return (
    <div className="m-entry m-rest" data-status="skipped">
      <Mark status="skipped" />
      <p className="m-line m-status">{items.length === 1 ? "1 thing" : `${items.length} things`} left alone</p>
      <div className="m-tools"><MoreButton {...more.button} about="what I left alone" /></div>
      <ul className="m-panel" {...more.panel}>{items.map((s, i) => <li key={i}><b>{s.target}:</b> {s.reason}</li>)}</ul>
    </div>
  );
}
