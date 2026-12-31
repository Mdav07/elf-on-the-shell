import { useEffect, useRef, useState } from "react";
import { DEFAULT_LOOK } from "../shared/elf.ts";
import type { HouseState } from "../shared/types.ts";
import { Elf, ElfLookContext } from "./elf/index.ts";
import { api } from "./house/api.ts";
import { useHouse } from "./house/useHouse.ts";
import { LivingRoom } from "./scene/index.ts";
import { MorningNote, Onboarding } from "./screens.tsx";
import { Bubble, Button, Tag } from "./theme/index.ts";
import "./app.css";

/** Sample-data nights finish in a blink, so keep the room dark long enough to see one happen. */
const SHORTEST_NIGHT_MS = 4000;

type Screen = "room" | "note" | "rules";

export function App() {
  const { house, offline, refresh, change } = useHouse();
  const [screen, setScreen] = useState<Screen>("room");
  const [startedHere, setStartedHere] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nightfall, setNightfall] = useState(false);

  const running = nightfall || house?.status === "running";
  useEffect(() => { if (!running) setStartedHere(false); }, [running]);

  // Move keyboard and screen-reader focus along with the screen, but not on first load.
  const main = useRef<HTMLElement>(null);
  const shown = !house ? "loading" : !house.settings.onboarded ? "rules" : screen === "note" && !house.report ? "room" : screen;
  const before = useRef(shown);
  useEffect(() => {
    if (before.current !== shown && before.current !== "loading") {
      main.current?.focus({ preventScroll: true });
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
  const view: HouseState = nightfall ? { ...house, status: "running" } : house;

  return (
    <ElfLookContext.Provider value={house.settings.elf?.look ?? DEFAULT_LOOK}>
    <div className="page">
      <header className="page__top">
        <div>
          <h1 className="page__name">Elf on the Shell</h1>
          <p className="page__what">A tiny elf that handles your life admin while you sleep.</p>
        </div>
        {shown === "room" && !running && <Button tone="plain" onClick={() => setScreen("rules")}>House rules</Button>}
      </header>
      {house.demo.sampleData && (
        <p className="page__sample"><Tag color="sky">Sample data</Tag> This house belongs to a made-up person. The calendar, party sheet, to-dos and mail are sample data, not real accounts.</p>
      )}
      {offline && <p className="page__offline" role="alert">{offline}</p>}
      <main ref={main} tabIndex={-1}>
        {shown === "rules" && (
          <Onboarding
            interpretRules={api.interpretRules}
            onFinish={async (choices) => {
              await change(api.finishOnboarding(choices));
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
            onAnswer={(id, approve) => change(api.answer(id, approve))}
            onUndo={(id) => change(api.undo(id))}
            onClose={() => setScreen("room")}
          />
        )}
      </main>
    </div>
    </ElfLookContext.Provider>
  );
}

function Waiting({ problem, onRetry }: { problem: string | null; onRetry: () => void }) {
  return (
    <main className="page page--waiting">
      <Bubble role="status">{problem ?? "Knock knock. The elf is putting its boots on."}</Bubble>
      <Elf pose={problem ? "sorry" : "idle"} size={220} label="" animated />
      {problem && <Button onClick={onRetry}>Try again</Button>}
    </main>
  );
}
