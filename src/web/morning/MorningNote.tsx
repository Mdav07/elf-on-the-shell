import { useEffect, useRef, useState } from "react";
import type { ChoreReport, NightReport } from "../../shared/types";
import { Elf } from "../elf";
import { Button, Letter, WaxSeal } from "../theme";
import { Mark, Postmark, Sticker } from "./Art";
import { Entry, type EntryProps } from "./Entry";
import { askedActions, groupByArea, nightDate, nightMood, partRhyme, signature, tallyLine } from "./note";
import { QuestionCards, QUESTIONS_ID } from "./QuestionCards";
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

/** The whole morning screen: the letter, then the question cards. */
export function MorningNote({ report, isReplay, elfName, onAnswer, onUndo, onClose }: MorningNoteProps) {
  // The run ID as key gives each new night fresh undo and answer messages.
  return (
    <main className="m-screen">
      <nav className="m-close"><Button tone="plain" onClick={onClose}>Back to the room</Button></nav>
      <NightLetter key={report.runId} report={report} isReplay={isReplay} elfName={elfName} onUndo={onUndo} />
      <QuestionCards report={report} isReplay={isReplay} onAnswer={onAnswer} />
    </main>
  );
}

function NightLetter({ report, onUndo, isReplay, elfName }: Omit<MorningNoteProps, "onAnswer" | "onClose">) {
  const title = useRef<HTMLHeadingElement>(null);
  // This replaces the whole screen, so start keyboard and screen-reader users at the top of it.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const [news, setNews] = useState("");
  const mood = nightMood(report);
  const date = nightDate(report.finishedAt);
  const greeting = report.greeting.trim();
  const questions = askedActions(report).length;
  const prankRhyme = mood === "failed" ? "" : report.prank.rhyme.trim();

  return (
    <Letter className="m-letter" aria-label="The elf's morning letter">
      <header className="m-head">
        <div className="m-stamp" aria-hidden="true"><Elf pose={mood === "failed" ? "sorry" : "proud"} size={104} label="" /><Postmark /></div>
        {isReplay && <p className="m-replay"><b>Replay.</b> This letter is from an earlier night{date && `, ${date}`}. It isn't new.</p>}
        {!isReplay && date && <p className="m-date">{date}</p>}
        {mood === "busy" && <><h1 ref={title} tabIndex={-1}>Good morning!</h1>{greeting && <p className="m-rhyme m-greeting">{greeting}</p>}</>}
        {mood === "quiet" && <><h1 ref={title} tabIndex={-1}>A quiet night</h1><p className="m-greeting">I looked around and found nothing to do. Everything is how you left it.</p></>}
        {mood === "failed" && <><h1 ref={title} tabIndex={-1}>Last night didn't work</h1><p className="m-greeting">I'm sorry. I didn't get anything done. Here is what went wrong.</p></>}
        {mood !== "quiet" && <p className="m-tally">{tallyLine(report)}</p>}
        {questions > 0 && <p><a href={`#${QUESTIONS_ID}`}>{questions === 1 ? "Go to my question" : `Go to my ${questions} questions`}</a></p>}
      </header>

      {groupByArea(report.chores).map((group) => (
        <section key={group.area} className="m-area" aria-labelledby={`m-${group.area}`}>
          <h2 id={`m-${group.area}`}><Sticker kind={group.area} />{group.title}</h2>
          {group.parts.map((part) => <Part key={part.chore} part={part} onUndo={onUndo} announce={setNews} />)}
        </section>
      ))}

      <section className="m-prank" aria-labelledby="m-prank">
        <h2 id="m-prank">One tiny prank, in my house only</h2>
        {prankRhyme && <p className="m-rhyme">{prankRhyme}</p>}
        <p className="m-plain">{report.prank.plain}</p>
        <p className="m-small">This happened in the elf's cartoon house. Nothing of yours was touched.</p>
      </section>

      <footer className="m-foot">
        <p className="m-sign">{signature(mood === "failed" ? "Sorry again, your elf" : report.signOff, elfName)}</p>
        <WaxSeal size={92} />
      </footer>
      <p className="m-hidden" role="status">{news}</p>
    </Letter>
  );
}

function Part({ part, onUndo, announce }: { part: ChoreReport } & Omit<EntryProps, "item">) {
  const rhyme = partRhyme(part);
  const changedSince = part.actions.some((a) => a.status === "undone");
  return (
    <div className="m-part">
      {part.status === "failed" ? (
        <div className="m-entry" data-status="failed">
          <Mark status="failed" />
          <div className="m-entry__body">
            <p className="m-status">Didn't work</p>
            <p className="m-plain">{part.plain}</p>
            {part.error && <p className="m-small"><b>What went wrong:</b> {part.error}</p>}
          </div>
        </div>
      ) : (
        <>
          {rhyme && <p className="m-rhyme">{rhyme}</p>}
          {part.plain && <p className="m-plain">{part.plain}</p>}
          {changedSince && <p className="m-small">Some of this has been undone since. Each item below says how it stands now.</p>}
        </>
      )}
      {part.actions.length > 0 && (
        <ul className="m-entries">{part.actions.map((a) => <Entry key={a.id} item={a} onUndo={onUndo} announce={announce} />)}</ul>
      )}
      {part.skipped.length > 0 && (
        <div className="m-entry" data-status="skipped">
          <Mark status="skipped" />
          <div className="m-entry__body">
            <p className="m-status">Left alone</p>
            <ul className="m-skipped">{part.skipped.map((s, i) => <li key={i}><b>{s.target}.</b> {s.reason}</li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}
