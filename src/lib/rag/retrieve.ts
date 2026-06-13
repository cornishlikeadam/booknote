import { getEmbeddings } from "@/lib/adapters/embeddings";
import { getVectorStore, type RetrievedChunk } from "@/lib/adapters/vector";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type CitedChunk = RetrievedChunk & { title: string };

/**
 * Hybrid retrieval (vector + keyword, fused with RRF in Postgres),
 * then joins document titles so the citation engine can render
 * [Title, p. X] slips.
 */
export async function retrieve(opts: {
  query: string;
  owner: string;
  documentIds?: string[];
  limit?: number;
}): Promise<CitedChunk[]> {
  const [embedding] = await getEmbeddings().embed([opts.query]);
  const chunks = await getVectorStore().search({
    queryText: opts.query,
    queryEmbedding: embedding,
    owner: opts.owner,
    documentIds: opts.documentIds,
    limit: opts.limit ?? 8,
  });
  if (chunks.length === 0) return [];

  const docIds = [...new Set(chunks.map((c) => c.document_id))];
  const { data: docs } = await supabaseAdmin()
    .from("documents")
    .select("id, title")
    .in("id", docIds);
  const titles = new Map((docs as any[] ?? []).map((d) => [d.id, d.title]));


  return chunks.map((c) => ({ ...c, title: titles.get(c.document_id) ?? "Document" }));
}

/**
 * Post-processes a model answer: swaps [[cite:CHUNK_ID]] markers for
 * numbered references and returns the citation payload for the UI.
 */
export function resolveCitations(answer: string, chunks: CitedChunk[]) {
  const used: Array<{ n: number; chunk_id: string; document_id: string; title: string; page: number | null; snippet: string }> = [];
  const indexOf = new Map<string, number>();

  const text = answer.replace(/\[\[cite:([a-f0-9-]+)\]\]/g, (_, id: string) => {
    const chunk = chunks.find((c) => c.chunk_id === id);
    if (!chunk) return "";
    if (!indexOf.has(id)) {
      const n = used.length + 1;
      indexOf.set(id, n);
      used.push({
        n,
        chunk_id: chunk.chunk_id,
        document_id: chunk.document_id,
        title: chunk.title,
        page: chunk.page,
        snippet: chunk.content.slice(0, 200),
      });
    }
    return ` [${indexOf.get(id)}]`;
  });

  return { text, citations: used };
}
