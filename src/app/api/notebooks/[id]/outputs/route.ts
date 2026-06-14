import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { retrieve } from "@/lib/rag/retrieve";
import { defaultResourceQuery, generateStudyResource, normalizeOutputKind, isSupportedOutputKind, GenerationParseError } from "@/lib/rag/generation";
import { logUsage } from "@/lib/usage";

export const maxDuration = 120;

/**
 * POST { kind, mode?, focus? }
 * Generates a "Studio" output (study_guide | faq | quiz | podcast |
 * mindmap | briefing | summary | ...) grounded across ALL sources in
 * this notebook — BOOK.NOTE's multi-source synthesis, the analogue of
 * NotebookLM's notebook-wide generation.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { kind, mode = "student", focus } = await req.json();
  if (typeof kind !== "string" || !kind.trim()) {
    return NextResponse.json({ error: "Missing output kind." }, { status: 400 });
  }
  const outputKind = normalizeOutputKind(kind);
  if (!isSupportedOutputKind(outputKind)) {
    return NextResponse.json({ error: `Unknown output kind: ${kind}` }, { status: 400 });
  }
  const focusText = typeof focus === "string" && focus.trim() ? focus.trim() : undefined;

  const db = supabaseAdmin();
  const { data: notebook } = await db
    .from("notebooks").select("*").eq("id", params.id).eq("owner", user.id).single();
  if (!notebook) return NextResponse.json({ error: "Notebook not found." }, { status: 404 });

  const { data: sources } = await db
    .from("notebook_sources").select("*").eq("notebook_id", params.id).eq("owner", user.id);
  const documentIds = ((sources as any[]) ?? []).map((s) => s.document_id);
  if (documentIds.length === 0)
    return NextResponse.json({ error: "Add at least one source to this notebook first." }, { status: 400 });

  const chunks = await retrieve({
    query: focusText || defaultResourceQuery(outputKind),
    owner: user.id,
    documentIds,
    limit: 16,
  });
  if (chunks.length === 0)
    return NextResponse.json({ error: "These sources have no indexed content yet." }, { status: 400 });

  try {
    const result = await generateStudyResource({
      chunks,
      kind: outputKind,
      mode,
      focus: focusText,
      maxTokens: 4500,
    });

    const { data: saved, error } = await db.from("outputs").insert({
      owner: user.id, notebook_id: params.id, document_id: null, kind: result.kind, mode, content: result.content,
    }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await logUsage(user.id, "output", result.inputTokens, result.outputTokens);
    return NextResponse.json({ output: saved });
  } catch (e: unknown) {
    if (e instanceof GenerationParseError) {
      return NextResponse.json({ error: e.message }, { status: 502 });
    }
    return NextResponse.json({ error: e instanceof Error ? e.message : "Generation failed." }, { status: 500 });
  }
}
