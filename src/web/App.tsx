import { useEffect, useRef, useState } from "react";
import { DEFAULT_LOOK } from "../shared/elf.ts";
import type { HouseState } from "../shared/types.ts";
import { Elf, ElfLookContext } from "./elf/index.ts";
import { api } from "./house/api.ts";
import { useHouse } from "./house/useHouse.ts";
import { LivingRoom } from "./scene/index.ts";
import { MorningNote, Notebook, Onboarding } from "./screens.tsx";
import { Bubble, Button, palette as c, Tag } from "./theme/index.ts";
import "./app.css";

/** Sample-data nights finish in a blink, so keep the room dark long enough to see one happen. */
const SHORTEST_NIGHT_MS = 5000;

/** Which letter this browser opened last. Private windows can refuse storage, and then it is only forgotten. */
const READ_KEY = "elf-letter-read";
function lastRead(): string | null {
  try { return localStorage.getItem(READ_KEY); } catch { return null; }
}
function remember(runId: string | undefined) {
  try { if (runId) localStorage.setItem(READ_KEY, runId); } catch { /* see above */ }
}

/** Whether this browser has been through setup. The house is shared, but everyone gets to meet the elf and make their own. */
const MET_KEY = "elf-met";
function hasMet(): boolean {
  try { return localStorage.getItem(MET_KEY) !== null; } catch { return false; }
}

type Screen = "room" | "note" | "rules" | "notebook";

export function App() {
  const { house, offline, refresh, change } = useHouse();
  const [screen, setScreen] = useState<Screen>("room");
  const [startedHere, setStartedHere] = useState(false);
  const [wokeUp, setWokeUp] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [readRun, setReadRun] = useState(lastRead);
  const [nightfall, setNightfall] = useState(false);
  const [met, setMet] = useState(hasMet);
  const leaveRules = () => {
    try { localStorage.setItem(MET_KEY, "yes"); } catch { /* only forgotten, as above */ }
    setMet(true);
    setScreen("room");
  };

  const running = nightfall || house?.status === "running";
  useEffect(() => {
    if (running || !startedHere) return;
    setStartedHere(false);
    setWokeUp(true);
  }, [running]);

  // Move keyboard and screen-reader focus along with the screen, but not on first load.
  const main = useRef<HTMLDivElement>(null);
  const shown = !house ? "loading" : !house.settings.onboarded || !met ? "rules" : screen === "note" && !house.report ? "room" : screen;
  const before = useRef(shown);
  useEffect(() => {
    if (before.current !== shown && before.current !== "loading") {
      // The letter and the notebook take the focus themselves.
      if (shown !== "note" && shown !== "notebook") main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    before.current = shown;
  }, [shown]);

  // Escape goes back to the room, except during the first setup.
  const canLeave = shown === "note" || shown === "notebook" || (shown === "rules" && house?.settings.onboarded === true);
  useEffect(() => {
    if (!canLeave) return;
    const leave = (e: KeyboardEvent) => { if (e.key === "Escape") { if (shown === "rules") leaveRules(); else setScreen("room"); } };
    addEventListener("keydown", leave);
    return () => removeEventListener("keydown", leave);
  }, [canLeave, shown]);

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
  const unread = house.report !== null && house.report.runId !== readRun;
  const view: HouseState = nightfall ? { ...house, status: "running" } : house;

  return (
    <ElfLookContext.Provider value={house.settings.elf?.look ?? DEFAULT_LOOK}>
    <div className="page">
      <h1 className="sr-only">Elf on the Shell</h1>
      {offline && <p className="page__offline" role="alert">{offline}</p>}
      {house.demo.sampleData && shown === "room" && (
        <details className="page__sample">
          <summary><Tag color="sky">Sample data</Tag></summary>
          <p>Holly is made up. So are her calendar, to-dos and mail.</p>
        </details>
      )}
      {shown === "room" && !running && (
        <button type="button" className="page__rules" aria-label="Change the house rules" onClick={() => setScreen("rules")}><KeyArt /></button>
      )}
      <div ref={main} tabIndex={-1} role={shown === "room" ? "main" : undefined} className="page__main">
        {shown === "rules" && (
          <Onboarding
            sampleData={house.demo.sampleData}
            // Strangers share the public house, so only a private one takes typed rules.
            allowFreeText={!house.demo.sampleData}
            current={met && house.settings.onboarded ? house.settings : undefined}
            onCancel={house.settings.onboarded ? leaveRules : undefined}
            interpretRules={api.interpretRules}
            onFinish={async (choices) => {
              await change(api.finishOnboarding(choices));
              leaveRules();
            }}
          />
        )}
        {shown === "room" && (
          <LivingRoom house={view} startedHere={startedHere} error={error} onMakeNight={() => void makeNight()} unread={unread} wokeUp={wokeUp && unread}
            onOpenNotebook={house.learned.length > 0 ? () => setScreen("notebook") : undefined}
            onOpenNote={() => { setError(null); setReadRun(house.report?.runId ?? null); remember(house.report?.runId); setScreen("note"); }} />
        )}
        {shown === "notebook" && <Notebook learned={house.learned} onForget={(kind) => change(api.forget(kind))} onClose={() => setScreen("room")} />}
        {shown === "note" && house.report && (
          <MorningNote
            report={house.report}
            learned={house.learned}
            voice={house.voice}
            isReplay={house.isReplay}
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
