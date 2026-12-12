import { openaiEmbeddings } from "./openai";
import { geminiEmbeddings } from "./gemini";
import { EMBEDDING_DIM } from "./utils";
import type { EmbeddingAdapter } from "./utils";
import { isMockMode } from "@/lib/supabase/mockDbServer";
export type { EmbeddingAdapter, EmbeddingOptions, EmbeddingPurpose } from "./utils";
export {
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_DIM,
  assertEmbeddingDimensions,
  normalizeEmbeddingInputs,
} from "./utils";

/**
 * EMBEDDING PROVIDER ADAPTER
 * Both providers are pinned to EMBEDDING_DIMENSIONS (default 1536)
 * so vectors stay compatible with the pgvector column. If you swap
 * providers AFTER ingesting documents, re-embed your library —
 * embedding spaces from different models are not interchangeable.
 */
/** Deterministic local embeddings for mock mode — no API key, no network.
 * Keyword scoring in the mock vector store does the actual ranking; these
 * vectors only need to be well-formed EMBEDDING_DIM-dimensional values. */
export const mockEmbeddingsAdapter: EmbeddingAdapter = {
  async embed(texts: string[]) {
    return texts.map((text) => {
      let seed = 2166136261;
      for (let i = 0; i < text.length; i++) {
        seed ^= text.charCodeAt(i);
        seed = Math.imul(seed, 16777619);
      }
      const out = new Array(EMBEDDING_DIM);
      let x = seed >>> 0 || 1;
      for (let i = 0; i < EMBEDDING_DIM; i++) {
        // xorshift32 — deterministic per input text
        x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
        out[i] = ((x >>> 0) / 4294967295) * 2 - 1;
      }
      return out;
    });
  },
};

export function getEmbeddings(): EmbeddingAdapter {
  if (isMockMode()) return mockEmbeddingsAdapter;
  const provider = (process.env.EMBEDDING_PROVIDER ?? "openai").trim().toLowerCase();

  switch (provider) {
    case "gemini":
      return geminiEmbeddings;
    case "openai":
      return openaiEmbeddings;
    default:
      throw new Error(
        `Unsupported EMBEDDING_PROVIDER="${process.env.EMBEDDING_PROVIDER}". Use "openai" or "gemini".`
      );
  }
}
