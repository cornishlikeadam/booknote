import OpenAI from "openai";
import type { SpeechCreateParams } from "openai/resources/audio/speech";
import type { TTSAdapter, TTSOptions } from "./index";

const client = () => new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

function isHostB(speaker?: string) {
  return /\bhost\s*b\b/i.test(speaker ?? "");
}

function pickVoice(options?: TTSOptions) {
  if (options?.voice) return options.voice;
  return isHostB(options?.speaker)
    ? process.env.OPENAI_TTS_HOST_B_VOICE || process.env.OPENAI_TTS_FEMALE_VOICE || "nova"
    : process.env.OPENAI_TTS_HOST_A_VOICE || process.env.OPENAI_TTS_MALE_VOICE || "onyx";
}

function voiceInstructions(options?: TTSOptions) {
  if (isHostB(options?.speaker)) {
    return "Read as Host B, a warm female podcast cohost. Sound curious, bright, and conversational. Do not read citation markers aloud.";
  }
  return "Read as Host A, a grounded male podcast host. Sound confident, measured, and conversational. Do not read citation markers aloud.";
}

export const openAITTS: TTSAdapter = {
  async speak(text, options) {
    if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured.");

    const model = process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts";
    const body: SpeechCreateParams = {
      model,
      voice: pickVoice(options),
      input: text,
      response_format: "mp3",
    };

    if (model === "gpt-4o-mini-tts") {
      body.instructions = voiceInstructions(options);
    }

    const audio = await client().audio.speech.create(body);
    return audio.arrayBuffer();
  },
};
