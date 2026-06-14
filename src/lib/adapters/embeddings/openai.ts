import OpenAI from "openai";
import {
  EMBEDDING_DIM,
  assertEmbeddingDimensions,
  normalizeEmbeddingInputs,
  requireEnv,
  type EmbeddingAdapter,
} from "./utils";

export const openaiEmbeddings: EmbeddingAdapter = {
  async embed(texts) {
    const input = normalizeEmbeddingInputs(texts);
    if (input.length === 0) return [];

    const client = new OpenAI({ apiKey: requireEnv("OPENAI_API_KEY") });
    const res = await client.embeddings.create({
      model: process.env.EMBEDDING_MODEL?.trim() || "text-embedding-3-small",
      input,
      dimensions: EMBEDDING_DIM,
    });

    const vectors = [...res.data]
      .sort((a, b) => a.index - b.index)
      .map((d) => d.embedding);
    assertEmbeddingDimensions(vectors, "OpenAI embedding response");
    return vectors;
  },
};
