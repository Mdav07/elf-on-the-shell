import type { BouncerRules, TrustLevel } from "../shared/types.ts";
import { Elf } from "./elf/index.ts";
import { Button } from "./theme/index.ts";

export { MorningNote } from "./morning/index.ts";

/** Rejected promises carry an Error whose message is safe to show. */
export interface OnboardingProps {
  interpretRules: (text: string) => Promise<BouncerRules>;
  onFinish: (choices: { trustLevel: TrustLevel; bouncerRules: BouncerRules }) => Promise<void>;
}

/** Plain stand-in until T14 lands. */
export function Onboarding({ onFinish }: OnboardingProps) {
  return (
    <div className="page--welcome">
      <Elf pose="idle" size={300} label="" animated />
      <Button onClick={() => void onFinish({ trustLevel: "helper", bouncerRules: { text: "", interpretation: [] } })}>Come in!</Button>
    </div>
  );
}
