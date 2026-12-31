import { useEffect, useReducer, useRef, useState } from "react";
import type { BouncerRules, TrustLevel } from "../../shared/types.ts";
import { elfPose, firstPage, PAGES, rulesText, step, textToRead, withTimeout, type Flow } from "./flow.ts";
import { elfLine } from "./lines.ts";
import { ConfirmPage, DonePage, MeetPage, RulesPage, TrustPage } from "./pages.tsx";
import { readableRules } from "./rules.ts";
import { Scene, type Setting } from "./Scene.tsx";
import "./onboarding.css";

export interface OnboardingProps {
  /** Returns how the elf understood the rules. Rejects with an Error whose message is safe to show. */
  interpretRules: (text: string) => Promise<BouncerRules>;
  /** Saves the choices. Rejects like interpretRules. The parent decides what to show once it resolves. */
  onFinish: (choice: { trustLevel: TrustLevel; bouncerRules: BouncerRules }) => Promise<void>;
  /** Off by default: in the public demo visitors may only combine preset rules. */
  allowFreeText?: boolean;
}

const TIMEOUT_MS = 45_000;
const messageOf = (error: unknown) => (error instanceof Error && error.message) || "Something went wrong.";

export function Onboarding({ interpretRules, onFinish, allowFreeText = false }: OnboardingProps) {
  const [flow, send] = useReducer(step, firstPage);
  const looksAway = useLooksAway(flow.page === "meet");
  const saving = useRef(false);
  const book = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pose = elfPose(flow, looksAway);
  const saved = flow.saving.status === "done";

  const view = saved ? "done" : flow.page === "confirm" ? `confirm-${flow.reading?.status}` : flow.page;
  const lastView = useRef(view);
  useEffect(() => {
    if (lastView.current === view) return;
    lastView.current = view;
    heading.current?.focus({ preventScroll: true });
    book.current?.scrollIntoView({ block: "start", behavior: "instant" });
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

  const page = { flow, send, headingRef: heading };
  return (
    <main className="ob" ref={book}>
      <div className="ob-book">
        <Scene setting={settingFor(flow)} pose={pose} says={elfLine(flow, pose)} pinned={rulesText(flow).split("\n").filter(Boolean).length} />
        <div className="ob-page">
          <div className="ob-page__text" key={view}>
            {saved ? <DonePage headingRef={heading} />
              : flow.page === "meet" ? <MeetPage {...page} />
              : flow.page === "trust" ? <TrustPage {...page} />
              : flow.page === "rules" ? <RulesPage {...page} allowFreeText={allowFreeText} onRead={readRules} />
              : <ConfirmPage {...page} onRead={readRules} onConfirm={confirm} />}
          </div>
          {!saved && <p className="ob-folio">Page {PAGES.indexOf(flow.page) + 1} of {PAGES.length}</p>}
        </div>
      </div>
    </main>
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

function settingFor({ page, trustLevel }: Flow): Setting {
  if (page === "rules") return "door";
  if (page !== "trust") return "window";
  return trustLevel === "trusted" ? "mailbox" : "chores";
}
