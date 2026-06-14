"use client";
import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Drop a file → /api/upload → /api/ingest. While processing,
 * the card wears the holographic scan line instead of a spinner.
 */
export function UploadDropzone() {
  const [state, setState] = useState<"idle" | "uploading" | "processing" | "error">("idle");
  const [message, setMessage] = useState<string>("");
  const [importUrl, setImportUrl] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const handleFile = useCallback(async (file: File) => {
    setState("uploading");
    setMessage(file.name);
    try {
      const form = new FormData();
      form.append("file", file);
      const up = await fetch("/api/upload", { method: "POST", body: form });
      const upJson = await up.json();
      if (!up.ok) throw new Error(upJson.error);

      setState("processing");
      const ing = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: upJson.documentId }),
      });
      const ingJson = await ing.json();
      if (!ing.ok) throw new Error(ingJson.error);

      setState("idle");
      setMessage("");
      router.refresh();
    } catch (e: unknown) {
      setState("error");
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
    }
  }, [router]);

  const handleUrlImport = useCallback(async (url: string) => {
    setState("uploading");
    setMessage("Fetching document...");
    try {
      const up = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const upJson = await up.json();
      if (!up.ok) throw new Error(upJson.error);

      setState("processing");
      const ing = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: upJson.documentId }),
      });
      const ingJson = await ing.json();
      if (!ing.ok) throw new Error(ingJson.error);

      setState("idle");
      setMessage("");
      setImportUrl("");
      router.refresh();
    } catch (e: unknown) {
      setState("error");
      setMessage(e instanceof Error ? e.message : "URL Import failed.");
    }
  }, [router]);

  const busy = state === "uploading" || state === "processing";

  return (
    <div
      className={`bn-polaroid bn-holo-edge bn-dropzone flex flex-col items-center justify-center gap-2 p-8 text-center ${busy ? "bn-scanline is-busy" : ""} ${isDragging ? "is-dragging" : ""} ${state === "error" ? "is-error" : ""}`}
      onClick={() => !busy && inputRef.current?.click()}
      onDragEnter={(e) => {
        e.preventDefault();
        if (!busy) setIsDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!busy) {
          e.dataTransfer.dropEffect = "copy";
          setIsDragging(true);
        }
      }}
      onDragLeave={(e) => {
        const nextTarget = e.relatedTarget as Node | null;
        if (nextTarget && e.currentTarget.contains(nextTarget)) return;
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file && !busy) handleFile(file);
      }}
      aria-busy={busy}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md,.epub"
        hidden
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />
      {state === "error" ? (
        <div className="bn-drop-content">
          <button
            type="button"
            className="bn-drop-target"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            aria-label="Choose another document"
          >
            <span className="bn-upload-mark">!</span>
          </button>
          <p className="bn-sys" style={{ color: "var(--bn-alert)" }}>{message}</p>
          <p className="text-sm text-graphite">Click to try another file.</p>
        </div>
      ) : busy ? (
        <div className="bn-drop-content">
          <div className="bn-drop-target">
            <span className="bn-upload-mark">+</span>
          </div>
          <p className="bn-sys">{state === "uploading" ? "receiving" : "restructuring + vectorizing"} · {message}</p>
          <div className="bn-loader-bar" aria-hidden="true" />
        </div>
      ) : (
        <div className="bn-drop-content">
          <button
            type="button"
            className="bn-drop-target"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            aria-label="Choose a document"
          >
            <span className="bn-upload-mark">+</span>
          </button>
          <p className="font-display text-lg">Drop a book, PDF, or document</p>
          <p className="bn-sys">pdf · docx · txt · md — up to 50 MB</p>

          <div
            className="mt-4 flex w-full max-w-xs gap-2"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <input
              type="text"
              placeholder="Or paste http/https document URL..."
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              className="min-w-0 flex-1 rounded-chip border border-hairline bg-card px-3 py-2 text-xs text-ink outline-none transition-shadow placeholder:text-graphite focus:shadow-halo"
              onKeyDown={(e) => {
                if (e.key === "Enter" && importUrl.trim() && !busy) {
                  handleUrlImport(importUrl);
                }
              }}
            />
            <button
              onClick={() => importUrl.trim() && !busy && handleUrlImport(importUrl)}
              className="rounded-chip px-3 py-2 text-xs font-semibold transition hover:shadow-halo"
              style={{ background: "var(--bn-prism)", color: "var(--bn-ink)" }}
            >
              Import
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
