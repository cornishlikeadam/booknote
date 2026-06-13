"use client";

export type Citation = {
  n: number;
  title: string;
  page: number | null;
  snippet: string;
};

/** Citations as pinned paper slips, not footnote chips. */
export function CitationSlip({ c }: { c: Citation }) {
  return (
    <span className="bn-citation-slip" title={c.snippet}>
      <span style={{ color: "var(--bn-accent-2)" }}>[{c.n}]</span>
      <span>{c.title}{c.page ? `, p. ${c.page}` : ""}</span>
    </span>
  );
}
