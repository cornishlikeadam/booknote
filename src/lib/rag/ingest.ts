import { getEmbeddings, EMBEDDING_BATCH_SIZE } from "@/lib/adapters/embeddings";
import type { ParsedDocument } from "@/lib/adapters/ocr";
import { getVectorStore } from "@/lib/adapters/vector";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { chunkDocument, type Chunk } from "./chunker";

export type EmbeddedChunk = Chunk & {
  embedding: number[];
};

export type IndexDocumentResult = {
  chunks: number;
  tokenEstimate: number;
};

export async function embedChunks(
  chunks: Chunk[],
  batchSize = EMBEDDING_BATCH_SIZE
): Promise<EmbeddedChunk[]> {
  if (chunks.length === 0) return [];

  const embedder = getEmbeddings();
  const embeddings: number[][] = [];

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);
    embeddings.push(
      ...(await embedder.embed(batch.map((chunk) => chunk.content), { purpose: "document" }))
    );
  }

  if (embeddings.length !== chunks.length) {
    throw new Error(`Embedding count mismatch: got ${embeddings.length} vectors for ${chunks.length} chunks.`);
  }

  return chunks.map((chunk, index) => ({
    ...chunk,
    embedding: embeddings[index],
  }));
}

export async function indexParsedDocument(opts: {
  documentId: string;
  owner: string;
  parsed: ParsedDocument;
}): Promise<IndexDocumentResult> {
  const chunks = chunkDocument(opts.parsed);
  if (chunks.length === 0) {
    throw new Error("No extractable text found. Try OCR_PROVIDER=unstructured for scans.");
  }

  const embeddedChunks = await embedChunks(chunks);
  const db = supabaseAdmin();

  await db.from("chunks").delete().eq("document_id", opts.documentId);
  await getVectorStore().upsert(
    embeddedChunks.map((chunk) => ({
      document_id: opts.documentId,
      owner: opts.owner,
      chunk_index: chunk.chunk_index,
      content: chunk.content,
      page: chunk.page,
      section: chunk.section,
      token_estimate: chunk.token_estimate,
      embedding: chunk.embedding,
    }))
  );

  return {
    chunks: embeddedChunks.length,
    tokenEstimate: embeddedChunks.reduce((sum, chunk) => sum + chunk.token_estimate, 0),
  };
}
