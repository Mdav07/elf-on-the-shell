import { CONNECTOR_NAMES, ConfigError, readConfig, type ConnectorName, type Env } from "./config.ts";
import type { Connectors } from "./types.ts";

export { ConfigError } from "./config.ts";

export interface ConnectorOptions {
  /** Ready-made clients, used in place of the built-in ones. */
  clients?: Partial<Connectors>;
  /** Sample-data versions, used only for the names listed in SAMPLE_CONNECTORS. */
  samples?: Partial<Connectors>;
}

const LABELS: Record<ConnectorName, string> = {
  calendar: "Google Calendar", sheets: "Google Sheets", tasks: "Google Tasks", evidence: "Gmail and Drive search",
  mail: "Gmail sending", github: "GitHub", discord: "Discord", model: "Claude", testRunner: "The test runner",
};

/** Thrown when something uses a connector that has no account behind it. */
export class NotSetUpError extends Error {
  constructor(readonly connector: ConnectorName) { super(`${LABELS[connector]} isn't set up yet`); }
}

/**
 * Throws ConfigError for malformed settings. A connector that is only missing still lets the rest work,
 * and rejects with NotSetUpError when used. Sample data is never a silent fallback: it must be asked for by name.
 */
export function createConnectors(env: Env = process.env, { clients = {}, samples = {} }: ConnectorOptions = {}): Connectors {
  const config = readConfig(env);
  const missing = config.samples.filter((name) => !samples[name]);
  if (missing.length) throw new ConfigError([`SAMPLE_CONNECTORS asks for ${missing.join(", ")}, but there is no sample version`]);

  const available: Partial<Connectors> = { ...clients };
  for (const name of config.samples) Object.assign(available, { [name]: samples[name] });
  return Object.fromEntries(CONNECTOR_NAMES.map((name) => [name, available[name] ?? notSetUp(name)])) as unknown as Connectors;
}

function notSetUp(name: ConnectorName): object {
  return new Proxy({}, {
    // `then` must stay undefined, or awaiting the connector itself would look like a promise.
    get: (_target, method) => (typeof method === "symbol" || method === "then" ? undefined : async () => { throw new NotSetUpError(name); }),
  });
}
