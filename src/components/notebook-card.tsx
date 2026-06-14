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
  is_public?: boolean;
};

/** A notebook: same Polaroid frame as a document, but it's a workspace, not a single source. */
export function NotebookCard({ notebook }: { notebook: NotebookCardData }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [isPublic, setIsPublic] = useState(notebook.is_public ?? false);

  async function remove(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(`Delete notebook "${notebook.title}"? This won't delete your sources.`)) return;
    setBusy(true);
    await fetch(`/api/notebooks/${notebook.id}`, { method: "DELETE" });
    router.refresh();
  }

  async function togglePublic(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const nextVal = !isPublic;
    setIsPublic(nextVal);

    try {
      const res = await fetch("/api/social/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: "notebook", targetId: notebook.id, isPublic: nextVal }),
      });

      if (!res.ok) throw new Error("Share update failed");
    } catch (error) {
      console.error(error);
      setIsPublic(!nextVal);
    }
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
        <div className="flex gap-2 items-center" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={togglePublic}
            className="text-[10px] px-2 py-0.5 rounded border border-hairline hover:bg-ink hover:text-canvas transition-colors"
            style={{
              borderColor: isPublic ? "var(--bn-prism)" : "var(--bn-hairline)",
              color: isPublic ? "var(--bn-accent-2)" : "inherit"
            }}
          >
            {isPublic ? "public" : "private"}
          </button>
          <button
            onClick={remove}
            disabled={busy}
            className="opacity-0 transition-opacity group-hover:opacity-100 hover:underline"
            style={{ color: "var(--bn-alert)" }}
          >
            delete
          </button>
        </div>
      </div>
    </Link>
  );
}
