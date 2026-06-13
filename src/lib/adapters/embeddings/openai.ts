import OpenAI from "openai";
import { EMBEDDING_DIM, type EmbeddingAdapter } from "./index";

export const openaiEmbeddings: EmbeddingAdapter = {
  async embed(texts) {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });
    const res = await client.embeddings.create({
      model: process.env.EMBEDDING_MODEL ?? "text-embedding-3-small",
      input: texts,
      dimensions: EMBEDDING_DIM,
    });
    return res.data.map((d) => d.embedding);
  },
};
