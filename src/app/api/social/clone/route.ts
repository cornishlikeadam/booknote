import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 120;

export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { targetType, targetId } = await req.json();
  if (!targetType || !targetId) {
    return NextResponse.json({ error: "Missing type or id" }, { status: 400 });
  }

  const db = supabaseAdmin();

  try {
    if (targetType === "document") {
      // 1. Fetch document
      const { data: originalDoc } = await db
        .from("documents")
        .select("*")
        .eq("id", targetId)
        .eq("is_public", true)
        .single();
      if (!originalDoc) return NextResponse.json({ error: "Document not found" }, { status: 404 });

      // 2. Clone document
      const { data: clonedDoc } = await db
        .from("documents")
        .insert({
          owner: user.id,
          title: originalDoc.title + " (Cloned)",
          file_path: originalDoc.file_path,
          mime_type: originalDoc.mime_type,
          byte_size: originalDoc.byte_size,
          status: "ready",
          page_count: originalDoc.page_count,
          word_count: originalDoc.word_count,
          metadata: originalDoc.metadata,
        })
        .select()
        .single();

      if (!clonedDoc) throw new Error("Document copy failed");

      // 3. Clone chunks
      const { data: chunks } = await db.from("chunks").select("*").eq("document_id", targetId);
      if (chunks && chunks.length > 0) {
        const clonedChunks = chunks.map((c: any) => ({
          document_id: clonedDoc.id,
          owner: user.id,
          chunk_index: c.chunk_index,
          content: c.content,
          page: c.page,
          section: c.section,
          token_estimate: c.token_estimate,
          embedding: c.embedding,
        }));
        await db.from("chunks").insert(clonedChunks);
      }

      // 4. Clone outputs
      const { data: outputs } = await db.from("outputs").select("*").eq("document_id", targetId);
      if (outputs && outputs.length > 0) {
        const clonedOutputs = outputs.map((o: any) => ({
          owner: user.id,
          document_id: clonedDoc.id,
          kind: o.kind,
          mode: o.mode,
          content: o.content,
        }));
        await db.from("outputs").insert(clonedOutputs);
      }

      return NextResponse.json({ success: true, newId: clonedDoc.id });
    } else if (targetType === "notebook") {
      // 1. Fetch notebook
      const { data: originalNotebook } = await db
        .from("notebooks")
        .select("*")
        .eq("id", targetId)
        .eq("is_public", true)
        .single();
      if (!originalNotebook) return NextResponse.json({ error: "Notebook not found" }, { status: 404 });

      // 2. Clone notebook
      const { data: clonedNotebook } = await db
        .from("notebooks")
        .insert({
          owner: user.id,
          title: originalNotebook.title + " (Cloned)",
          description: originalNotebook.description,
          icon: originalNotebook.icon,
        })
        .select()
        .single();

      if (!clonedNotebook) throw new Error("Notebook copy failed");

      // 3. Clone and associate documents
      const { data: sources } = await db.from("notebook_sources").select("*").eq("notebook_id", targetId);
      if (sources && sources.length > 0) {
        for (const s of sources) {
          // Clone source document
          const { data: doc } = await db.from("documents").select("*").eq("id", s.document_id).single();
          if (doc) {
            const { data: newDoc } = await db
              .from("documents")
              .insert({
                owner: user.id,
                title: doc.title,
                file_path: doc.file_path,
                mime_type: doc.mime_type,
                byte_size: doc.byte_size,
                status: "ready",
                page_count: doc.page_count,
                word_count: doc.word_count,
                metadata: doc.metadata,
              })
              .select()
              .single();

            if (newDoc) {
              // Associate doc
              await db.from("notebook_sources").insert({
                notebook_id: clonedNotebook.id,
                document_id: newDoc.id,
                owner: user.id,
              });

              // Copy doc chunks
              const { data: chunks } = await db.from("chunks").select("*").eq("document_id", s.document_id);
              if (chunks && chunks.length > 0) {
                const clonedChunks = chunks.map((c: any) => ({
                  document_id: newDoc.id,
                  owner: user.id,
                  chunk_index: c.chunk_index,
                  content: c.content,
                  page: c.page,
                  section: c.section,
                  token_estimate: c.token_estimate,
                  embedding: c.embedding,
                }));
                await db.from("chunks").insert(clonedChunks);
              }
            }
          }
        }
      }

      // 4. Clone notebook outputs (Studio outputs)
      const { data: outputs } = await db.from("outputs").select("*").eq("notebook_id", targetId);
      if (outputs && outputs.length > 0) {
        const clonedOutputs = outputs.map((o: any) => ({
          owner: user.id,
          notebook_id: clonedNotebook.id,
          kind: o.kind,
          mode: o.mode,
          content: o.content,
        }));
        await db.from("outputs").insert(clonedOutputs);
      }

      return NextResponse.json({ success: true, newId: clonedNotebook.id });
    }

    return NextResponse.json({ error: "Unsupported targetType" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Cloning failed" }, { status: 500 });
  }
}
