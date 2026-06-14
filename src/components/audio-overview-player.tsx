"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PodcastScript, PodcastSegment } from "@/types/domain";

const CITE_RE = /\s*\[\[cite:[^\]]+\]\]/g;

function cleanText(text: string) {
  return text.replace(CITE_RE, "").replace(/\s+/g, " ").trim();
}

function isHostB(segment: PodcastSegment) {
  return /\bhost\s*b\b/i.test(segment.speaker);
}

/**
 * Audio Overview plays a two-host podcast script. When server TTS is configured,
 * each Host A / Host B turn is fetched as its own mp3 and played sequentially.
 * In free mode the API returns 204, so the player falls back to browser voices.
 */
export function AudioOverviewPlayer({ script }: { script: PodcastScript }) {
  const segments = useMemo(
    () => (Array.isArray(script.segments) ? script.segments.filter((s) => s?.text?.trim()) : []),
    [script.segments]
  );
  const speakers = useMemo(() => Array.from(new Set(segments.map((s) => s.speaker))), [segments]);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [error, setError] = useState("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const urlsRef = useRef<Map<number, string>>(new Map());
  const idxRef = useRef(0);
  const stoppedRef = useRef(true);
  const browserOnlyRef = useRef(false);

  useEffect(() => {
    function loadVoices() {
      voicesRef.current = typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : [];
    }

    loadVoices();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      stoppedRef.current = true;
      abortRef.current?.abort();
      if (audioRef.current) audioRef.current.pause();
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current.clear();
    };
  }, []);

  function finishPlayback() {
    setPlaying(false);
    setBuffering(false);
    setActiveIdx(-1);
    stoppedRef.current = true;
  }

  function advance() {
    idxRef.current += 1;
    void playNext();
  }

  function pickBrowserVoice(segment: PodcastSegment): SpeechSynthesisVoice | undefined {
    const voices = voicesRef.current;
    if (voices.length === 0) return undefined;
    const english = voices.filter((v) => v.lang.startsWith("en"));
    const pool = english.length > 0 ? english : voices;
    const speakerIdx = isHostB(segment) ? 1 : Math.max(0, speakers.indexOf(segment.speaker));
    return pool[speakerIdx % pool.length];
  }

  function speakInBrowser(segment: PodcastSegment, text: string) {
    if (typeof speechSynthesis === "undefined") {
      advance();
      return;
    }

    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickBrowserVoice(segment);
    if (voice) utter.voice = voice;
    utter.rate = 1.02;
    utter.pitch = isHostB(segment) ? 1.08 : 0.92;
    utter.onend = () => {
      if (!stoppedRef.current) advance();
    };
    utter.onerror = () => {
      if (!stoppedRef.current) advance();
    };
    speechSynthesis.speak(utter);
  }

  async function fetchSegmentAudio(i: number, segment: PodcastSegment, text: string) {
    const cached = urlsRef.current.get(i);
    if (cached) return cached;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBuffering(true);

    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speaker: segment.speaker }),
        signal: controller.signal,
      });

      if (res.status === 204) return null;
      if (!res.ok) {
        let message = "Voice request failed.";
        try {
          const json = await res.json();
          if (json?.error) message = json.error;
        } catch {
          /* keep default message */
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      urlsRef.current.set(i, url);
      return url;
    } finally {
      if (!stoppedRef.current) setBuffering(false);
    }
  }

  function playAudioUrl(url: string, segment: PodcastSegment, text: string) {
    const audio = audioRef.current;
    if (!audio) {
      speakInBrowser(segment, text);
      return;
    }

    audio.onended = () => {
      if (!stoppedRef.current) advance();
    };
    audio.onerror = () => {
      if (stoppedRef.current) return;
      browserOnlyRef.current = true;
      setError("Provider voice unavailable. Using browser voice for this session.");
      speakInBrowser(segment, text);
    };
    audio.src = url;
    audio.play().catch(() => {
      if (stoppedRef.current) return;
      browserOnlyRef.current = true;
      setError("Provider voice unavailable. Using browser voice for this session.");
      speakInBrowser(segment, text);
    });
  }

  async function playNext() {
    if (stoppedRef.current || idxRef.current >= segments.length) {
      finishPlayback();
      return;
    }

    const i = idxRef.current;
    const segment = segments[i];
    const text = cleanText(segment.text);
    setActiveIdx(i);

    if (!text) {
      advance();
      return;
    }

    if (!browserOnlyRef.current) {
      try {
        const url = await fetchSegmentAudio(i, segment, text);
        if (stoppedRef.current) return;
        if (url) {
          playAudioUrl(url, segment, text);
          return;
        }
        browserOnlyRef.current = true;
      } catch (e: unknown) {
        if (stoppedRef.current) return;
        browserOnlyRef.current = true;
        setError(e instanceof Error ? e.message : "Provider voice unavailable. Using browser voice for this session.");
      }
    }

    speakInBrowser(segment, text);
  }

  function play() {
    if (segments.length === 0) return;
    stoppedRef.current = false;
    setPlaying(true);
    setError("");
    if (idxRef.current >= segments.length) idxRef.current = 0;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    void playNext();
  }

  function pause() {
    stoppedRef.current = true;
    abortRef.current?.abort();
    if (audioRef.current) audioRef.current.pause();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setPlaying(false);
    setBuffering(false);
  }

  function restart() {
    pause();
    idxRef.current = 0;
    setActiveIdx(-1);
    window.setTimeout(play, 50);
  }

  return (
    <div className="bn-polaroid bn-holo-edge p-5">
      <audio ref={audioRef} preload="none" />

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="bn-sys">Audio Overview</p>
          <h3 className="bn-book-text text-xl">{script.title}</h3>
        </div>
        <div className="flex shrink-0 gap-2">
          {!playing ? (
            <button
              onClick={play}
              disabled={segments.length === 0}
              className="rounded-chip px-4 py-2 font-display font-medium text-ink disabled:opacity-40"
              style={{ background: "var(--bn-prism)" }}
            >
              Play
            </button>
          ) : (
            <button onClick={pause} className="bn-sys rounded-chip border border-hairline px-4 py-2">
              Pause
            </button>
          )}
          <button onClick={restart} className="bn-sys rounded-chip border border-hairline px-4 py-2">
            Restart
          </button>
        </div>
      </div>

      <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
        {segments.map((seg, i) => (
          <div
            key={`${seg.speaker}-${i}`}
            className="rounded-chip p-3 transition-colors"
            style={{
              background: i === activeIdx ? "var(--bn-frame)" : "transparent",
              boxShadow: i === activeIdx ? "var(--bn-glow)" : "none",
            }}
          >
            <p className="bn-sys mb-1" style={{ color: "var(--bn-accent-2)" }}>{seg.speaker}</p>
            <p className="bn-book-text">{cleanText(seg.text)}</p>
          </div>
        ))}
      </div>

      <p className="bn-sys mt-3" style={{ color: "var(--bn-ink-3)" }}>
        {buffering
          ? "Preparing voice..."
          : activeIdx >= 0
            ? `Turn ${activeIdx + 1} of ${segments.length}`
            : `${segments.length} turns ready`}
      </p>
      {error && <p className="bn-sys mt-2" style={{ color: "var(--bn-alert)" }}>{error}</p>}
    </div>
  );
}
