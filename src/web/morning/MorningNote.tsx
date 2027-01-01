import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { ActionKind, NightReport } from "../../shared/types";
import { spokenLetter } from "../../shared/letter";
import { Elf } from "../elf";
import { Button, Letter } from "../theme";
import { Arrow, Mark, Postmark, Sticker } from "./Art";
import { OutsideLink } from "./Details";
import { Entry } from "./Entry";
import { MoreButton, useMore } from "./More";
import { askedActions, groupByArea, leftAlone, nightMood, readOnGitHub, signature, type LeftAlone } from "./note";
import { ReadAloud } from "./ReadAloud";
import { QuestionCards } from "./QuestionCards";
import "./morning.css";

export interface MorningNoteProps {
  /** Pass the refreshed report after each answer or undo. */
  report: NightReport;
  /** An older night shown again. */
  isReplay: boolean;
  /** What the person named their elf, for the signature. */
  elfName?: string | undefined;
  /** Kinds of change the elf now asks about first. */
  learned?: readonly ActionKind[];
  /** True when the elf can read the letter aloud. */
  voice?: boolean | undefined;
  /** Both reject with an Error whose message is safe to show. Add `status: 409` to it for a conflict. */
  onAnswer: (id: string, approve: boolean) => Promise<void>;
  onUndo: (id: string) => Promise<void>;
  onClose: () => void;
}

/** The whole morning screen. It fits the window: only the open tab's words ever scroll, never the answer buttons. */
export function MorningNote(props: MorningNoteProps) {
  // The run ID as key gives each new night a fresh letter.
  return <Morning key={props.report.runId} {...props} />;
}

const TABS = ["questions", "done"] as const;
type Tab = (typeof TABS)[number];
const KEYS: Record<string, Tab> = { ArrowLeft: "questions", Home: "questions", ArrowRight: "done", End: "done" };

function Morning({ report, isReplay, elfName, learned = [], voice = false, onAnswer, onUndo, onClose }: MorningNoteProps) {
  const waiting = askedActions(report).length;
  // Decided once, so answering the last question doesn't pull the tabs away.
  const [hasQuestions] = useState(waiting > 0);
  const [tab, setTab] = useState<Tab>(hasQuestions ? "questions" : "done");
  const screen = useRef<HTMLDivElement>(null);
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const id = useId();
  // This replaces the room, so start keyboard and screen-reader users here.
  useEffect(() => screen.current?.focus({ preventScroll: true }), []);

  function open(next: Tab) {
    setTab(next);
    buttons.current[next]?.focus();
  }
  function onKeyDown(event: KeyboardEvent) {
    const next = KEYS[event.key];
    if (!next) return;
    event.preventDefault();
    open(next);
  }
  const page = (name: Tab) => hasQuestions
    ? { role: "tabpanel", id: `${id}-${name}`, "aria-labelledby": `${id}-${name}-tab`, hidden: tab !== name }
    : {};

  return (
    <div className="m-screen" ref={screen} tabIndex={-1} role="region" aria-label="Morning letter">
      <div className="m-top">
        {hasQuestions && (
          <div className="m-tabs" role="tablist" aria-label="Morning letter" onKeyDown={onKeyDown}>
            {TABS.map((name) => (
              <button
                key={name} type="button" role="tab" id={`${id}-${name}-tab`} aria-controls={`${id}-${name}`}
                aria-selected={tab === name} tabIndex={tab === name ? 0 : -1}
                ref={(node) => { buttons.current[name] = node; }} onClick={() => setTab(name)}
              >
                {name === "done" ? "Done" : <>Questions{waiting > 0 && <> <b className="m-count">{waiting}</b></>}</>}
              </button>
            ))}
          </div>
        )}
        {isReplay && <p className="m-replay"><b>Replay</b></p>}
        <Button tone="plain" className="m-close" aria-label="Back to the room" onClick={onClose}><Arrow kind="close" /></Button>
      </div>
      {hasQuestions && (
        <div className="m-page" {...page("questions")}>
          <QuestionCards report={report} onAnswer={onAnswer} onSeeDone={() => open("done")} />
        </div>
      )}
      <div className="m-page" {...page("done")}>
        <NightLetter report={report} learned={learned} voice={voice} elfName={elfName} onUndo={onUndo} />
      </div>
    </div>
  );
}

/** A short poem: one rhyme for each thing done, with the plain fact under it. */
function NightLetter({ report, onUndo, elfName, learned, voice }: Pick<MorningNoteProps, "report" | "onUndo" | "elfName"> & { learned: readonly ActionKind[]; voice: boolean }) {
  const [news, setNews] = useState("");
  const mood = nightMood(report);
  const greeting = report.greeting.trim();
  const prankRhyme = mood === "failed" ? "" : report.prank.rhyme.trim();
  const rest = leftAlone(report);
  const issues = readOnGitHub(report);

  return (
    <Letter className="m-letter" aria-label="The elf's morning letter">
      <header className="m-head">
        <div className="m-stamp" aria-hidden="true"><Elf pose={mood === "failed" ? "sorry" : "proud"} size="100%" label="" /><Postmark /></div>
        {mood === "busy" && <><h2 className="m-hidden">Good morning!</h2>{greeting && <p className="m-rhyme m-greeting">{greeting}</p>}</>}
        {mood === "ideas" && <><h2 className="m-hidden">Good morning!</h2><p className="m-rhyme m-greeting">I peeked and I pondered. My hands never wandered.</p><p>I changed nothing.</p></>}
        {mood === "quiet" && <><h2>A quiet night</h2><p>I changed nothing.</p></>}
        {mood === "failed" && <><h2>Last night didn't work</h2><p>I'm sorry. Nothing got done.</p></>}
        {voice && spokenLetter(report) && <ReadAloud />}
      </header>
      <ul className="m-entries">
        {groupByArea(report.chores).flatMap((group) => [
          ...group.failures.map((f, i) => (
            <li key={`${group.area}-${i}`} className="m-entry" data-status="failed">
              <Mark status="failed" />
              <p className="m-line"><b className="m-status">Didn't work: </b><span className="m-plain">{f.plain}</span>{f.error && ` ${f.error}`}</p>
            </li>
          )),
          // Open questions have their own tab.
          ...group.items.filter((a) => a.status !== "asked").map((a) => <Entry key={a.id} area={group.area} item={a} noted={learned.includes(a.action.payload.kind)} onUndo={onUndo} announce={setNews} />),
        ])}
        {issues.length > 0 && <GitHubIssues items={issues} />}
        <li className="m-entry" data-status="prank">
          <Sticker kind="prank" />
          <p className="m-line">{prankRhyme && <span className="m-rhyme">{prankRhyme} </span>}<span className="m-plain">{report.prank.plain}</span></p>
        </li>
        {rest.length > 0 && <Rest items={rest} />}
      </ul>
      <p className="m-sign">{signature(mood === "failed" ? "Sorry again, your elf" : report.signOff, elfName)}</p>
      <p className="m-hidden" role="status">{news}</p>
    </Letter>
  );
}

/** Proof the elf really read the repo: every issue links to GitHub, in plain sight. */
function GitHubIssues({ items }: { items: LeftAlone[] }) {
  const reasons = [...new Set(items.map((s) => s.reason))];
  return (
    <li className="m-entry" data-status="skipped">
      <Sticker kind="code" />
      <p className="m-line m-plain">Read {items.length === 1 ? "1 issue" : `${items.length} issues`} on GitHub.{reasons.length === 1 && ` ${reasons[0]}`}</p>
      <ul className="m-links">{items.map((s, i) => <li key={i}><OutsideLink url={s.url}>{s.target}</OutsideLink>{reasons.length > 1 && ` ${s.reason}`}</li>)}</ul>
    </li>
  );
}

function Rest({ items }: { items: LeftAlone[] }) {
  const more = useMore();
  return (
    <li className="m-entry m-rest" data-status="skipped">
      <Mark status="skipped" />
      <p className="m-line m-status">{items.length === 1 ? "1 thing" : `${items.length} things`} left alone</p>
      <div className="m-tools"><MoreButton {...more.button} about="what I left alone" /></div>
      <ul className="m-panel" {...more.panel}>{items.map((s, i) => <li key={i}><b>{s.target}:</b> {s.reason}</li>)}</ul>
    </li>
  );
}
