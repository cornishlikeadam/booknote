import type { OCRAdapter, ParsedDocument, ParsedPage } from "./index";

/** Hosted Unstructured API — better for photographed scans & complex layouts. */
export const unstructuredParser: OCRAdapter = {
  async parse(buffer, mimeType, fileName): Promise<ParsedDocument> {
    const form = new FormData();
    form.append("files", new Blob([new Uint8Array(buffer)], { type: mimeType }), fileName);
    form.append("strategy", "hi_res");

    const res = await fetch(
      process.env.UNSTRUCTURED_API_URL ?? "https://api.unstructuredapp.io/general/v0/general",
      {
        method: "POST",
        headers: { "unstructured-api-key": process.env.UNSTRUCTURED_API_KEY! },
        body: form,
      }
    );
    if (!res.ok) throw new Error(`Unstructured parse failed: ${res.status}`);

    const elements: Array<{ text: string; metadata?: { page_number?: number } }> =
      await res.json();

    const byPage = new Map<number, string[]>();
    for (const el of elements) {
      const page = el.metadata?.page_number ?? 1;
      if (!byPage.has(page)) byPage.set(page, []);
      byPage.get(page)!.push(el.text);
    }
    const pages: ParsedPage[] = [...byPage.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([page, texts]) => ({ page, text: texts.join("\n") }));

    const full = pages.map((p) => p.text).join("\n");
    return {
      pages,
      pageCount: pages.length,
      wordCount: (full.match(/\S+/g) ?? []).length,
    };
  },
};
