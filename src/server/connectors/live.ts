import { createDiscord } from "./discord.ts";
import { createGitHub } from "./github.ts";
import { guardMail } from "./mail-guard.ts";
import { createModel } from "./model.ts";
import type { Connectors } from "./types.ts";

type Env = Record<string, string | undefined>;

/**
 * Replaces the connectors in `base` with live ones where the environment sets them up.
 * `base` supplies the rest, such as the demo house's calendar. Mail is always guarded.
 */
export function withLiveConnectors(base: Connectors, { env, repo }: { env: Env; repo: string }): { connectors: Connectors; live: string[] } {
  const connectors: Connectors = { ...base, mail: guardMail(base.mail, (env.MAIL_ALLOWED ?? "").split(",")) };
  const live: string[] = [];
  if (env.GITHUB_GATEWAY_URL) {
    connectors.github = createGitHub({ baseUrl: env.GITHUB_GATEWAY_URL, allowedRepo: repo });
    live.push("GitHub");
  }
  if (env.CLAUDE_GATEWAY_URL) {
    connectors.model = createModel({ baseUrl: env.CLAUDE_GATEWAY_URL, model: env.CLAUDE_MODEL || undefined });
    live.push("Claude");
  }
  if (env.DISCORD_GATEWAY_URL) {
    if (!env.DISCORD_CHANNEL_ID) throw new Error("Set DISCORD_CHANNEL_ID to use Discord");
    connectors.discord = createDiscord({ baseUrl: env.DISCORD_GATEWAY_URL, channelId: env.DISCORD_CHANNEL_ID });
    live.push("Discord");
  }
  return { connectors, live };
}
