import {
  EMBEDDING_DIM,
  assertEmbeddingDimensions,
  normalizeEmbeddingInputs,
  requireEnv,
  type EmbeddingAdapter,
  type EmbeddingOptions,
} from "./utils";

/** Gemini embeddings via REST (no SDK dependency needed). */
export const geminiEmbeddings: EmbeddingAdapter = {
  async embed(texts, options) {
    const input = normalizeEmbeddingInputs(texts);
    if (input.length === 0) return [];

    const modelId = (process.env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001")
      .trim()
      .replace(/^models\//, "");
    const model = `models/${modelId}`;
    const key = requireEnv("GEMINI_API_KEY");
    const url = `https://generativelanguage.googleapis.com/v1beta/${model}:batchEmbedContents?key=${encodeURIComponent(key)}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: input.map((text) => ({
          model,
          content: { parts: [{ text }] },
          outputDimensionality: EMBEDDING_DIM,
          taskType: taskTypeFor(options),
        })),
      }),
    });
    if (!res.ok) throw new Error(`Gemini embeddings failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { embeddings?: Array<{ values: number[] }> };
    const vectors = data.embeddings?.map((e) => e.values) ?? [];
    if (vectors.length !== input.length) {
      throw new Error(`Gemini returned ${vectors.length} embeddings for ${input.length} inputs.`);
    }
    assertEmbeddingDimensions(vectors, "Gemini embedding response");
    return vectors;
  },
};

function taskTypeFor(options?: EmbeddingOptions): "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" {
  return options?.purpose === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT";
}
