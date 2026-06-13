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

  const busy = state === "uploading" || state === "processing";

  return (
    <div
      className={`bn-polaroid bn-holo-edge flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 p-8 text-center ${busy ? "bn-scanline" : ""}`}
      onClick={() => !busy && inputRef.current?.click()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file && !busy) handleFile(file);
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && !busy && inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md,.epub"
        hidden
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />
      {state === "error" ? (
        <>
          <p className="bn-sys" style={{ color: "var(--bn-alert)" }}>{message}</p>
          <p className="text-sm text-graphite">Click to try another file.</p>
        </>
      ) : busy ? (
        <p className="bn-sys">{state === "uploading" ? "receiving" : "restructuring + vectorizing"} · {message}</p>
      ) : (
        <>
          <p className="font-display text-lg">Drop a book, PDF, or document</p>
          <p className="bn-sys">pdf · docx · txt · md — up to 50 MB</p>
        </>
      )}
    </div>
  );
}
