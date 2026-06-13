import OpenAI from "openai";
import type { STTAdapter } from "./index";

export const whisperSTT: STTAdapter = {
  async transcribe(audio, mimeType) {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });
    const file = new File([new Uint8Array(audio)], "audio.webm", { type: mimeType });
    const res = await client.audio.transcriptions.create({
      model: "whisper-1",
      file,
    });
    return res.text;
  },
};
