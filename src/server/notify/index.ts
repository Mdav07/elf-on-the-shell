import type { ReportedAction } from "../../shared/types.ts";
import type { DiscordClient } from "../connectors/types.ts";
import { getValue, setValue, type Db } from "../db/index.ts";

/** Discord rejects messages over 2000 characters. */
const MAX_FIELD = 400;

export interface PingResult { sent: string[]; failed: { id: string; error: string }[] }

/** Only questions still waiting for an answer that can't wait until morning. */
export const needsPing = (item: ReportedAction): boolean => item.status === "asked" && item.action.urgent;

/**
 * Posts one Discord message per urgent question. Rerunning a night never repeats a ping.
 * Never throws for a failed post: the question is still on its morning card.
 */
export async function pingUrgent(
  items: ReportedAction[], { db, discord, houseUrl }: { db: Db; discord: DiscordClient; houseUrl: string },
): Promise<PingResult> {
  const result: PingResult = { sent: [], failed: [] };
  for (const item of items.filter(needsPing)) {
    const key = `notify.sent.${item.action.idempotencyKey}`;
    if (getValue(db, key)) continue;
    try {
      await discord.post(formatPing(item, houseUrl));
      setValue(db, key, true);
      result.sent.push(item.id);
    } catch (error) {
      result.failed.push({ id: item.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

export function formatPing({ action, decision }: ReportedAction, houseUrl: string): string {
  // A channel may have other readers, so sensitive details stay in the house.
  const lines = action.sensitive
    ? ["Something private needs your answer before morning. The details are on the card."]
    : [clean(action.plain), `Why I'm asking: ${clean(decision.explanation)}`];
  return ["🔔 **The elf needs an answer tonight**", ...lines, `Answer here: ${houseUrl}`, "No answer means I leave it alone."].join("\n");
}

/** Event titles and emails can end up in this text, so stop them from pinging people, linking or formatting. */
function clean(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const chars = [...flat];
  const short = chars.length > MAX_FIELD ? `${chars.slice(0, MAX_FIELD - 1).join("")}…` : flat;
  return short
    .replace(/[\\*_~`|>#[\]()<]/g, "\\$&")
    .replace(/@/g, "@\u200b")
    .replace(/:\/\//g, ":\u200b//");
}
