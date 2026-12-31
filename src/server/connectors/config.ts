/** Settings only: IDs and allow-lists. Credentials stay in the gateway and never appear here. */
export const CONNECTOR_NAMES = ["calendar", "sheets", "tasks", "evidence", "mail", "github", "discord", "model", "testRunner"] as const;
export type ConnectorName = (typeof CONNECTOR_NAMES)[number];

export interface ConnectorConfig {
  /** Null until Google Workspace is connected. */
  google: { provider: string; connectionId: string; calendarId: string; taskListId: string } | null;
  mail: {
    /** On unless DEMO_MODE=false. In demo mode only listed recipients can get mail, and an empty list means nobody. */
    demoMode: boolean;
    allowedRecipients: string[];
  };
  /** The only repo that may be read, changed or tested, as owner/name. */
  repo: string | null;
  /** Connectors that use sample data instead of a real account. */
  samples: ConnectorName[];
}

export type Env = Record<string, string | undefined>;

export class ConfigError extends Error {
  constructor(readonly problems: string[]) { super(`Connector settings need fixing:\n- ${problems.join("\n- ")}`); }
}

const ID = /^[A-Za-z0-9_-]+$/;
const REPO = /^[A-Za-z0-9-]+\/(?!\.{1,2}$)[A-Za-z0-9._-]+$/;
const EMAIL = /^[^\s@<>,;:"]+@[^\s@<>,;:"]+$/;

/** Reports every malformed setting at once. A missing connector is not an error here: it fails, by name, when used. */
export function readConfig(env: Env): ConnectorConfig {
  const problems: string[] = [];
  const text = (key: string) => env[key]?.trim() || undefined;
  const list = (key: string) => (text(key) ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const matching = (key: string, pattern: RegExp, shape: string) => {
    const value = text(key);
    if (value && !pattern.test(value)) problems.push(`${key} must be ${shape}`);
    return value;
  };

  const provider = matching("GOOGLE_PROVIDER", ID, "the provider name from the gateway address");
  const connectionId = matching("GOOGLE_CONNECTION_ID", ID, "a connection ID, not a web address or a key");
  if (Boolean(provider) !== Boolean(connectionId)) problems.push("GOOGLE_PROVIDER and GOOGLE_CONNECTION_ID must be set together");

  const repo = matching("GITHUB_REPO", REPO, "owner/name");
  const demoMode = text("DEMO_MODE") ?? "true";
  if (demoMode !== "true" && demoMode !== "false") problems.push("DEMO_MODE must be true or false");

  const allowedRecipients = list("MAIL_ALLOWED_RECIPIENTS").map((address) => address.toLowerCase());
  if (allowedRecipients.some((address) => !EMAIL.test(address))) problems.push("MAIL_ALLOWED_RECIPIENTS must be plain email addresses separated by commas");

  const samples = list("SAMPLE_CONNECTORS");
  const unknown = samples.filter((name) => !isConnectorName(name));
  if (unknown.length) problems.push(`SAMPLE_CONNECTORS has unknown names. Use any of: ${CONNECTOR_NAMES.join(", ")}`);

  if (problems.length) throw new ConfigError(problems);
  return {
    google: provider && connectionId
      ? { provider, connectionId, calendarId: text("GOOGLE_CALENDAR_ID") ?? "primary", taskListId: text("GOOGLE_TASK_LIST_ID") ?? "@default" }
      : null,
    mail: { demoMode: demoMode === "true", allowedRecipients },
    repo: repo ?? null,
    samples: samples.filter(isConnectorName),
  };
}

const isConnectorName = (name: string): name is ConnectorName => (CONNECTOR_NAMES as readonly string[]).includes(name);
