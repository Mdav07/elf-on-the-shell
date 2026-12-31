import { getSettings } from "./db/index.ts";
import { openHouse } from "./house.ts";
import { scheduledNightId, startNight } from "./runner/index.ts";

/** `npm run night`: the scheduled night. Running it twice on one date does nothing new. */
const house = openHouse();
if (getSettings(house.db).onboarded) {
  const report = await startNight(house, { nightId: scheduledNightId(new Date(), house.timeZone), trigger: "schedule" }).finished;
  console.log(`Night ${report.nightId} finished: ${report.chores.map((c) => `${c.chore} ${c.status}`).join(", ")}`);
} else {
  // Nobody has chosen how much to trust the elf yet, so it may not touch anything.
  console.log("Nobody has met the elf yet, so it stayed asleep.");
}
