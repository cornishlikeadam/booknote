import { supabaseAdmin } from "@/lib/supabase/admin";
import type { VectorAdapter } from "./index";

export const pgvectorAdapter: VectorAdapter = {
  async upsert(rows) {
    const db = supabaseAdmin();
    // batch inserts of 100 to stay under payload limits
    for (let i = 0; i < rows.length; i += 100) {
      const batch = rows.slice(i, i + 100).map((r) => ({
        ...r,
        embedding: JSON.stringify(r.embedding), // pgvector accepts '[...]' literals
      }));
      const { error } = await db.from("chunks").insert(batch);
      if (error) throw new Error(`chunk insert failed: ${error.message}`);
    }
  },

  async search({ queryText, queryEmbedding, owner, documentIds, limit = 8 }) {
    const db = supabaseAdmin();
    const { data, error } = await db.rpc("hybrid_search_chunks", {
      query_text: queryText,
      query_embedding: JSON.stringify(queryEmbedding),
      p_owner: owner,
      p_document_ids: documentIds ?? null,
      match_count: limit,
    });
    if (error) throw new Error(`hybrid search failed: ${error.message}`);
    return data ?? [];
  },
};
