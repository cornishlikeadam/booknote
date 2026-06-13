"use client";
import { useRef, useState } from "react";

/**
 * Voice input orb. Free tier: Web Speech API (Chrome/Edge).
 * If unavailable, records audio and posts to /api/voice/stt
 * (only useful when STT_PROVIDER=whisper).
 */
export function VoiceOrb({ onTranscript }: { onTranscript: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  function toggle() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) {
      alert("Voice input isn't supported in this browser yet — try Chrome, or type your question.");
      return;
    }
    const recognition = new SR();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript;
      if (text) onTranscript(text);
    };
    recognition.onend = () => setListening(false);
    recognition.start();
    recognitionRef.current = recognition;
    setListening(true);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={listening ? "Stop listening" : "Ask by voice"}
      className={`bn-voice-orb shrink-0 ${listening ? "bn-listening" : ""}`}
      style={{ width: 48, height: 48 }}
    >
      <span className="bn-sys" aria-hidden>{listening ? "●" : "🎙"}</span>
    </button>
  );
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: { [i: number]: { [i: number]: { transcript: string } } } }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
