import type { ElfPose } from "../elf/poses.ts";
import type { Flow } from "./flow.ts";

/** The one line on each screen, said by the elf. Failures get no joke. */
export function elfLine(flow: Flow, pose: ElfPose): string {
  if (flow.saving.status === "done") return "All set!";
  switch (flow.page) {
    case "meet":
      if (pose === "mischief") return "What cookie?";
      if (pose === "hiding") return "Nobody here.";
      return "I do your life admin while you sleep. Look away!";
    case "trust": return "How much do you trust me?";
    case "rules": return "Any calendar rules?";
    case "confirm":
      if (flow.reading?.status === "ready") return "Did I get it right?";
      return flow.reading?.status === "failed" ? "I'm sorry." : "Shh. I'm reading.";
  }
}
