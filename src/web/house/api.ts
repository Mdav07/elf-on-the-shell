import type { Api } from "../../shared/api.ts";
import type { ActionKind, InviteRules, HouseState } from "../../shared/types.ts";

/** The message is written for people and safe to show. */
export class HouseError extends Error {
  /** The HTTP status, or 0 when no answer came back. */
  readonly status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

const OFFLINE = "I can't reach the house right now. Please try again in a moment.";

async function request<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, body === undefined
      ? { cache: "no-store" }
      : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new HouseError(OFFLINE);
  }
  // A proxy or a waking server can answer with something that isn't JSON.
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || data === null) throw new HouseError(data?.error ?? OFFLINE, response.status);
  return data;
}

export const api = {
  house: () => request<HouseState>("/api/house"),
  makeNight: () => request<Api["POST /api/night"]["response"]>("/api/night", {}),
  interpretRules: (text: string) => request<InviteRules>("/api/rules/interpret", { text }),
  finishOnboarding: (choices: Api["POST /api/onboarding"]["body"]) => request<HouseState>("/api/onboarding", choices),
  answer: (id: string, approve: boolean) => request<HouseState>(`/api/questions/${encodeURIComponent(id)}`, { approve }),
  forget: (kind: ActionKind) => request<HouseState>("/api/learned/forget", { kind }),
  undo: (id: string) => request<HouseState>(`/api/actions/${encodeURIComponent(id)}/undo`, {}),
};
