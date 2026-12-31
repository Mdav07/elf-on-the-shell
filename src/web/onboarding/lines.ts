import type { ElfPose } from "../elf/poses.ts";
import type { Flow } from "./flow.ts";

/** What the elf says: rhymes only. The page text says the same thing plainly, and failures get no joke. */
export function elfLine(flow: Flow, pose: ElfPose): string {
  if (flow.saving.status === "done") return "The list has been read and the cocoa is hot. Now look somewhere else, and I'll move from this spot.";
  if (pose === "sorry") return "I'm sorry. That didn't work.";
  switch (flow.page) {
    case "meet":
      if (pose === "mischief") return "You looked away once and a cookie went missing. I saw nothing at all. I was busy with whistling.";
      if (pose === "hiding") return "An elf? In this parlor? There's nobody here. Just ribbon and paper and holiday cheer.";
      return "You looked, so I froze with one foot off the floor. Look away for a moment, I'll sneak a bit more.";
    case "trust":
      if (flow.trustLevel === "watch") return "I'll peek and I'll ponder, I'll point and I'll hint, and leave not a smudge or a peppermint print.";
      if (flow.trustLevel === "trusted") return "I'll tidy, I'll mend, and I'll see to the post, with the short little notes that you'd send out the most.";
      return "I'll tidy the bits that can all be put back, and ask you before I go off the track.";
    case "rules":
      return "I'll stand by the door with my mittens and hat. Who gets to come in? You decide about that.";
    case "confirm":
      return flow.reading?.status === "ready"
        ? "I read every word and I wrote it out neat. Now tell me I've got it, from mittens to feet."
        : "Hush now, I'm reading, my nose to the page. I'm terribly thorough, for someone my age.";
  }
}
