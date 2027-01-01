import type { ElfPose } from "../elf/poses.ts";
import type { Flow } from "./flow.ts";

/** The one line on each screen, said by the elf. Failures get no joke. */
export function elfLine(flow: Flow, pose: ElfPose, sampleData = true): string {
  if (flow.saving.status === "done") return `${flow.elf.name} is all set!`;
  switch (flow.page) {
    case "meet":
      if (pose === "mischief") return "What cookie?";
      if (pose === "hiding") return "Nobody here.";
      // With a real calendar the to-do job is off.
      return sampleData ? "You snooze,\nI do your to-dos!" : "You rest,\nI untangle the rest!";
    case "adopt": return "Which elf is yours?";
    case "trust": return "May I peek, tweak or speak?";
    case "rules": return "Any calendar rules?";
    case "confirm":
      if (flow.reading?.status === "ready") return "Did I get it right?";
      return flow.reading?.status === "failed" ? "I'm sorry." : "Shh. I'm reading.";
  }
}
