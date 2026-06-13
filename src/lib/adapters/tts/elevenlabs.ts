import type { TTSAdapter } from "./index";

export const elevenLabsTTS: TTSAdapter = {
  async speak(text) {
    const voiceId = process.env.ELEVENLABS_VOICE_ID!;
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
