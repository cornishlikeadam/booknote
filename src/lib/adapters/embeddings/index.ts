import { openaiEmbeddings } from "./openai";
import { geminiEmbeddings } from "./gemini";
import type { EmbeddingAdapter } from "./utils";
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
export function getEmbeddings(): EmbeddingAdapter {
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
