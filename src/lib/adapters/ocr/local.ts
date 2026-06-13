import { extractText, getDocumentProxy } from "unpdf";
import mammoth from "mammoth";
import type { OCRAdapter, ParsedDocument, ParsedPage } from "./index";

const countWords = (s: string) => (s.match(/\S+/g) ?? []).length;

/** Free, built-in parsing. No API keys, no per-page cost. */
export const localParser: OCRAdapter = {
  async parse(buffer, mimeType, fileName): Promise<ParsedDocument> {
    const lower = fileName.toLowerCase();

    // PDF — extract per-page text with unpdf (serverless-friendly pdf.js build)
    if (mimeType === "application/pdf" || lower.endsWith(".pdf")) {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: false });
      const pages: ParsedPage[] = (text as string[]).map((t, i) => ({
        page: i + 1,
        text: t.trim(),
      }));
      const full = pages.map((p) => p.text).join("\n");
      return { pages, pageCount: pages.length, wordCount: countWords(full) };
    }

    // DOCX
    if (lower.endsWith(".docx")) {
      const { value } = await mammoth.extractRawText({ buffer });
      return {
        pages: [{ page: 1, text: value }],
        pageCount: 1,
        wordCount: countWords(value),
      };
    }

    // Plain text / markdown
    const text = buffer.toString("utf-8");
    return {
      pages: [{ page: 1, text }],
      pageCount: 1,
      wordCount: countWords(text),
    };
  },
};
