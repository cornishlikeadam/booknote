"use client";
import { useEffect, useRef, useState } from "react";
import type { PodcastScript } from "@/types/domain";

const CITE_RE = /\s*\[\[cite:[^\]]+\]\]/g;

/**
 * "Audio Overview" — a two-host podcast script, played back in the
 * browser with alternating synthetic voices (BOOK.NOTE's take on
 * NotebookLM's Audio Overview, with no server-side TTS required).
 */
export function AudioOverviewPlayer({ script }: { script: PodcastScript }) {
  const [playing, setPlaying] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const idxRef = useRef(0);
  const stoppedRef = useRef(true);

  const speakers = Array.from(new Set(script.segments.map((s) => s.speaker)));

  useEffect(() => {
    function loadVoices() {
      voicesRef.current = typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : [];
    }
    loadVoices();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      stoppedRef.current = true;
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, []);

  function pickVoice(speaker: string): SpeechSynthesisVoice | undefined {
    const voices = voicesRef.current;
    if (voices.length === 0) return undefined;
    const english = voices.filter((v) => v.lang.startsWith("en"));
    const pool = english.length > 0 ? english : voices;
    const speakerIdx = speakers.indexOf(speaker);
    return pool[speakerIdx % pool.length];
  }

  function speakNext() {
    if (stoppedRef.current || idxRef.current >= script.segments.length) {
      setPlaying(false);
      setActiveIdx(-1);
      stoppedRef.current = true;
      return;
    }
    const i = idxRef.current;
    const seg = script.segments[i];
    setActiveIdx(i);
    const utter = new SpeechSynthesisUtterance(seg.text.replace(CITE_RE, ""));
    const voice = pickVoice(seg.speaker);
    if (voice) utter.voice = voice;
    utter.rate = 1.02;
    utter.pitch = speakers.indexOf(seg.speaker) % 2 === 0 ? 1.05 : 0.92;
    utter.onend = () => {
      if (stoppedRef.current) return;
      idxRef.current += 1;
      speakNext();
    };
    speechSynthesis.speak(utter);
  }

  function play() {
    if (typeof speechSynthesis === "undefined") return;
    stoppedRef.current = false;
    setPlaying(true);
    if (idxRef.current >= script.segments.length) idxRef.current = 0;
    speechSynthesis.cancel();
    speakNext();
  }

  function pause() {
    stoppedRef.current = true;
    speechSynthesis.cancel();
    setPlaying(false);
  }

  function restart() {
    stoppedRef.current = true;
    speechSynthesis.cancel();
    idxRef.current = 0;
    setActiveIdx(-1);
    setTimeout(play, 50);
  }

  return (
    <div className="bn-polaroid bn-holo-edge p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="bn-sys">Audio Overview</p>
          <h3 className="bn-book-text text-xl">{script.title}</h3>
        </div>
        <div className="flex shrink-0 gap-2">
          {!playing ? (
            <button
              onClick={play}
              className="rounded-chip px-4 py-2 font-display font-medium text-ink"
              style={{ background: "var(--bn-prism)" }}
            >
              ▶ Play
            </button>
          ) : (
            <button onClick={pause} className="bn-sys rounded-chip border border-hairline px-4 py-2">
              ⏸ Pause
            </button>
          )}
          <button onClick={restart} className="bn-sys rounded-chip border border-hairline px-4 py-2">
            ↺ Restart
          </button>
        </div>
      </div>

      <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
        {script.segments.map((seg, i) => (
          <div
            key={i}
            className="rounded-chip p-3 transition-colors"
            style={{
              background: i === activeIdx ? "var(--bn-frame)" : "transparent",
              boxShadow: i === activeIdx ? "var(--bn-glow)" : "none",
            }}
          >
            <p className="bn-sys mb-1" style={{ color: "var(--bn-accent-2)" }}>{seg.speaker}</p>
            <p className="bn-book-text">{seg.text.replace(CITE_RE, "")}</p>
          </div>
        ))}
      </div>
      <p className="bn-sys mt-3" style={{ color: "var(--bn-ink-3)" }}>
        Played aloud using your browser's voices — two alternating tones, one per host.
      </p>
    </div>
  );
}
