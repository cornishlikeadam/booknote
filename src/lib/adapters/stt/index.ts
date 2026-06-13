/**
 * STT PROVIDER ADAPTER
 * "browser" (default, free): client uses the Web Speech API; the server
 *   never sees audio. transcribe() is unused in this mode.
 * "whisper": server-side OpenAI Whisper for accuracy + Safari coverage.
 */
export interface STTAdapter {
  transcribe(audio: Buffer, mimeType: string): Promise<string>;
}

import { whisperSTT } from "./whisper";

const browserSTT: STTAdapter = {
  transcribe: async () => {
    throw new Error("STT_PROVIDER=browser — transcription happens client-side.");
  },
};

export function getSTT(): STTAdapter {
  switch (process.env.STT_PROVIDER ?? "browser") {
    case "whisper":
      return whisperSTT;
    default:
      return browserSTT;
  }
}
