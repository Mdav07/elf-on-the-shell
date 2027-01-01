import { createVoice } from "./deepgram.ts";
import { createDiscord } from "./discord.ts";
import { createGitHub } from "./github.ts";
import { guardMail } from "./mail-guard.ts";
import { createGoogleCalendar } from "./google-calendar.ts";
import { createModel } from "./model.ts";
import { OPENROUTER_MODEL, openRouterFetch } from "./openrouter.ts";
import { createTodoist } from "./todoist.ts";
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
  if (env.OPENROUTER_GATEWAY_URL) {
    const baseUrl = env.OPENROUTER_GATEWAY_URL;
    connectors.model = createModel({ baseUrl, model: env.OPENROUTER_MODEL || OPENROUTER_MODEL, fetch: openRouterFetch(baseUrl) });
    live.push("Claude through OpenRouter");
  } else if (env.CLAUDE_GATEWAY_URL) {
    connectors.model = createModel({ baseUrl: env.CLAUDE_GATEWAY_URL, model: env.CLAUDE_MODEL || undefined });
    live.push("Claude");
  }
  if (env.DISCORD_GATEWAY_URL) {
    if (!env.DISCORD_CHANNEL_ID) throw new Error("Set DISCORD_CHANNEL_ID to use Discord");
    connectors.discord = createDiscord({ baseUrl: env.DISCORD_GATEWAY_URL, channelId: env.DISCORD_CHANNEL_ID });
    live.push("Discord");
  }
  if (env.DEEPGRAM_GATEWAY_URL) {
    connectors.voice = createVoice({ baseUrl: env.DEEPGRAM_GATEWAY_URL, model: env.DEEPGRAM_MODEL || undefined });
    live.push("Deepgram");
  }
  if (env.COMPOSIO_GATEWAY_URL && env.GOOGLE_CALENDAR_ACCOUNT) {
    if (env.ELF_PRIVATE !== "1") throw new Error("A real calendar needs a private page, or every visitor could read it");
    connectors.calendar = createGoogleCalendar({ baseUrl: env.COMPOSIO_GATEWAY_URL, accountId: env.GOOGLE_CALENDAR_ACCOUNT });
    live.push("Google Calendar");
  }
  if (env.TODOIST_ACCOUNT) {
    // The calendar already brings its own database and private page, so real to-dos never mix with sample data.
    if (!env.COMPOSIO_GATEWAY_URL || !live.includes("Google Calendar")) throw new Error("Todoist works only next to your real Google Calendar: set GOOGLE_CALENDAR_ACCOUNT too");
    connectors.tasks = createTodoist({ baseUrl: env.COMPOSIO_GATEWAY_URL, accountId: env.TODOIST_ACCOUNT });
    live.push("Todoist");
  }
  return { connectors, live };
}
