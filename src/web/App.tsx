import { useEffect, useRef, useState } from "react";
import { DEFAULT_ELF, type ElfProfile } from "../shared/elf.ts";
import type { HouseState } from "../shared/types.ts";
import { ElfMaker } from "./adopt/index.ts";
import { Elf, ElfLookContext } from "./elf/index.ts";
import { api } from "./house/api.ts";
import { useHouse } from "./house/useHouse.ts";
import { LivingRoom } from "./scene/index.ts";
import { MorningNote, Onboarding } from "./screens.tsx";
import { Bubble, Button, palette as c, Tag } from "./theme/index.ts";
import "./app.css";

/** Sample-data nights finish in a blink, so keep the room dark long enough to see one happen. */
const SHORTEST_NIGHT_MS = 5000;

type Screen = "room" | "note" | "rules";

export function App() {
  const { house, offline, refresh, change } = useHouse();
  const [screen, setScreen] = useState<Screen>("room");
  const [startedHere, setStartedHere] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** The elf being built, until onboarding saves it. `chosen` moves on from the elf shop to the rules. */
  const [draft, setDraft] = useState<{ elf: ElfProfile; chosen: boolean } | null>(null);
  const [nightfall, setNightfall] = useState(false);

  const running = nightfall || house?.status === "running";
  useEffect(() => { if (!running) setStartedHere(false); }, [running]);

  // Move keyboard and screen-reader focus along with the screen, but not on first load.
  const main = useRef<HTMLDivElement>(null);
  const shown = !house ? "loading" : !house.settings.onboarded || screen === "rules" ? (draft?.chosen ? "rules" : "shop") : screen === "note" && !house.report ? "room" : screen;
  const before = useRef(shown);
  useEffect(() => {
    if (before.current !== shown && before.current !== "loading") {
      // The letter moves focus to its own title.
      if (shown !== "note") main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    before.current = shown;
  }, [shown]);

  if (!house) return <Waiting problem={offline} onRetry={() => void refresh()} />;

  const makeNight = async () => {
    setError(null);
    setNightfall(true);
    setStartedHere(true);
    try {
      await Promise.all([change(api.makeNight()), new Promise((r) => setTimeout(r, SHORTEST_NIGHT_MS))]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setNightfall(false);
    }
  };
  const elf = draft?.elf ?? house.settings.elf ?? DEFAULT_ELF;
  const view: HouseState = nightfall ? { ...house, status: "running" } : house;

  return (
    <ElfLookContext.Provider value={elf.look}>
    <div className="page">
      <h1 className="sr-only">Elf on the Shell</h1>
      {offline && <p className="page__offline" role="alert">{offline}</p>}
      {house.demo.sampleData && shown === "room" && (
        <details className="page__sample">
          <summary><Tag color="sky">Sample data</Tag></summary>
          <p>Holly is made up. So are her calendar, party sheet, to-dos and mail.</p>
        </details>
      )}
      {shown === "room" && !running && (
        <button type="button" className="page__rules" aria-label="Change the house rules" onClick={() => setScreen("rules")}><KeyArt /></button>
      )}
      <div ref={main} tabIndex={-1} role={shown === "room" ? "main" : undefined} className="page__main">
        {shown === "shop" && (
          <main className="shop">
            <ElfMaker value={elf} onChange={(next) => setDraft({ elf: next, chosen: false })} notice="Everyone who visits this house meets your elf." />
            <div className="shop__counter"><Button onClick={() => setDraft({ elf, chosen: true })}>Take {elf.name} home</Button></div>
          </main>
        )}
        {shown === "rules" && (
          <Onboarding
            current={house.settings.onboarded ? house.settings : undefined}
            onCancel={house.settings.onboarded ? () => setScreen("room") : undefined}
            interpretRules={api.interpretRules}
            onFinish={async (choices) => {
              await change(api.finishOnboarding({ ...choices, elf }));
              setDraft(null);
              setScreen("room");
            }}
          />
        )}
        {shown === "room" && (
          <LivingRoom house={view} startedHere={startedHere} error={error} onMakeNight={() => void makeNight()} onOpenNote={() => { setError(null); setScreen("note"); }} />
        )}
        {shown === "note" && house.report && (
          <MorningNote
            report={house.report}
            isReplay={house.isReplay}
            elfName={elf.name}
            onAnswer={(id, approve) => change(api.answer(id, approve))}
            onUndo={(id) => change(api.undo(id))}
            onClose={() => setScreen("room")}
          />
        )}
      </div>
    </div>
    </ElfLookContext.Provider>
  );
}

function KeyArt() {
  return (
    <svg viewBox="0 0 60 60" aria-hidden="true" fill="none" stroke={c.ink} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round">
      <circle cx={30} cy={30} r={27} fill={c.white} />
      <circle cx={23} cy={24} r={8} fill={c.mustard} />
      <path d="M29 30 L43 44 M37 38 l5 -5 M42 43 l4 -4" />
    </svg>
  );
}

function Waiting({ problem, onRetry }: { problem: string | null; onRetry: () => void }) {
  return (
    <main className="page page--waiting">
      <Bubble role="status">{problem ?? "Knock, knock!"}</Bubble>
      <Elf pose={problem ? "sorry" : "idle"} size={220} label="" animated />
      {problem && <Button onClick={onRetry}>Try again</Button>}
    </main>
  );
}
