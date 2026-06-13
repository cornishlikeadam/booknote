"use client";
import Link from "next/link";

export type DocCard = {
  id: string;
  title: string;
  status: string;
  mime_type: string | null;
  page_count: number | null;
  created_at: string;
};

const TYPE_LABEL: Record<string, string> = {
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "text/plain": "TXT",
  "text/markdown": "MD",
};

/** The signature library object: an instant-photo card with a caption strip. */
export function PolaroidCard({ doc }: { doc: DocCard }) {
  const processing = doc.status === "processing" || doc.status === "uploaded";
  const errored = doc.status === "error";

  return (
    <Link
      href={doc.status === "ready" ? `/reader/${doc.id}` : "#"}
      className={`bn-polaroid block ${processing ? "bn-scanline" : ""} ${doc.status === "ready" ? "" : "cursor-default"}`}
      aria-label={`Open ${doc.title}`}
    >
      {/* photo area: an abstract spine made from the title */}
      <div
        className="flex h-36 items-end rounded-[12px] p-4"
        style={{ background: "var(--bn-frame)" }}
      >
        <span className="bn-book-text text-lg leading-snug line-clamp-3">
          {doc.title}
        </span>
      </div>

      <div className="bn-caption flex items-center justify-between">
        <span>
          {TYPE_LABEL[doc.mime_type ?? ""] ?? "DOC"}
          {doc.page_count ? ` · ${doc.page_count}p` : ""}
        </span>
        <span style={{ color: errored ? "var(--bn-alert)" : processing ? "var(--bn-accent-2)" : undefined }}>
          {errored ? "needs attention" : processing ? "scanning…" : "ready"}
        </span>
      </div>
    </Link>
  );
}
