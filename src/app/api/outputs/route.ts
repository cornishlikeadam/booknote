import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getLLM } from "@/lib/adapters/llm";
import { retrieve } from "@/lib/rag/retrieve";
import { OUTPUT_PROMPTS, contextBlock } from "@/lib/rag/prompts";
import { logUsage } from "@/lib/usage";

export const maxDuration = 120;

/**
 * POST { documentId, kind, mode? }
 * kind: summary | study_notes | action_steps | script | flashcards | outline | narration | resume_bridge
 * mode: student | creator | researcher | job_seeker | founder
 */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { documentId, kind, mode = "student", focus } = await req.json();
  const promptFn = OUTPUT_PROMPTS[kind];
  if (!promptFn) return NextResponse.json({ error: `Unknown output kind: ${kind}` }, { status: 400 });

  // Retrieval-backed generation: use the focus query if given, else the
  // document's broad strokes (cost control: never stuff the whole book).
  const chunks = await retrieve({
    query: focus || "main ideas, key arguments, structure, conclusions",
    owner: user.id,
    documentIds: [documentId],
    limit: 12,
  });
  if (chunks.length === 0)
    return NextResponse.json({ error: "Document has no indexed content yet." }, { status: 400 });

  const raw = await getLLM().complete({
    system: "You are the BOOK.NOTE Tailored Extraction Layer. Respond with valid JSON only — no markdown fences, no preamble. Stay strictly grounded in the provided context.",
    messages: [{
      role: "user",
      content: `${promptFn(mode)}\n\nCONTEXT:\n${contextBlock(chunks)}`,
    }],
    tier: "smart",
    maxTokens: 3000,
  });

  let content: unknown;
  try {
    content = JSON.parse(raw.replace(/^```(json)?/m, "").replace(/```\s*$/m, "").trim());
  } catch {
    return NextResponse.json({ error: "Output parsing failed — please retry." }, { status: 502 });
  }

  const { data: saved } = await supabaseAdmin().from("outputs").insert({
    owner: user.id, document_id: documentId, kind, mode, content,
  }).select().single();

  await logUsage(user.id, "output", 0, Math.ceil(raw.length / 4));
  return NextResponse.json({ output: saved });
}
