import { GatewayError, type Fetch } from "./gateway.ts";
import type { VoiceClient } from "./types.ts";

const MODEL = "aura-2-aries-en";
const MAX_BYTES = 5_000_000;

/** Turns text into an MP3 through the Sprites gateway, which adds the key. */
export function createVoice({ baseUrl, model = MODEL, fetch: doFetch = fetch }: { baseUrl: string; model?: string | undefined; fetch?: Fetch }): VoiceClient {
  const url = `${baseUrl.replace(/\/+$/, "")}/v1/speak?model=${encodeURIComponent(model)}&encoding=mp3`;
  return {
    async speak(text) {
      const response = await doFetch(url, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) throw new GatewayError(response.status, `Deepgram failed (${response.status}): ${(await response.text()).slice(0, 200)}`);
      const type = response.headers.get("content-type") ?? "";
      const audio = new Uint8Array(await response.arrayBuffer());
      if (!type.startsWith("audio/") || audio.length === 0 || audio.length > MAX_BYTES) throw new Error(`Deepgram sent no usable audio (${type}, ${audio.length} bytes)`);
      return audio;
    },
  };
}
