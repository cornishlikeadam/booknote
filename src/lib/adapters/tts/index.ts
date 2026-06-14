/**
 * TTS PROVIDER ADAPTER
 * "none" (default, free): the client falls back to the browser's
 *   speechSynthesis API — zero cost, decent quality, works offline.
 * "elevenlabs" / "openai": premium narration. Gate behind the Pro plan.
 */
export type TTSSpeaker = "Host A" | "Host B" | string;

export interface TTSOptions {
  /** Podcast speaker label. Host A maps to the lower/male voice by default; Host B to the brighter/female voice. */
  speaker?: TTSSpeaker;
  /** Optional provider-native voice override. ElevenLabs expects a voice id; OpenAI expects a voice name. */
  voice?: string;
}

export interface TTSAdapter {
  /** Returns audio bytes (mp3) or null when the client should self-voice. */
  speak(text: string, options?: TTSOptions): Promise<ArrayBuffer | null>;
}

import { elevenLabsTTS } from "./elevenlabs";
import { openAITTS } from "./openai";

const noneTTS: TTSAdapter = { speak: async () => null };

export function getTTS(): TTSAdapter {
  switch (process.env.TTS_PROVIDER ?? "none") {
    case "elevenlabs":
      return elevenLabsTTS;
    case "openai":
      return openAITTS;
    default:
      return noneTTS;
  }
}
