/**
 * TTS PROVIDER ADAPTER
 * "none" (default, free): the client falls back to the browser's
 *   speechSynthesis API — zero cost, decent quality, works offline.
 * "elevenlabs": premium narration. Gate behind the Pro plan.
 */
export interface TTSAdapter {
  /** Returns audio bytes (mp3) or null when the client should self-voice. */
  speak(text: string): Promise<ArrayBuffer | null>;
}

import { elevenLabsTTS } from "./elevenlabs";

const noneTTS: TTSAdapter = { speak: async () => null };

export function getTTS(): TTSAdapter {
  switch (process.env.TTS_PROVIDER ?? "none") {
    case "elevenlabs":
      return elevenLabsTTS;
    default:
      return noneTTS;
  }
}
