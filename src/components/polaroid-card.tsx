"use client";
import { useState, type CSSProperties } from "react";
import Link from "next/link";

export type DocCard = {
  id: string;
  title: string;
  status: string;
  mime_type: string | null;
  page_count: number | null;
  created_at: string;
  is_public?: boolean;
  tags?: string[];
  collection?: string;
  summary?: string;
  accent?: string;
  wash?: string;
  progress?: number;
  href?: string;
};

const TYPE_LABEL: Record<string, string> = {
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "text/plain": "TXT",
  "text/markdown": "MD",
};

const DATE_FORMATTER = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

type CardStyle = CSSProperties & {
  "--card-accent": string;
  "--card-wash": string;
  "--card-delay": string;
  "--progress": string;
};

function statusLabel(status: string) {
  if (status === "error") return "Needs review";
  if (status === "processing" || status === "uploaded") return "Indexing";
  return "Ready";
}

function statusClass(status: string) {
  if (status === "error") return "is-error";
  if (status === "processing" || status === "uploaded") return "is-processing";
  return "is-ready";
}

/** The signature library object: an instant-photo card with a caption strip. */
export function PolaroidCard({ doc, index = 0 }: { doc: DocCard; index?: number }) {
  const [isPublic, setIsPublic] = useState(doc.is_public ?? false);
  const processing = doc.status === "processing" || doc.status === "uploaded";
  const errored = doc.status === "error";
  const href = doc.href ?? (doc.status === "ready" ? `/reader/${doc.id}` : "#");
  const canOpen = doc.status === "ready" && href !== "#";
  const type = TYPE_LABEL[doc.mime_type ?? ""] ?? "DOC";
  const pages = doc.page_count ? `${doc.page_count}p` : "Draft";
  const style: CardStyle = {
    "--card-accent": doc.accent ?? "hsl(211 98% 65%)",
    "--card-wash": doc.wash ?? "hsl(184 92% 50% / 0.16)",
    "--card-delay": `${index * 70}ms`,
    "--progress": `${Math.max(12, Math.min(doc.progress ?? (processing ? 66 : 100), 100))}%`,
  };

  async function togglePublic(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const nextVal = !isPublic;
    setIsPublic(nextVal);
    if (doc.href === "#") return;

    try {
      const res = await fetch("/api/social/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: "document", targetId: doc.id, isPublic: nextVal }),
      });

      if (!res.ok) throw new Error("Share update failed");
    } catch (error) {
      console.error(error);
      setIsPublic(!nextVal);
    }
  }

  return (
    <article
      className={`bn-polaroid bn-library-card group ${processing ? "bn-scanline" : ""} ${canOpen ? "cursor-pointer" : "cursor-default"}`}
      style={style}
      aria-disabled={!canOpen ? true : undefined}
      aria-label={`Open ${doc.title}`}
    >
      {canOpen && (
        <Link
          href={href}
          className="absolute inset-0 z-[2] rounded-[inherit] focus:outline-none focus:ring-2 focus:ring-prism"
          aria-label={`Open ${doc.title}`}
        />
      )}

      <div className="bn-photo-window relative z-[1] flex flex-col justify-between p-4">
        <div className="relative z-[1] flex items-start justify-between gap-3">
          <span className="bn-doc-kicker">{type}</span>
          <span className={`bn-status-pill ${statusClass(doc.status)}`}>
            {statusLabel(doc.status)}
          </span>
        </div>

        <span className="bn-book-text relative z-[1] text-xl leading-snug line-clamp-3">
          {doc.title}
        </span>

        {processing && (
          <div className="relative z-[1]">
            <div className="bn-progress-track" aria-hidden="true">
              <span />
            </div>
          </div>
        )}
      </div>

      <div className="bn-card-body relative z-[1]">
        {doc.summary && (
          <p className="text-sm leading-6 text-graphite line-clamp-2">
            {doc.summary}
          </p>
        )}

        {!!doc.tags?.length && (
          <div className="bn-tag-row">
            {doc.tags.slice(0, 3).map((tag, tagIndex) => (
              <span key={tag} className={`bn-tag ${tagIndex === 0 ? "is-accent" : ""}`}>
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="bn-caption relative z-[3] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate">
            {doc.collection ?? "Library"} · {pages} · {DATE_FORMATTER.format(new Date(doc.created_at))}
          </span>

          <span style={{ color: errored ? "var(--bn-alert)" : processing ? "var(--bn-accent-2)" : undefined }}>
            {errored ? "Review" : processing ? "Syncing" : "Shelf"}
          </span>
        </div>

        {doc.status === "ready" && (
          <button
            onClick={togglePublic}
            className={`bn-visibility-toggle ${isPublic ? "is-public" : ""}`}
            type="button"
          >
            {isPublic ? "Public note" : "Private note"}
          </button>
        )}
      </div>
    </article>
  );
}
