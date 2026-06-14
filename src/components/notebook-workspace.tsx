"use client";
import { useState } from "react";
import Link from "next/link";
import { ChatPanel } from "./chat-panel";
import { StudioOutputView } from "./studio-output-view";
import type { NotebookSourceWithDoc, Output } from "@/types/domain";

type AvailableDoc = { id: string; title: string; status: string };

const STUDIO_KINDS: { kind: string; label: string; hint: string }[] = [
  { kind: "podcast", label: "Audio Overview", hint: "two-host discussion of your sources" },
  { kind: "mindmap", label: "Mind Map", hint: "visual map of key concepts" },
  { kind: "study_guide", label: "Study Guide", hint: "sections, glossary, discussion questions" },
  { kind: "faq", label: "FAQ", hint: "common questions, answered" },
  { kind: "quiz", label: "Quiz", hint: "test yourself, with explanations" },
  { kind: "briefing", label: "Briefing Memo", hint: "executive-style overview" },
];

const KIND_LABELS: Record<string, string> = Object.fromEntries(STUDIO_KINDS.map((k) => [k.kind, k.label]));

export function NotebookWorkspace({
  notebookId,
  initialSources,
  initialOutputs,
  initialAvailable,
}: {
  notebookId: string;
  initialSources: NotebookSourceWithDoc[];
  initialOutputs: Output[];
  initialAvailable: AvailableDoc[];
}) {
  const [sources, setSources] = useState(initialSources);
  const [available, setAvailable] = useState(initialAvailable);
  const [outputs, setOutputs] = useState(initialOutputs);
  const [addingId, setAddingId] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [busyKind, setBusyKind] = useState<string | null>(null);
  const [view, setView] = useState<"chat" | "output">("chat");
  const [activeOutput, setActiveOutput] = useState<Output | null>(initialOutputs[0] ?? null);
  const [error, setError] = useState("");

  async function addSource() {
    if (!addingId || addBusy) return;
    setAddBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/notebooks/${notebookId}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: addingId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      if (json.source) setSources((s) => [...s, json.source]);
      setAvailable((a) => a.filter((d) => d.id !== addingId));
      setAddingId("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not add source.");
    } finally {
      setAddBusy(false);
    }
  }

  async function removeSource(documentId: string) {
    const removed = sources.find((s) => s.document_id === documentId);
    setSources((s) => s.filter((x) => x.document_id !== documentId));
    if (removed) {
      setAvailable((a) => [{ id: removed.document.id, title: removed.document.title, status: removed.document.status }, ...a]);
    }
    await fetch(`/api/notebooks/${notebookId}/sources`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId }),
    });
  }

  async function generate(kind: string) {
    if (busyKind || sources.length === 0) return;
    setBusyKind(kind);
    setError("");
    try {
      const res = await fetch(`/api/notebooks/${notebookId}/outputs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setOutputs((o) => [json.output, ...o]);
      setActiveOutput(json.output);
      setView("output");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Generation failed.");
    } finally {
      setBusyKind(null);
    }
  }

  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[260px_1fr_300px]">
      {/* Sources */}
      <aside className="bn-polaroid flex max-h-[80vh] flex-col gap-2 overflow-y-auto p-4">
        <p className="bn-sys">Sources · {sources.length}</p>
        {sources.length === 0 && (
          <p className="text-sm text-graphite">Add documents from your library to ground this notebook.</p>
        )}
        {sources.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-2 rounded-chip border border-hairline px-3 py-2">
            <Link href={`/reader/${s.document.id}`} className="truncate font-display text-sm hover:underline">
              {s.document.title}
            </Link>
            <button
              onClick={() => removeSource(s.document_id)}
              className="bn-sys shrink-0"
              style={{ color: "var(--bn-ink-3)" }}
              title="Remove source"
            >
              ✕
            </button>
          </div>
        ))}

        <div className="mt-auto flex flex-col gap-2 border-t border-hairline pt-3">
          {available.length > 0 ? (
            <>
              <select
                value={addingId}
                onChange={(e) => setAddingId(e.target.value)}
                className="rounded-chip border border-hairline bg-card px-2 py-2 text-sm outline-none focus:shadow-halo"
              >
                <option value="">Add from library…</option>
                {available.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
              <button
                onClick={addSource}
                disabled={!addingId || addBusy}
                className="bn-sys rounded-chip border border-hairline px-3 py-2 disabled:opacity-40"
              >
                {addBusy ? "Adding…" : "Add source"}
              </button>
            </>
          ) : (
            <p className="bn-sys" style={{ color: "var(--bn-ink-3)" }}>
              {sources.length === 0 ? "Your library is empty — upload a document first." : "Every document in your library is already a source."}
            </p>
          )}
        </div>
      </aside>

      {/* Chat / Studio output */}
      <section className="bn-polaroid flex min-h-0 flex-col overflow-hidden p-4">
        <div className="mb-3 flex gap-2 border-b border-hairline pb-3">
          <button
            onClick={() => setView("chat")}
            className="bn-sys rounded-chip border px-3 py-1.5"
            style={{ borderColor: view === "chat" ? "var(--bn-accent-2)" : "var(--bn-hairline)" }}
          >
            Chat
          </button>
          <button
            onClick={() => setView("output")}
            disabled={!activeOutput}
            className="bn-sys rounded-chip border px-3 py-1.5 disabled:opacity-40"
            style={{ borderColor: view === "output" ? "var(--bn-accent-2)" : "var(--bn-hairline)" }}
          >
            Studio output{activeOutput ? ` · ${KIND_LABELS[activeOutput.kind] ?? activeOutput.kind}` : ""}
          </button>
        </div>

        {view === "chat" ? (
          <ChatPanel notebookId={notebookId} />
        ) : activeOutput ? (
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <StudioOutputView kind={activeOutput.kind} content={activeOutput.content} />
          </div>
        ) : (
          <p className="bn-sys pt-8 text-center">Generate something in Studio to see it here.</p>
        )}
      </section>

      {/* Studio */}
      <aside className="bn-polaroid flex max-h-[80vh] flex-col gap-2 overflow-y-auto p-4">
        <p className="bn-sys">Studio</p>
        <p className="text-sm text-graphite">
          {sources.length === 0 ? "Add a source to generate Studio outputs." : "Generate from this notebook's sources."}
        </p>
        <div className="flex flex-col gap-2">
          {STUDIO_KINDS.map((k) => (
            <button
              key={k.kind}
              onClick={() => generate(k.kind)}
              disabled={!!busyKind || sources.length === 0}
              className="rounded-chip border border-hairline px-3 py-2 text-left transition-colors hover:shadow-halo disabled:opacity-40"
            >
              <span className="font-display font-medium">{busyKind === k.kind ? `Generating ${k.label}…` : k.label}</span>
              <span className="bn-sys block" style={{ color: "var(--bn-ink-3)" }}>{k.hint}</span>
            </button>
          ))}
        </div>

        {error && <p className="bn-sys" style={{ color: "var(--bn-alert)" }}>{error}</p>}

        {outputs.length > 0 && (
          <div className="mt-2 border-t border-hairline pt-3">
            <p className="bn-sys mb-2">History</p>
            <div className="flex flex-col gap-1">
              {outputs.map((o) => (
                <button
                  key={o.id}
                  onClick={() => { setActiveOutput(o); setView("output"); }}
                  className="bn-sys rounded-chip px-2 py-1 text-left"
                  style={{
                    background: activeOutput?.id === o.id && view === "output" ? "var(--bn-frame)" : "transparent",
                  }}
                >
                  {KIND_LABELS[o.kind] ?? o.kind} · {new Date(o.created_at).toLocaleDateString()}
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
