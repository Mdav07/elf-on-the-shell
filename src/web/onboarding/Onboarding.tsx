import { useEffect, useReducer, useRef, useState } from "react";
import type { BouncerRules, TrustLevel } from "../../shared/types.ts";
import { Bubble } from "../theme";
import { elfPose, PAGES, rulesText, startFlow, step, textToRead, withTimeout } from "./flow.ts";
import { elfLine } from "./lines.ts";
import { ConfirmPage, MeetPage, RulesPage, TrustPage } from "./pages.tsx";
import { readableRules } from "./rules.ts";
import { Stage } from "./Stage.tsx";
import "./onboarding.css";

export interface OnboardingProps {
  /** Returns how the elf understood the rules. Rejects with an Error whose message is safe to show. */
  interpretRules: (text: string) => Promise<BouncerRules>;
  /** Saves the choices. Rejects like interpretRules. The parent decides what to show once it resolves. */
  onFinish: (choice: { trustLevel: TrustLevel; bouncerRules: BouncerRules }) => Promise<void>;
  /** Off by default: in the public demo visitors may only combine preset rules. */
  allowFreeText?: boolean;
  /** Choices already saved, when someone comes back to change them. Read once, on opening. */
  current?: { trustLevel: TrustLevel; bouncerRules: BouncerRules | null };
}

const TIMEOUT_MS = 45_000;
const messageOf = (error: unknown) => (error instanceof Error && error.message) || "Something went wrong.";

export function Onboarding({ interpretRules, onFinish, allowFreeText = false, current }: OnboardingProps) {
  const [flow, send] = useReducer(step, null, () => startFlow(current, allowFreeText));
  const looksAway = useLooksAway(flow.page === "meet");
  const saving = useRef(false);
  const screen = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pose = elfPose(flow, looksAway);
  const saved = flow.saving.status === "done";

  const view = saved ? "done" : flow.page === "confirm" ? `confirm-${flow.reading?.status}` : flow.page;
  const lastView = useRef(view);
  useEffect(() => {
    if (lastView.current === view) return;
    lastView.current = view;
    heading.current?.focus({ preventScroll: true });
    screen.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [view]);

  function readRules() {
    const text = textToRead(flow);
    send({ type: "read-rules" });
    if (!text) return;
    withTimeout(interpretRules(text), TIMEOUT_MS).then(readableRules).then(
      (rules) => send({ type: "read", reading: { text, status: "ready", rules } }),
      (error: unknown) => send({ type: "read", reading: { text, status: "failed", error: messageOf(error) } }),
    );
  }

  async function confirm() {
    if (saving.current || saved || flow.reading?.status !== "ready") return;
    saving.current = true;
    send({ type: "saving", saving: { status: "busy" } });
    try {
      await withTimeout(onFinish({ trustLevel: flow.trustLevel, bouncerRules: flow.reading.rules }), TIMEOUT_MS);
      send({ type: "saving", saving: { status: "done" } });
    } catch (error) {
      send({ type: "saving", saving: { status: "failed", error: messageOf(error) } });
    } finally {
      saving.current = false;
    }
  }

  const page = { flow, send };
  // Solo: just the elf. Wall: things on the wall. Duo: the elf beside things on the wall.
  const layout = view === "trust" ? "wall" : view === "rules" || view === "confirm-ready" ? "duo" : "solo";
  const line = <h2 ref={heading} tabIndex={-1} key={view}>{elfLine(flow, pose)}</h2>;
  return (
    <section className="ob" ref={screen} aria-label="Meet the elf">
      <div className="ob-view" data-layout={layout}>
        <div className="ob-line">{layout === "wall" ? line : <Bubble>{line}</Bubble>}</div>
        {layout !== "wall" && <Stage pose={pose} door={flow.page === "rules"} pinned={rulesText(flow).split("\n").filter(Boolean).length} />}
        {saved ? <div className="ob-actions" />
          : flow.page === "meet" ? <MeetPage {...page} />
          : flow.page === "trust" ? <TrustPage {...page} />
          : flow.page === "rules" ? <RulesPage {...page} allowFreeText={allowFreeText} onRead={readRules} />
          : <ConfirmPage {...page} onRead={readRules} onConfirm={confirm} />}
        <p className="ob-lights">
          <span className="sr-only">Page {PAGES.indexOf(flow.page) + 1} of {PAGES.length}</span>
          {PAGES.map((name) => <i key={name} data-lit={PAGES.indexOf(name) <= PAGES.indexOf(flow.page)} />)}
        </p>
      </div>
    </section>
  );
}

/** Counts how often the tab was hidden, the only time the elf may move on its own. */
function useLooksAway(active: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!active) return;
    const onChange = () => { if (document.hidden) setCount((n) => n + 1); };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [active]);
  return count;
}
