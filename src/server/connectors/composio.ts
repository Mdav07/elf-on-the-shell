import { z } from "zod";
import { gateway, type Fetch } from "./gateway.ts";
import { NotFoundError } from "./types.ts";

const replyShape = z.object({ successful: z.boolean(), error: z.unknown(), data: z.unknown() });

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export interface ComposioAccount { baseUrl: string; accountId: string; fetch?: Fetch }

/** Runs one app's tools in the person's own Composio account, through the Sprites gateway. */
export function composio({ baseUrl, accountId, fetch: doFetch }: ComposioAccount, app: { name: string; prefix: string; version: string; gone: string }) {
  const call = gateway(app.name, baseUrl, doFetch);
  return async function run(tool: string, args: Record<string, unknown>): Promise<unknown> {
    const reply = replyShape.parse(await call("POST", `/api/v3.1/tools/execute/${app.prefix}_${tool}`, {
      connected_account_id: accountId, version: app.version, arguments: args,
    }).catch((error: unknown) => {
      // Here a 404 is about the connection or the tool. It says nothing about the item.
      if (!(error instanceof NotFoundError)) throw error;
      console.error(error.message);
      throw new Error(`${app.name} isn't connected properly`);
    }));
    if (reply.successful) return reply.data;
    const why = (typeof reply.error === "string" ? reply.error : JSON.stringify(reply.error) ?? "").slice(0, 200);
    if (/\b(404|410)\b|not ?found/i.test(why) && !/account|connect|tool/i.test(why)) throw new NotFoundError(app.gone);
    // The app's own words can hold private details, so they go to the log and not to the page.
    console.error(`${app.name} ${tool} failed: ${why}`);
    throw new Error(`${app.name} couldn't do that just now`);
  };
}
