/**
 * Recursive character splitter.
 * Target ~1024 tokens per chunk with 15% sliding-window overlap
 * (per the Bookfruit spec) to preserve inter-paragraph continuity.
 * Token estimate: ~4 chars/token (close enough for budgeting; we
 * never need exact counts, just consistent chunk sizing).
 */
import type { ParsedDocument } from "@/lib/adapters/ocr";

const TARGET_TOKENS = 1024;
const OVERLAP_TOKENS = Math.round(TARGET_TOKENS * 0.15); // ≈154
const CHARS_PER_TOKEN = 4;
const TARGET_CHARS = TARGET_TOKENS * CHARS_PER_TOKEN;
const OVERLAP_CHARS = OVERLAP_TOKENS * CHARS_PER_TOKEN;

export type Chunk = {
  chunk_index: number;
  content: string;
  page: number | null;
  section: string | null;
  token_estimate: number;
};

const SEPARATORS = ["\n\n", "\n", ". ", " "];

function splitRecursive(text: string, separators = SEPARATORS): string[] {
  if (text.length <= TARGET_CHARS) return [text];
  const [sep, ...rest] = separators;
  if (!sep) {
    // hard split as a last resort
    const out: string[] = [];
    for (let i = 0; i < text.length; i += TARGET_CHARS) {
      out.push(text.slice(i, i + TARGET_CHARS));
    }
    return out;
  }

  const parts = text.split(sep);
  const out: string[] = [];
  let current = "";
  for (const part of parts) {
    const candidate = current ? current + sep + part : part;
    if (candidate.length > TARGET_CHARS && current) {
      out.push(...(current.length > TARGET_CHARS ? splitRecursive(current, rest) : [current]));
      // sliding-window overlap: carry the tail of the previous chunk forward
      current = current.slice(-OVERLAP_CHARS) + sep + part;
    } else {
      current = candidate;
    }
  }
  if (current.trim()) {
    out.push(...(current.length > TARGET_CHARS ? splitRecursive(current, rest) : [current]));
  }
  return out;
}

/** Detects a likely section heading near the start of a chunk (best-effort). */
function detectSection(text: string): string | null {
  const firstLine = text.split("\n")[0]?.trim() ?? "";
  if (firstLine.length > 4 && firstLine.length < 80 && /^[A-Z0-9#]/.test(firstLine) && !firstLine.endsWith(".")) {
    return firstLine.replace(/^#+\s*/, "");
  }
  return null;
}

export function chunkDocument(parsed: ParsedDocument): Chunk[] {
  const chunks: Chunk[] = [];
  let index = 0;
  for (const page of parsed.pages) {
    if (!page.text.trim()) continue;
    for (const piece of splitRecursive(page.text)) {
      const content = piece.trim();
      if (content.length < 40) continue; // skip noise fragments
      chunks.push({
        chunk_index: index++,
        content,
        page: page.page,
        section: detectSection(content),
        token_estimate: Math.ceil(content.length / CHARS_PER_TOKEN),
      });
    }
  }
  return chunks;
}
