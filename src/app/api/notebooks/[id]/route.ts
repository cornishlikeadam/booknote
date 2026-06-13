import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * GET    -> notebook detail + its sources (with document info)
 * PATCH  { title?, description? } -> rename / edit
 * DELETE -> remove notebook and its source links
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = supabaseAdmin();
  const { data: notebook } = await db
    .from("notebooks").select("*").eq("id", params.id).eq("owner", user.id).single();
  if (!notebook) return NextResponse.json({ error: "Notebook not found." }, { status: 404 });

  const { data: sources } = await db
    .from("notebook_sources").select("*").eq("notebook_id", params.id).eq("owner", user.id);

  const docIds = ((sources as any[]) ?? []).map((s) => s.document_id);
  let documents: any[] = [];
  if (docIds.length > 0) {
    const { data } = await db.from("documents").select("*").in("id", docIds);
    documents = (data as any[]) ?? [];
  }
  const docById = new Map(documents.map((d) => [d.id, d]));

  const sourcesWithDocs = ((sources as any[]) ?? [])
    .map((s) => ({ ...s, document: docById.get(s.document_id) }))
    .filter((s) => s.document);

  const { data: outputs } = await db
    .from("outputs").select("*").eq("notebook_id", params.id).eq("owner", user.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ notebook, sources: sourcesWithDocs, outputs: outputs ?? [] });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { title, description } = await req.json();
  const db = supabaseAdmin();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (title !== undefined) patch.title = title;
  if (description !== undefined) patch.description = description;

  const { data, error } = await db.from("notebooks")
    .update(patch).eq("id", params.id).eq("owner", user.id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ notebook: data });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = supabaseAdmin();
  await db.from("notebook_sources").delete().eq("notebook_id", params.id).eq("owner", user.id);
  await db.from("outputs").delete().eq("notebook_id", params.id).eq("owner", user.id);
  await db.from("notebooks").delete().eq("id", params.id).eq("owner", user.id);

  return NextResponse.json({ ok: true });
}
