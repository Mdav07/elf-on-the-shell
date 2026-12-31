import type { Fetch } from "./gateway.ts";

/** Claude, reached through OpenRouter, which speaks Claude's own message format. */
export const OPENROUTER_MODEL = "anthropic/claude-opus-5.6";

/** Depending on how the gateway maps OpenRouter's address, its API starts at one of these. */
const PREFIXES = ["/v1", "", "/api/v1"];

/** Sends Claude SDK requests through the OpenRouter connector. The first prefix that isn't "not found" is remembered. */
export function openRouterFetch(baseUrl: string, doFetch: Fetch = fetch): Fetch {
  const base = baseUrl.replace(/\/+$/, "");
  let known: string | undefined;
  return async (input, init) => {
    const path = String(input instanceof Request ? input.url : input).slice(base.length).replace(/^\/v1/, "");
    const headers = new Headers(init?.headers);
    // The SDK's placeholder key. The gateway adds the real credential in its own header.
    headers.delete("x-api-key");
    let response: Response | undefined;
    for (const prefix of known === undefined ? PREFIXES : [known]) {
      response = await doFetch(base + prefix + path, { ...init, headers });
      if (response.status !== 404) {
        known = prefix;
        break;
      }
    }
    return response!;
  };
}
