/**
 * EMBEDDING PROVIDER ADAPTER
 * Both providers are pinned to EMBEDDING_DIMENSIONS (default 1536)
 * so vectors stay compatible with the pgvector column. If you swap
 * providers AFTER ingesting documents, re-embed your library —
 * embedding spaces from different models are not interchangeable.
 */
export interface EmbeddingAdapter {
  embed(texts: string[]): Promise<number[][]>;
}

import { openaiEmbeddings } from "./openai";
import { geminiEmbeddings } from "./gemini";
import { isMockMode } from "@/lib/supabase/mockDbServer";

export const mockEmbeddings: EmbeddingAdapter = {
  async embed(texts) {
    return texts.map(() => Array.from({ length: EMBEDDING_DIM }, () => Math.random() - 0.5));
  }
};

export function getEmbeddings(): EmbeddingAdapter {
  if (isMockMode()) {
    return mockEmbeddings;
  }
  switch (process.env.EMBEDDING_PROVIDER ?? "openai") {
    case "gemini":
      return geminiEmbeddings;
    case "openai":
    default:
      return openaiEmbeddings;
  }
}

export const EMBEDDING_DIM = Number(process.env.EMBEDDING_DIMENSIONS ?? 1536);

