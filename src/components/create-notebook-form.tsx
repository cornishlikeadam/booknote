"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Inline "new notebook" card — mirrors the upload dropzone's affordance. */
export function CreateNotebookForm() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/notebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description: description || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      router.push(`/notebooks/${json.notebook.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not create notebook.");
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="bn-polaroid bn-holo-edge flex min-h-40 flex-col items-center justify-center gap-2 p-8 text-center"
      >
        <p className="font-display text-lg">+ New notebook</p>
        <p className="bn-sys">group sources, chat, and generate Studio outputs</p>
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="bn-polaroid bn-holo-edge flex min-h-40 flex-col gap-3 p-6">
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Notebook title"
        className="rounded-chip border border-hairline bg-card px-3 py-2 font-display outline-none focus:shadow-halo"
      />
      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Description (optional)"
        className="rounded-chip border border-hairline bg-card px-3 py-2 text-sm outline-none focus:shadow-halo"
      />
      {error && <p className="bn-sys" style={{ color: "var(--bn-alert)" }}>{error}</p>}
      <div className="mt-auto flex gap-2">
        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="rounded-chip px-4 py-2 font-display font-medium text-ink disabled:opacity-40"
          style={{ background: "var(--bn-prism)" }}
        >
          {busy ? "Creating…" : "Create"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="bn-sys rounded-chip border border-hairline px-4 py-2"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
