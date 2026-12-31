import { gateway, type Fetch } from "./gateway.ts";
import type { DiscordClient } from "./types.ts";

/** Posts as the bot to one fixed channel. */
export function createDiscord({ baseUrl, channelId, fetch }: { baseUrl: string; channelId: string; fetch?: Fetch }): DiscordClient {
  if (!/^\d+$/.test(channelId)) throw new Error("The Discord channel ID must be a number");
  const call = gateway("Discord", baseUrl, fetch);
  return {
    async post(text) {
      // An empty parse list means the message can never ping anyone, whatever it says.
      await call("POST", `/channels/${channelId}/messages`, { content: text, allowed_mentions: { parse: [] } });
    },
  };
}
