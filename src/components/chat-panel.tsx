"use client";
import { useRef, useState } from "react";
import { CitationSlip, type Citation } from "./citation-slip";
import { VoiceOrb } from "./voice-orb";

type Msg = { role: "user" | "assistant"; content: string; citations?: Citation[] };

const OUTPUT_KINDS = [
  { kind: "summary", label: "Summary" },
  { kind: "study_notes", label: "Study notes" },
  { kind: "action_steps", label: "Actions" },
  { kind: "script", label: "Script" },
  { kind: "flashcards", label: "Flashcards" },
  { kind: "briefing", label: "Briefing" },
];

export function ChatPanel({ documentIds, notebookId }: { documentIds?: string[]; notebookId?: string }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const convoRef = useRef<string | undefined>(undefined);

  async function send(query: string) {
    if (!query.trim() || busy) return;
    setBusy(true);
    setInput("");
    setMessages((m) => [...m, { role: "user", content: query }, { role: "assistant", content: "" }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, documentIds, notebookId, conversationId: convoRef.current }),
      });
      if (!res.ok || !res.body) throw new Error(await res.text());

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const ev of events) {
          if (!ev.startsWith("data: ")) continue;
          const payload = JSON.parse(ev.slice(6));
          setMessages((m) => {
            const next = [...m];
            const last = next[next.length - 1];
            if (payload.delta) last.content += payload.delta;
            if (payload.done) {
              last.content = payload.text;
              last.citations = payload.citations;
              convoRef.current = payload.conversationId;
            }
            if (payload.error) last.content = `⚠ ${payload.error}`;
            return next;
          });
        }
      }
    } catch (e: unknown) {
      setMessages((m) => {
        const next = [...m];
        next[next.length - 1].content = e instanceof Error ? e.message : "Request failed.";
        return next;
      });
    } finally {
      setBusy(false);
    }
  }

  async function speak(text: string) {
    const res = await fetch("/api/voice/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (res.status === 204) {
      // free tier: browser voice
      const u = new SpeechSynthesisUtterance(text.replace(/\[\d+\]/g, ""));
      u.rate = 1.02;
      speechSynthesis.speak(u);
      return;
    }
    if (res.ok) {
      const blob = await res.blob();
      new Audio(URL.createObjectURL(blob)).play();
    }
  }

  async function generateOutput(kind: string) {
    if (!documentIds?.length || busy) return;
    setBusy(true);
    setMessages((m) => [...m, { role: "assistant", content: `Generating ${kind.replace("_", " ")}…` }]);
    try {
      const res = await fetch("/api/outputs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: documentIds[0], kind }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setMessages((m) => {
        const next = [...m];
        next[next.length - 1].content =
          "```json\n" + JSON.stringify(json.output.content, null, 2) + "\n```";
        return next;
      });
    } catch (e: unknown) {
      setMessages((m) => {
        const next = [...m];
        next[next.length - 1].content = e instanceof Error ? e.message : "Generation failed.";
        return next;
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* one-tap output actions */}
      {documentIds?.length === 1 && (
        <div className="flex flex-wrap gap-2 border-b border-hairline pb-3">
          {OUTPUT_KINDS.map((o) => (
            <button
              key={o.kind}
              onClick={() => generateOutput(o.kind)}
              disabled={busy}
              className="bn-sys rounded-chip border border-hairline px-3 py-1.5 hover:shadow-halo disabled:opacity-40"
            >
              {o.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 space-y-5 overflow-y-auto py-4">
        {messages.length === 0 && (
          <p className="bn-sys pt-8 text-center">
            {notebookId
              ? "Ask anything about this notebook's sources — answers stay grounded, with citations."
              : "Ask anything. Answers stay grounded in your documents — with citations."}
          </p>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <p key={i} className="font-display font-medium">{m.content}</p>
          ) : (
            <div key={i} className="bn-book-text whitespace-pre-wrap rounded-polaroid bg-card p-4 shadow-polaroid">
              {m.content || <span className="bn-sys">thinking…</span>}
              {m.citations && m.citations.length > 0 && (
                <span className="mt-3 flex flex-wrap items-center gap-2">
                  {m.citations.map((c) => <CitationSlip key={c.n} c={c} />)}
                  <button
                    onClick={() => speak(m.content)}
                    className="bn-sys underline decoration-dotted underline-offset-4"
                  >
                    read aloud
                  </button>
                </span>
              )}
            </div>
          )
        )}
      </div>

      <form
        className="flex items-center gap-3 border-t border-hairline pt-3"
        onSubmit={(e) => { e.preventDefault(); send(input); }}
      >
        <VoiceOrb onTranscript={(t) => send(t)} />
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask your library a question…"
          className="flex-1 rounded-chip border border-hairline bg-card px-4 py-3 font-display outline-none focus:shadow-halo"
        />
        <button
          disabled={busy || !input.trim()}
          className="rounded-chip px-5 py-3 font-display font-medium text-ink disabled:opacity-40"
          style={{ background: "var(--bn-prism)" }}
        >
          Ask
        </button>
      </form>
    </div>
  );
}
