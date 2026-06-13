import { EMBEDDING_DIM, type EmbeddingAdapter } from "./index";

/** Gemini embeddings via REST (no SDK dependency needed). */
export const geminiEmbeddings: EmbeddingAdapter = {
  async embed(texts) {
    const model = process.env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001";
    const key = process.env.GEMINI_API_KEY!;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents?key=${key}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: texts.map((text) => ({
          model: `models/${model}`,
          content: { parts: [{ text }] },
          outputDimensionality: EMBEDDING_DIM,
        })),
      }),
    });
    if (!res.ok) throw new Error(`Gemini embeddings failed: ${res.status} ${await res.text()}`);
    const data = await res.json();
    return data.embeddings.map((e: { values: number[] }) => e.values);
  },
};
