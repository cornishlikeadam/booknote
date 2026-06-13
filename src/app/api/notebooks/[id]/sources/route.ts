import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * POST { documentId } -> add a document from the library to this notebook.
 * DELETE { documentId } -> remove a source from this notebook.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { documentId } = await req.json();
  if (!documentId) return NextResponse.json({ error: "documentId is required." }, { status: 400 });

  const db = supabaseAdmin();

  const { data: notebook } = await db
    .from("notebooks").select("*").eq("id", params.id).eq("owner", user.id).single();
  if (!notebook) return NextResponse.json({ error: "Notebook not found." }, { status: 404 });

  const { data: doc } = await db
    .from("documents").select("*").eq("id", documentId).eq("owner", user.id).single();
  if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });

  const { data: existing } = await db
    .from("notebook_sources").select("*").eq("notebook_id", params.id).eq("document_id", documentId);
  if (((existing as any[]) ?? []).length > 0) {
    return NextResponse.json({ ok: true, alreadyAdded: true });
  }

  const { data: source, error } = await db.from("notebook_sources").insert({
    notebook_id: params.id, document_id: documentId, owner: user.id,
  }).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ source: { ...source, document: doc } });
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { documentId } = await req.json();
  if (!documentId) return NextResponse.json({ error: "documentId is required." }, { status: 400 });

  const db = supabaseAdmin();
  await db.from("notebook_sources").delete()
    .eq("notebook_id", params.id).eq("document_id", documentId).eq("owner", user.id);

  return NextResponse.json({ ok: true });
}
