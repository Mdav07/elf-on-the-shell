import { ConflictError, NotFoundError } from "./types.ts";

export class GatewayError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export type Fetch = typeof fetch;

/** `..` would climb out of the allowed repo, or even into another connector, once the address is tidied up. */
function assertPlainPath(path: string): void {
  const parts = path.split(/[?#]/, 1)[0]!.split("/").map((part) => part.replace(/%2e/gi, "."));
  if (!path.startsWith("/") || path.includes("\\") || parts.includes(".") || parts.includes("..")) throw new Error("That path is not allowed");
}

/**
 * Calls one Sprites connector. `baseUrl` is the connector's gateway URL,
 * like http://sprite.internal/v1/gateway/github/conn_abc. The gateway adds the credential.
 */
export function gateway(name: string, baseUrl: string, doFetch: Fetch = fetch) {
  const base = baseUrl.replace(/\/+$/, "");
  return async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    assertPlainPath(path);
    const response = await doFetch(base + path, {
      method,
      headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    if (!response.ok) {
      const message = `${name} ${method} ${path.split("?")[0]} failed (${response.status}): ${text.slice(0, 200)}`;
      if (response.status === 404) throw new NotFoundError(message);
      if (response.status === 409) {
        // Conflict messages are shown on the page, so keep the raw reply in the log.
        console.error(message);
        throw new ConflictError("That changed since I last looked, so I left it alone.");
      }
      throw new GatewayError(response.status, message);
    }
    return (text ? JSON.parse(text) : undefined) as T;
  };
}
