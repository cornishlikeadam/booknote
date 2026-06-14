import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { retrieve } from "@/lib/rag/retrieve";
import { defaultResourceQuery, generateStudyResource, normalizeOutputKind, isSupportedOutputKind, GenerationParseError } from "@/lib/rag/generation";
import { logUsage } from "@/lib/usage";

export const maxDuration = 120;

/**
 * POST { documentId, kind, mode? }
 * kind: summary | study_notes | action_steps | script | flashcards | outline | narration | resume_bridge | podcast
 * mode: student | creator | researcher | job_seeker | founder
 */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { documentId, kind, mode = "student", focus } = await req.json();
  if (typeof documentId !== "string" || !documentId.trim()) {
    return NextResponse.json({ error: "Missing documentId." }, { status: 400 });
  }
  if (typeof kind !== "string" || !kind.trim()) {
    return NextResponse.json({ error: "Missing output kind." }, { status: 400 });
  }
  const outputKind = normalizeOutputKind(kind);
  if (!isSupportedOutputKind(outputKind)) {
    return NextResponse.json({ error: `Unknown output kind: ${kind}` }, { status: 400 });
  }
  const focusText = typeof focus === "string" && focus.trim() ? focus.trim() : undefined;

  // Retrieval-backed generation: use the focus query if given, else the
  // document's broad strokes (cost control: never stuff the whole book).
  const chunks = await retrieve({
    query: focusText || defaultResourceQuery(outputKind),
    owner: user.id,
    documentIds: [documentId],
    limit: 12,
  });
  if (chunks.length === 0)
    return NextResponse.json({ error: "Document has no indexed content yet." }, { status: 400 });

  try {
    const result = await generateStudyResource({
      chunks,
      kind: outputKind,
      mode,
      focus: focusText,
      maxTokens: 3500,
    });

    const { data: saved, error } = await supabaseAdmin().from("outputs").insert({
      owner: user.id, document_id: documentId, kind: result.kind, mode, content: result.content,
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
