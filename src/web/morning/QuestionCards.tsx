import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { NightReport, ReportedAction } from "../../shared/types";
import { Elf } from "../elf";
import { Button, Card, palette } from "../theme";
import { EvidenceList, ExactWords } from "./Details";
import { MoreButton, useMore } from "./More";
import { answerOutcome, approvalNote, askedActions, findAction, plainLine, questionRhyme, whyAsking } from "./note";
import { useTask } from "./useTask";
import "./morning.css";

export interface QuestionCardsProps {
  report: NightReport;
  /** Resolve once the answer is saved. Reject with `status: 409` if the item changed or was already answered. */
  onAnswer: (id: string, approve: boolean) => Promise<void>;
  /** Offered after the last answer. */
  onSeeDone?: () => void;
}

/** Renders nothing when there is nothing to ask. Keep it mounted so it can say what the last answer did. */
export function QuestionCards(props: QuestionCardsProps) {
  return <CardStack key={props.report.runId} {...props} />;
}

interface Answer { id: string; target: string; approve: boolean }

function CardStack({ report, onAnswer, onSeeDone }: QuestionCardsProps) {
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [index, setIndex] = useState(0);
  const [news, setNews] = useState("");
  // "Later" moves on, so what the last answer did no longer belongs on the card.
  const [movedOn, setMovedOn] = useState(false);
  // The card whose words need the elf's space.
  const [tightId, setTightId] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  // The newest report may still list a card that was just answered.
  const waiting = askedActions(report).filter((a) => !answers.some((x) => x.id === a.id));
  const at = waiting.length ? index % waiting.length : 0;
  const current = waiting[at];
  const last = answers.at(-1);
  const lastItem = last && findAction(report, last.id);
  const outcome = last && !movedOn ? answerOutcome(lastItem, last.target, last.approve) : "";

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [current?.id]);

  if (!current && !last) return null;

  const position = answers.length + at + 1;
  const total = answers.length + waiting.length;
  const failed = last?.approve === true && lastItem?.status === "failed";

  return (
    <section className="m-cards" data-tight={(current && current.id === tightId) || undefined} aria-label="Questions from the elf">
      <div className="m-cards__elf">
        {current
          ? <Elf pose="holding-card" size="100%" label="" card={<CardNumber text={`${position} of ${total}`} />} />
          : <Elf pose={failed ? "sorry" : "proud"} size="100%" label="" />}
      </div>
      <Card className="m-card">
        {outcome && <p className="m-outcome">{outcome}</p>}
        {current ? (
          <Question
            key={current.id}
            item={current}
            heading={heading}
            position={`Question ${position} of ${total}`}
            announce={setNews}
            onTight={() => setTightId(current.id)}
            onAnswer={async (approve) => {
              moveFocus.current = true;
              try {
                await onAnswer(current.id, approve);
              } catch (error) {
                moveFocus.current = false;
                throw error;
              }
              setNews("");
              setMovedOn(false);
              setAnswers((list) => [...list, { id: current.id, target: current.action.target, approve }]);
            }}
            onLater={waiting.length > 1 ? () => { moveFocus.current = true; setNews(""); setMovedOn(true); setIndex(at + 1); } : undefined}
          />
        ) : (
          <>
            <h2 ref={heading} tabIndex={-1}>That's all! Off I crawl.</h2>
            <div className="m-answers"><Button tone="yes" onClick={onSeeDone}>See what I did</Button></div>
          </>
        )}
      </Card>
      <p className="m-hidden" role="status">{news || outcome}</p>
    </section>
  );
}

/** Fits the 104 x 62 box on the elf's own card. */
function CardNumber({ text }: { text: string }) {
  return (
    <text x={52} y={41} textAnchor="middle" fill={palette.ink} fontFamily="var(--font-display)" fontWeight={600} fontSize={text.length > 7 ? 19 : 26}>{text}</text>
  );
}

interface QuestionProps {
  item: ReportedAction;
  position: string;
  heading: RefObject<HTMLHeadingElement | null>;
  announce: (text: string) => void;
  /** Called when the words don't all fit. */
  onTight: () => void;
  onAnswer: (approve: boolean) => Promise<void>;
  onLater?: (() => void) | undefined;
}

function Question({ item, position, heading, announce, onTight, onAnswer, onLater }: QuestionProps) {
  const { state, run } = useTask();
  const more = useMore();
  const [choice, setChoice] = useState(true);
  const { action } = item;
  const rhyme = questionRhyme(item);
  const warning = approvalNote(item);
  const why = whyAsking(item).join(" ");
  const pending = state.phase === "pending";

  const words = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  const [below, setBelow] = useState(false);
  const measure = () => {
    const el = words.current;
    if (!el || !el.clientHeight) return;
    const extra = el.scrollHeight - el.clientHeight;
    setScrolls(extra > 1);
    setBelow(extra - el.scrollTop > 1);
    if (extra > 1) onTight();
  };
  // After every render, because opening the details or losing the elf changes what fits.
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    if (words.current) observer.observe(words.current);
    return () => observer.disconnect();
  }, []);

  async function answer(approve: boolean) {
    const result = await run(() => {
      setChoice(approve);
      announce(approve ? "Sending your yes" : "Sending your no");
      return onAnswer(approve);
    });
    if (result === "error") announce("I couldn't confirm your answer. You can try again.");
    if (result === "conflict") announce("This changed or was already answered, so your answer wasn't used.");
    // The retry button unmounts while sending, so put focus back on the card.
    if ((result === "error" || result === "conflict") && document.activeElement === document.body) heading.current?.focus();
  }

  return (
    <>
      <div className="m-card__words" ref={words} onScroll={measure} data-below={below || undefined} tabIndex={scrolls ? 0 : undefined}>
        <p className="m-hidden">{position}</p>
        {action.urgent && <p><b className="m-urgent">Time-sensitive</b></p>}
        {rhyme && <p className="m-rhyme">{rhyme}</p>}
        <h2 ref={heading} tabIndex={-1}>{plainLine(action)}</h2>
        <ExactWords payload={action.payload} />
        {(why || !warning) && <p className="m-small"><span className="m-hidden">Why I'm asking: </span>{why || "I can't decide this one alone."}</p>}
        <div className="m-panel" {...more.panel}>
          {action.reason && <p><b>Why I'd do it:</b> {action.reason}</p>}
          <EvidenceList evidence={action.evidence} />
        </div>
      </div>
      {state.phase === "conflict" && (
        <p className="m-problem"><b>Your answer wasn't used.</b> This changed or was already answered. Reload the page to see how it stands.</p>
      )}
      {state.phase === "error" && (
        <div className="m-problem">
          <p><b>I couldn't confirm your answer.</b> {state.message}</p>
          <Button tone="plain" onClick={() => answer(choice)}>{choice ? "Try approving again" : "Try denying again"}</Button>
        </div>
      )}
      <div className="m-answers">
        <Button tone="yes" aria-disabled={pending} onClick={() => answer(true)}>{pending && choice ? "Approving…" : "Approve"}</Button>
        <Button tone="no" aria-disabled={pending} onClick={() => answer(false)}>{pending && !choice ? "Denying…" : "Deny"}</Button>
        {onLater && <Button tone="plain" aria-disabled={pending} onClick={() => !pending && onLater()}>Later</Button>}
        <MoreButton {...more.button} about="this question" />
      </div>
      <p className="m-small">{warning && <b>{warning} </b>}No answer, no action.</p>
    </>
  );
}
