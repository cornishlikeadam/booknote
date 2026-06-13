import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getLLM } from "@/lib/adapters/llm";
import { retrieve } from "@/lib/rag/retrieve";
import { OUTPUT_PROMPTS, contextBlock } from "@/lib/rag/prompts";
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
  const promptFn = OUTPUT_PROMPTS[kind];
  if (!promptFn) return NextResponse.json({ error: `Unknown output kind: ${kind}` }, { status: 400 });

  const db = supabaseAdmin();
  const { data: notebook } = await db
    .from("notebooks").select("*").eq("id", params.id).eq("owner", user.id).single();
  if (!notebook) return NextResponse.json({ error: "Notebook not found." }, { status: 404 });

  const { data: sources } = await db
    .from("notebook_sources").select("*").eq("notebook_id", params.id).eq("owner", user.id);
  const documentIds = ((sources as any[]) ?? []).map((s) => s.document_id);
  if (documentIds.length === 0)
    return NextResponse.json({ error: "Add at least one source to this notebook first." }, { status: 400 });

  const defaultQuery =
    kind === "podcast" ? "the most interesting and important ideas across these sources, worth discussing aloud"
    : kind === "mindmap" ? "the central topic and the key concepts and how they relate"
    : "main ideas, key arguments, structure, conclusions";

  const chunks = await retrieve({
    query: focus || defaultQuery,
    owner: user.id,
    documentIds,
    limit: 16,
  });
  if (chunks.length === 0)
    return NextResponse.json({ error: "These sources have no indexed content yet." }, { status: 400 });

  const raw = await getLLM().complete({
    system: "You are the BOOK.NOTE Studio Engine. Respond with valid JSON only — no markdown fences, no preamble. Stay strictly grounded in the provided context, which may span multiple sources.",
    messages: [{
      role: "user",
      content: `OUTPUT_KIND: ${kind}\n\n${promptFn(mode)}\n\nCONTEXT:\n${contextBlock(chunks)}`,
    }],
    tier: "smart",
    maxTokens: 4000,
  });

  let content: unknown;
  try {
    content = JSON.parse(raw.replace(/^```(json)?/m, "").replace(/```\s*$/m, "").trim());
  } catch {
    return NextResponse.json({ error: "Output parsing failed — please retry." }, { status: 502 });
  }

  const { data: saved, error } = await db.from("outputs").insert({
    owner: user.id, notebook_id: params.id, document_id: null, kind, mode, content,
  }).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logUsage(user.id, "output", 0, Math.ceil(raw.length / 4));
  return NextResponse.json({ output: saved });
}
