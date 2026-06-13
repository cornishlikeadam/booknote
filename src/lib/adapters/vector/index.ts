/**
 * VECTOR DATABASE ADAPTER
 * pgvector-in-Supabase is the only implementation for MVP (one database
 * for everything = simplest ops + $0 extra). The interface exists so a
 * Qdrant/Pinecone implementation can drop in later without touching
 * the RAG layer.
 */
export type RetrievedChunk = {
  chunk_id: string;
  document_id: string;
  content: string;
  page: number | null;
  section: string | null;
  score: number;
};

export interface VectorAdapter {
  upsert(rows: {
    document_id: string;
    owner: string;
    chunk_index: number;
    content: string;
    page: number | null;
    section: string | null;
    token_estimate: number;
    embedding: number[];
  }[]): Promise<void>;

  /** Hybrid (RRF) search across the owner's library or selected documents. */
  search(opts: {
    queryText: string;
    queryEmbedding: number[];
    owner: string;
    documentIds?: string[];
    limit?: number;
  }): Promise<RetrievedChunk[]>;
}
import { pgvectorAdapter } from "./pgvector";
import { isMockMode, readMockDb, writeMockDb } from "@/lib/supabase/mockDbServer";


export const mockVectorAdapter: VectorAdapter = {
  async upsert(rows) {
    const db = readMockDb();
    db.chunks = db.chunks || [];
    const docIds = Array.from(new Set(rows.map(r => r.document_id)));
    db.chunks = db.chunks.filter((c: any) => !docIds.includes(c.document_id));

    for (const r of rows) {
      db.chunks.push({
        id: Math.random().toString(36).substring(2, 15),
        document_id: r.document_id,
        owner: r.owner,
        chunk_index: r.chunk_index,
        content: r.content,
        page: r.page,
        section: r.section,
        token_estimate: r.token_estimate,
        embedding: r.embedding,
        created_at: new Date().toISOString()
      });
    }
    writeMockDb(db);
  },

  async search({ queryText, queryEmbedding, owner, documentIds, limit = 8 }) {
    const db = readMockDb();
    let chunks = db.chunks || [];
    
    chunks = chunks.filter((c: any) => {
      if (c.owner !== owner) return false;
      if (documentIds && documentIds.length > 0 && !documentIds.includes(c.document_id)) return false;
      return true;
    });

    const queryWords = queryText.toLowerCase().split(/\s+/).filter(Boolean);
    const scored = chunks.map((c: any) => {
      let score = 0;
      const contentLower = c.content.toLowerCase();
      for (const word of queryWords) {
        if (contentLower.includes(word)) score += 1;
      }
      if (contentLower.includes(queryText.toLowerCase())) score += 5;
      
      return {
        chunk_id: c.id,
        document_id: c.document_id,
        content: c.content,
        page: c.page,
        section: c.section,
        score: score
      };
    });
    scored.sort((a: any, b: any) => b.score - a.score);
    return scored.slice(0, limit);

  }
};

export function getVectorStore(): VectorAdapter {
  if (isMockMode()) {
    return mockVectorAdapter;
  }
  return pgvectorAdapter;
}

