import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * GET  -> list the user's notebooks, each with its source count.
 * POST { title, description? } -> create a notebook.
 */
export async function GET() {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = supabaseAdmin();
  const { data: notebooks } = await db
    .from("notebooks")
    .select("*")
    .eq("owner", user.id)
    .order("created_at", { ascending: false });

  const { data: sources } = await db
    .from("notebook_sources")
    .select("*")
    .eq("owner", user.id);

  const counts = new Map<string, number>();
  for (const s of (sources as any[]) ?? []) {
    counts.set(s.notebook_id, (counts.get(s.notebook_id) ?? 0) + 1);
  }

  const enriched = ((notebooks as any[]) ?? []).map((n) => ({
    ...n,
    source_count: counts.get(n.id) ?? 0,
  }));

  return NextResponse.json({ notebooks: enriched });
}

export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { title, description, icon, documentIds } = await req.json();
  if (!title?.trim()) return NextResponse.json({ error: "Title is required." }, { status: 400 });

  const db = supabaseAdmin();
  const { data: notebook, error } = await db.from("notebooks").insert({
    owner: user.id,
    title: title.trim(),
    description: description ?? null,
    icon: icon ?? null,
    updated_at: new Date().toISOString(),
  }).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Optionally seed the notebook with sources at creation time.
  if (Array.isArray(documentIds) && documentIds.length > 0) {
    for (const documentId of documentIds) {
      await db.from("notebook_sources").insert({
        notebook_id: notebook!.id,
        document_id: documentId,
        owner: user.id,
      });
    }
  }

  return NextResponse.json({ notebook });
}
