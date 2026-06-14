export type EmbeddingPurpose = "document" | "query";

export type EmbeddingOptions = {
  purpose?: EmbeddingPurpose;
};

export interface EmbeddingAdapter {
  embed(texts: string[], options?: EmbeddingOptions): Promise<number[][]>;
}

const DEFAULT_EMBEDDING_DIM = 1536;
const DEFAULT_BATCH_SIZE = 64;

function readPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;

  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
}

export const EMBEDDING_DIM = readPositiveInt("EMBEDDING_DIMENSIONS", DEFAULT_EMBEDDING_DIM);
export const EMBEDDING_BATCH_SIZE = readPositiveInt("EMBEDDING_BATCH_SIZE", DEFAULT_BATCH_SIZE);

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing ${name}. Configure it before embedding documents or running semantic search.`);
  }
  return value;
}

export function normalizeEmbeddingInputs(texts: string[]): string[] {
  if (!Array.isArray(texts)) {
    throw new Error("Embedding input must be an array of strings.");
  }

  return texts.map((text, index) => {
    if (typeof text !== "string") {
      throw new Error(`Embedding input at index ${index} must be a string.`);
    }

    const normalized = text.trim();
    if (!normalized) {
      throw new Error(`Embedding input at index ${index} is empty.`);
    }
    return normalized;
  });
}

export function assertEmbeddingDimensions(vectors: number[][], context = "Embedding response"): void {
  vectors.forEach((vector, index) => {
    if (!Array.isArray(vector) || vector.length !== EMBEDDING_DIM) {
      throw new Error(
        `${context} vector ${index} has ${Array.isArray(vector) ? vector.length : 0} dimensions; expected ${EMBEDDING_DIM}.`
      );
    }

    if (!vector.every((value) => Number.isFinite(value))) {
      throw new Error(`${context} vector ${index} contains a non-finite value.`);
    }
  });
}
