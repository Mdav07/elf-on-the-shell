/** Plain stand-ins. T14 and T15 replace each one with a re-export of the finished screen. */
import type { BouncerRules, NightReport, TrustLevel } from "../shared/types.ts";
import { Button, Card, Letter } from "./theme/index.ts";

/** Rejected promises carry an Error whose message is safe to show. */
export interface OnboardingProps {
  interpretRules: (text: string) => Promise<BouncerRules>;
  onFinish: (choices: { trustLevel: TrustLevel; bouncerRules: BouncerRules }) => Promise<void>;
}
export interface MorningNoteProps {
  report: NightReport;
  isReplay: boolean;
  onAnswer: (id: string, approve: boolean) => Promise<void>;
  onUndo: (id: string) => Promise<void>;
  onClose: () => void;
}

export function Onboarding({ onFinish }: OnboardingProps) {
  return <Card><Button onClick={() => void onFinish({ trustLevel: "helper", bouncerRules: { text: "", interpretation: [] } })}>Meet the elf</Button></Card>;
}

export function MorningNote({ report, onClose }: MorningNoteProps) {
  return (
    <Letter>
      <h2>{report.greeting}</h2>
      <ul>{report.chores.map((c) => <li key={c.chore}>{c.plain}</li>)}</ul>
      <Button onClick={onClose}>Back to the room</Button>
    </Letter>
  );
}
