/** Onboarding is a plain stand-in until T14 replaces it with a re-export of the finished screen. */
import type { BouncerRules, TrustLevel } from "../shared/types.ts";
import { Button, Card } from "./theme/index.ts";

export { MorningNote } from "./morning/index.ts";

/** Rejected promises carry an Error whose message is safe to show. */
export interface OnboardingProps {
  interpretRules: (text: string) => Promise<BouncerRules>;
  onFinish: (choices: { trustLevel: TrustLevel; bouncerRules: BouncerRules }) => Promise<void>;
}

export function Onboarding({ onFinish }: OnboardingProps) {
  return <Card><Button onClick={() => void onFinish({ trustLevel: "helper", bouncerRules: { text: "", interpretation: [] } })}>Meet the elf</Button></Card>;
}
