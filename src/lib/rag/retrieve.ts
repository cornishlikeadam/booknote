import { getEmbeddings } from "@/lib/adapters/embeddings";
import { getVectorStore, type RetrievedChunk } from "@/lib/adapters/vector";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMockMode } from "@/lib/supabase/mockDbServer";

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
  const limit = opts.limit ?? 8;
  const query = opts.query.trim();
  if (!query) return [];

  const [embedding] = await getEmbeddings().embed([query], { purpose: "query" });
  const chunks = isMockMode()
    ? await getVectorStore().search({
        queryText: query,
        queryEmbedding: embedding,
        owner: opts.owner,
        documentIds: opts.documentIds,
        limit,
      })
    : await searchChunksWithRpc({
        queryText: query,
        queryEmbedding: embedding,
        owner: opts.owner,
        documentIds: opts.documentIds,
        limit,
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

async function searchChunksWithRpc(opts: {
  queryText: string;
  queryEmbedding: number[];
  owner: string;
  documentIds?: string[];
  limit: number;
}): Promise<RetrievedChunk[]> {
  const db = supabaseAdmin();
  const documentIds = opts.documentIds?.length ? opts.documentIds : null;

  const hybrid = await db.rpc("hybrid_search_chunks", {
    query_text: opts.queryText,
    query_embedding: JSON.stringify(opts.queryEmbedding),
    p_owner: opts.owner,
    p_document_ids: documentIds,
    match_count: opts.limit,
  });
  if (!hybrid.error) return normalizeRetrievedChunks(hybrid.data ?? [], "score");

  if (!shouldFallbackToSemantic(hybrid.error)) {
    throw new Error(`hybrid search failed: ${hybrid.error.message}`);
  }

  const semantic = await db.rpc("match_chunks", {
    query_embedding: JSON.stringify(opts.queryEmbedding),
    p_owner: opts.owner,
    p_document_ids: documentIds,
    match_count: opts.limit,
  });
  if (semantic.error) throw new Error(`semantic search failed: ${semantic.error.message}`);

  return normalizeRetrievedChunks(semantic.data ?? [], "similarity");
}

function normalizeRetrievedChunks(rows: any[], scoreField: "score" | "similarity"): RetrievedChunk[] {
  return rows.map((row) => ({
    chunk_id: row.chunk_id,
    document_id: row.document_id,
    content: row.content,
    page: row.page,
    section: row.section,
    score: Number(row[scoreField] ?? 0),
  }));
}

function shouldFallbackToSemantic(error: { code?: string; message?: string }): boolean {
  const message = error.message ?? "";
  return error.code === "PGRST202" || error.code === "42883" || message.includes("hybrid_search_chunks");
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
