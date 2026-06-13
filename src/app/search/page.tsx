"use client";
import { useState } from "react";
import Link from "next/link";

type Passage = { chunk_id: string; content: string; page: number | null; score: number };
type Group = { document_id: string; title: string; passages: Passage[] };

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Group[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const json = await res.json();
      setResults(json.results ?? []);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <Link href="/library" className="bn-sys">← library</Link>
      <h1 className="bn-book-text mt-3 text-4xl">Search by meaning</h1>
      <p className="mt-2 text-graphite">
        Describe an idea — we match concepts across your whole library, not just words.
      </p>

      <form onSubmit={run} className="mt-6 flex gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='e.g. "arguments about persuasion through scarcity"'
          className="bn-holo-edge flex-1 rounded-chip border border-hairline bg-card px-4 py-3 outline-none"
        />
        <button
          disabled={busy}
          className="rounded-chip px-6 py-3 font-display font-semibold text-ink disabled:opacity-40"
          style={{ background: "var(--bn-prism)" }}
        >
          {busy ? "searching…" : "Search"}
        </button>
      </form>

      <div className="mt-10 space-y-8">
        {results?.length === 0 && (
          <p className="bn-sys">No passages matched. Try rephrasing the idea, or upload more sources.</p>
        )}
        {results?.map((g) => (
          <section key={g.document_id} className="bn-polaroid p-5 pb-0">
            <Link href={`/reader/${g.document_id}`} className="bn-book-text text-xl underline-offset-4 hover:underline">
              {g.title}
            </Link>
            <div className="mt-3 space-y-4">
              {g.passages.map((p) => (
                <blockquote key={p.chunk_id} className="border-l-2 pl-4" style={{ borderColor: "var(--bn-accent-2)" }}>
                  <p className="bn-book-text text-sm">{p.content.slice(0, 360)}…</p>
                  <p className="bn-sys mt-1">{p.page ? `p. ${p.page} · ` : ""}match {(p.score * 100).toFixed(1)}</p>
                </blockquote>
              ))}
            </div>
            <div className="bn-caption mt-4">{g.passages.length} matching passages</div>
          </section>
        ))}
      </div>
    </main>
  );
}
