import { useEffect, useState, type ReactNode } from "react";
import { CHORE_IDS, type ChoreId } from "../../shared/types.ts";
import { palette as c } from "../theme/index.ts";

/** Quick enough to see all of them in the shortest night. See SHORTEST_NIGHT_MS in App.tsx. */
const STEP_MS = 800;
/** The party sheet is left out, because the house no longer has one. */
const ROUNDS = CHORE_IDS.filter((id) => id !== "signups");
/** With a real calendar there is no sample to-do list or mail, so those jobs are off. */
const REAL_ROUNDS: readonly ChoreId[] = ["invites", "calendar"];
const thin = { stroke: c.ink, strokeWidth: 4 };

/** Each picture fits a 60 x 60 box around (0, 0). */
const PICTURES: Record<ChoreId, ReactNode> = {
  invites: (
    <g>
      <rect x={-27} y={-19} width={54} height={38} rx={6} fill={c.white} {...thin} />
      <path d="M-25 -16 L0 5 L25 -16" fill={c.paperDeep} {...thin} />
      <circle cy={5} r={7} fill={c.berry} {...thin} />
    </g>
  ),
  calendar: (
    <g>
      <rect x={-25} y={-22} width={50} height={46} rx={7} fill={c.white} {...thin} />
      <path d="M-25 -8 V-15 Q-25 -22 -18 -22 H18 Q25 -22 25 -15 V-8Z" fill={c.berry} {...thin} />
      <path d="M-12 -28 V-18 M12 -28 V-18" {...thin} />
      <rect x={-16} y={-1} width={15} height={9} rx={3} fill={c.sky} stroke={c.ink} strokeWidth={3} />
      <rect x={2} y={8} width={15} height={9} rx={3} fill={c.mustard} stroke={c.ink} strokeWidth={3} />
    </g>
  ),
  todos: (
    <g>
      <rect x={-21} y={-26} width={42} height={52} rx={7} fill={c.paper} {...thin} />
      <path d="M-12 -12 l4 4 l7 -8 M-12 3 l4 4 l7 -8" stroke={c.mossDark} strokeWidth={5} />
      <path d="M6 -11 H13 M6 4 H13 M-10 17 H10" stroke={c.inkSoft} strokeWidth={4} />
    </g>
  ),
  reminders: (
    <g>
      <path d="M0 -27 V-20" {...thin} />
      <path d="M-24 14 C-16 6 -20 -6 -15 -13 C-9 -23 9 -23 15 -13 C20 -6 16 6 24 14Z" fill={c.mustard} {...thin} />
      <path d="M-7 18 C-6 27 6 27 7 18" fill={c.berry} {...thin} />
    </g>
  ),
  signups: (
    <g>
      <path d="M-26 4 H26 L19 20 Q18 23 14 23 H-14 Q-18 23 -19 20Z" fill={c.sky} {...thin} />
      <path d="M-28 4 C-26 -16 26 -16 28 4 Q21 11 14 4 Q7 11 0 4 Q-7 11 -14 4 Q-21 11 -28 4Z" fill={c.mustard} {...thin} />
      <path d="M-9 -20 q-4 -5 0 -9 M7 -20 q-4 -5 0 -9" stroke={c.inkSoft} strokeWidth={3.5} />
    </g>
  ),
  code: (
    <g>
      <rect x={-28} y={-22} width={56} height={40} rx={7} fill={c.plum} {...thin} />
      <path d="M-12 -10 L-20 -2 L-12 6 M12 -10 L20 -2 L12 6" stroke={c.mossLight} strokeWidth={5} />
      <path d="M4 -12 L-4 8" stroke={c.mustard} strokeWidth={5} />
      <path d="M-14 25 H14 M0 18 V25" {...thin} />
    </g>
  ),
};

/** What the elf is thinking about, without words. Shows the real task when known, and otherwise its rounds. */
export function Thought({ x, y, busyWith, sampleData }: { x: number; y: number; busyWith: ChoreId | null; sampleData: boolean }) {
  const rounds = sampleData ? ROUNDS : REAL_ROUNDS;
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (busyWith) return;
    const timer = setInterval(() => setStep((n) => n + 1), STEP_MS);
    return () => clearInterval(timer);
  }, [busyWith]);
  const id = busyWith ?? rounds[step % rounds.length]!;
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
      <circle cx={-44} cy={62} r={6} fill={c.white} {...thin} />
      <circle cx={-32} cy={46} r={9} fill={c.white} {...thin} />
      <path
        d="M-30 34 C-52 36 -62 14 -48 2 C-60 -16 -44 -38 -24 -34 C-14 -52 16 -52 24 -36 C46 -42 62 -20 50 -2 C64 14 50 38 30 34 C18 48 -16 48 -30 34Z"
        fill={c.white} stroke={c.ink} strokeWidth={5}
      />
      <g key={id} className="room__thought">{PICTURES[id]}</g>
    </g>
  );
}
