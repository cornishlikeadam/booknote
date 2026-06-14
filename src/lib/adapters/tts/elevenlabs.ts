import type { TTSAdapter, TTSOptions } from "./index";

function isHostB(speaker?: string) {
  return /\bhost\s*b\b/i.test(speaker ?? "");
}

function pickVoiceId(options?: TTSOptions) {
  if (options?.voice) return options.voice;
  const hostVoice = isHostB(options?.speaker)
    ? process.env.ELEVENLABS_HOST_B_VOICE_ID || process.env.ELEVENLABS_FEMALE_VOICE_ID
    : process.env.ELEVENLABS_HOST_A_VOICE_ID || process.env.ELEVENLABS_MALE_VOICE_ID;
  return hostVoice || process.env.ELEVENLABS_VOICE_ID;
}

export const elevenLabsTTS: TTSAdapter = {
  async speak(text, options) {
    const voiceId = pickVoiceId(options);
    if (!process.env.ELEVENLABS_API_KEY) throw new Error("ELEVENLABS_API_KEY is not configured.");
    if (!voiceId) throw new Error("ElevenLabs voice id is not configured.");

    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
      }
    );
    if (!res.ok) throw new Error(`ElevenLabs TTS failed: ${res.status}`);
    return res.arrayBuffer();
  },
};
