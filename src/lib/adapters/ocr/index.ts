/**
 * OCR / PARSER PROVIDER ADAPTER
 * "local" (default, free): unpdf for PDFs, mammoth for DOCX, utf-8 for txt/md.
 *   Handles digital-native files well; weak on photographed scans.
 * "unstructured": hosted API with deep layout/vision parsing for messy scans.
 * Swap by setting OCR_PROVIDER. Both return the same ParsedDocument shape.
 */
export type ParsedPage = { page: number; text: string };
export type ParsedDocument = {
  pages: ParsedPage[];
  pageCount: number;
  wordCount: number;
};

export interface OCRAdapter {
  parse(buffer: Buffer, mimeType: string, fileName: string): Promise<ParsedDocument>;
}

import { localParser } from "./local";
import { unstructuredParser } from "./unstructured";

export function getOCR(): OCRAdapter {
  switch (process.env.OCR_PROVIDER ?? "local") {
    case "unstructured":
      return unstructuredParser;
    case "local":
    default:
      return localParser;
  }
}
