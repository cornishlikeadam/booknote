"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type NotebookCardData = {
  id: string;
  title: string;
  description: string | null;
  source_count: number;
  created_at: string;
};

/** A notebook: same Polaroid frame as a document, but it's a workspace, not a single source. */
export function NotebookCard({ notebook }: { notebook: NotebookCardData }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(`Delete notebook "${notebook.title}"? This won't delete your sources.`)) return;
    setBusy(true);
    await fetch(`/api/notebooks/${notebook.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <Link href={`/notebooks/${notebook.id}`} className="bn-polaroid bn-holo-edge group block">
      <div
        className="flex h-36 flex-col justify-between rounded-[12px] p-4"
        style={{ background: "var(--bn-prism)" }}
      >
        <span className="bn-sys" style={{ color: "rgba(20,20,20,0.65)" }}>notebook</span>
        <span className="bn-book-text text-lg leading-snug line-clamp-3" style={{ color: "#141414" }}>
          {notebook.title}
        </span>
      </div>

      <div className="bn-caption flex items-center justify-between">
        <span>{notebook.source_count} source{notebook.source_count === 1 ? "" : "s"}</span>
        <button
          onClick={remove}
          disabled={busy}
          className="opacity-0 transition-opacity group-hover:opacity-100 hover:underline"
          style={{ color: "var(--bn-alert)" }}
        >
          delete
        </button>
      </div>
    </Link>
  );
}
