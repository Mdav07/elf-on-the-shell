import { useEffect, useReducer, useRef, useState } from "react";
import type { Api } from "../../shared/api.ts";
import type { InviteRules } from "../../shared/types.ts";
import { ElfLookContext } from "../elf";
import { Bubble } from "../theme";
import { elfPose, PAGES, rulesText, startFlow, step, textToRead, withTimeout, type SavedChoices } from "./flow.ts";
import { elfLine } from "./lines.ts";
import { AdoptPage, ConfirmPage, MeetPage, RulesPage, TakeHomePage, TrustPage } from "./pages.tsx";
import { readableRules } from "./rules.ts";
import { Stage } from "./Stage.tsx";
import "./onboarding.css";

export interface OnboardingProps {
  /** Returns how the elf understood the rules. Rejects with an Error whose message is safe to show. */
  interpretRules: (text: string) => Promise<InviteRules>;
  /** Saves the choices. Rejects like interpretRules. The parent decides what to show once it resolves. */
  onFinish: (choice: Api["POST /api/onboarding"]["body"]) => Promise<void>;
  /** False in a copy with real accounts. Then the first page has one way in and calls nothing pretend. */
  sampleData?: boolean;
  /** Off by default: in the public demo visitors may only combine preset rules. */
  allowFreeText?: boolean;
  /** Choices already saved, when someone comes back to change them. Read once, on opening. */
  current?: SavedChoices;
  /** Shows a way out that saves nothing. */
  onCancel?: () => void;
}

const TIMEOUT_MS = 45_000;
const messageOf = (error: unknown) => (error instanceof Error && error.message) || "I dropped my pencil! Please try again.";

export function Onboarding({ interpretRules, onFinish, sampleData = true, allowFreeText = false, current, onCancel }: OnboardingProps) {
  const [flow, send] = useReducer(step, null, () => startFlow(current, allowFreeText));
  const looksAway = useLooksAway(flow.page === "meet");
  const saving = useRef(false);
  const screen = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [takingHome, setTakingHome] = useState(false);
  const home = takingHome && flow.page === "meet";
  const pose = home ? "proud" : elfPose(flow, looksAway);
  const saved = flow.saving.status === "done";

  const view = saved ? "done" : home ? "home" : flow.page === "confirm" ? `confirm-${flow.reading?.status}` : flow.page;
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
      await withTimeout(onFinish({ trustLevel: flow.trustLevel, inviteRules: flow.reading.rules, elf: flow.elf }), TIMEOUT_MS);
      send({ type: "saving", saving: { status: "done" } });
    } catch (error) {
      send({ type: "saving", saving: { status: "failed", error: messageOf(error) } });
    } finally {
      saving.current = false;
    }
  }

  const page = { flow, send };
  // Shop: the elf maker, which has its own elf. Solo: just the elf. Wall: things on the wall. Duo: the elf beside things on the wall.
  const layout = view === "adopt" ? "shop" : view === "trust" ? "wall" : view === "home" || view === "rules" || view === "confirm-ready" ? "duo" : "solo";
  const showElf = layout === "solo" || layout === "duo";
  const line = <h2 ref={heading} tabIndex={-1} key={view}>{home ? "Take me home!\nI pack light." : elfLine(flow, pose, sampleData)}</h2>;
  return (
    <ElfLookContext value={flow.elf.look}>
    <section className="ob" ref={screen} aria-label="Meet the elf">
      <div className="ob-view" data-layout={layout}>
        {onCancel && !saved && (
          <button type="button" className="ob-leave" aria-label="Leave without saving" aria-disabled={flow.saving.status === "busy"} onClick={() => { if (!saving.current) onCancel(); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" /></svg>
          </button>
        )}
        <div className="ob-line">{showElf ? <Bubble>{line}</Bubble> : line}</div>
        {showElf && <Stage pose={pose} name={flow.page === "meet" ? undefined : flow.elf.name} door={flow.page === "rules"} pinned={rulesText(flow).split("\n").filter(Boolean).length} />}
        {saved ? <div className="ob-actions" />
          : home ? <TakeHomePage onBack={() => setTakingHome(false)} onTry={() => { setTakingHome(false); send({ type: "next" }); }} />
          : flow.page === "meet" ? <MeetPage {...page} sampleData={sampleData} onTakeHome={() => setTakingHome(true)} />
          : flow.page === "adopt" ? <AdoptPage {...page} />
          : flow.page === "trust" ? <TrustPage {...page} />
          : flow.page === "rules" ? <RulesPage {...page} allowFreeText={allowFreeText} onRead={readRules} />
          : <ConfirmPage {...page} onRead={readRules} onConfirm={confirm} />}
        <p className="ob-lights">
          <span className="sr-only">Page {PAGES.indexOf(flow.page) + 1} of {PAGES.length}</span>
          {PAGES.map((name) => <i key={name} data-lit={PAGES.indexOf(name) <= PAGES.indexOf(flow.page)} />)}
        </p>
      </div>
    </section>
    </ElfLookContext>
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
