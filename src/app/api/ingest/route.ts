import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getStorage } from "@/lib/adapters/storage";
import { getOCR } from "@/lib/adapters/ocr";
import { getEmbeddings } from "@/lib/adapters/embeddings";
import { getVectorStore } from "@/lib/adapters/vector";
import { chunkDocument } from "@/lib/rag/chunker";
import { logUsage } from "@/lib/usage";

export const maxDuration = 300; // ingestion is the heaviest path

/** POST { documentId } → parse → chunk → embed → index. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { documentId } = await req.json();
  const db = supabaseAdmin();

  const { data: doc } = await db
    .from("documents").select("*").eq("id", documentId).eq("owner", user.id).single();
  if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });

  await db.from("documents").update({ status: "processing" }).eq("id", doc.id);

  try {
    // 1. Parse (OCR adapter)
    const buffer = await getStorage().download(doc.file_path);
    const fileName = doc.file_path.split("/").pop() ?? "file";
    const parsed = await getOCR().parse(buffer, doc.mime_type ?? "", fileName);

    // 2. Chunk (1024 tokens, 15% overlap)
    const chunks = chunkDocument(parsed);
    if (chunks.length === 0) throw new Error("No extractable text found. Try OCR_PROVIDER=unstructured for scans.");

    // 3. Embed in batches (cost control: batch + small embedding model)
    const embedder = getEmbeddings();
    const embeddings: number[][] = [];
    for (let i = 0; i < chunks.length; i += 64) {
      const batch = chunks.slice(i, i + 64);
      embeddings.push(...(await embedder.embed(batch.map((c) => c.content))));
    }

    // 4. Index
    await db.from("chunks").delete().eq("document_id", doc.id); // idempotent re-ingest
    await getVectorStore().upsert(
      chunks.map((c, i) => ({
        document_id: doc.id,
        owner: user.id,
        chunk_index: c.chunk_index,
        content: c.content,
        page: c.page,
        section: c.section,
        token_estimate: c.token_estimate,
        embedding: embeddings[i],
      }))
    );

    await db.from("documents").update({
      status: "ready",
      page_count: parsed.pageCount,
      word_count: parsed.wordCount,
    }).eq("id", doc.id);

    await logUsage(user.id, "ingest", chunks.reduce((s, c) => s + c.token_estimate, 0));
    return NextResponse.json({ ok: true, chunks: chunks.length, pages: parsed.pageCount });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Processing failed.";
    await db.from("documents").update({ status: "error", status_detail: message }).eq("id", doc.id);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
