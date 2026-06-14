import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getLLM } from "@/lib/adapters/llm";
import { retrieve, resolveCitations } from "@/lib/rag/retrieve";
import { GROUNDED_ASSISTANT_SYSTEM, SYNTHESIS_SYSTEM, NOTEBOOK_CHAT_SYSTEM } from "@/lib/rag/prompts";
import { buildGroundedChatMessages, buildGroundedSystemPrompt, estimateTokens } from "@/lib/rag/generation";
import { checkChatAllowed, logUsage } from "@/lib/usage";

export const maxDuration = 120;

/**
 * POST { query, documentIds?, notebookId?, conversationId? }
 * Streams text/event-stream:  data: {"delta": "..."}  then a final
 * data: {"done": true, "citations": [...], "conversationId": "..."}
 *
 * If notebookId is supplied, the chat is scoped to that notebook's
 * sources (cross-source synthesis) and bookkept against the notebook.
 */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { query, documentIds: docIdsIn, notebookId, conversationId } = await req.json();
  if (typeof query !== "string" || !query.trim()) return new Response("Empty query", { status: 400 });

  try {
    await checkChatAllowed(user.id);
  } catch (e: unknown) {
    return new Response(e instanceof Error ? e.message : "Limit reached", { status: 429 });
  }

  const db = supabaseAdmin();

  // Resolve which documents this chat is grounded in.
  let documentIds: string[] | undefined = docIdsIn;
  if (notebookId && !documentIds) {
    const { data: sources } = await db
      .from("notebook_sources").select("*").eq("notebook_id", notebookId).eq("owner", user.id);
    documentIds = ((sources as any[]) ?? []).map((s) => s.document_id);
  }
  if (notebookId && (!documentIds || documentIds.length === 0)) {
    return new Response("Add at least one source to this notebook first.", { status: 400 });
  }

  // conversation bookkeeping
  let convoId: string = conversationId;
  if (!convoId) {
    const { data } = await db.from("conversations").insert({
      owner: user.id,
      document_id: !notebookId && documentIds?.length === 1 ? documentIds[0] : null,
      notebook_id: notebookId ?? null,
      title: query.slice(0, 80),
    }).select().single();
    convoId = data!.id;
  }
  await db.from("messages").insert({
    conversation_id: convoId, owner: user.id, role: "user", content: query,
  });

  // RETRIEVE — grounded context only
  const chunks = await retrieve({ query, owner: user.id, documentIds, limit: 8 });
  const crossBook = new Set(chunks.map((c) => c.document_id)).size > 1;
  const baseSystem = notebookId ? NOTEBOOK_CHAT_SYSTEM : crossBook ? SYNTHESIS_SYSTEM : GROUNDED_ASSISTANT_SYSTEM;
  const system = buildGroundedSystemPrompt({
    baseSystem,
    chunks,
    contextLabel: "VECTOR RETRIEVAL CONTEXT",
  });
  const messages = buildGroundedChatMessages(query);

  const llm = getLLM();
  const encoder = new TextEncoder();
  let fullAnswer = "";

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        for await (const delta of llm.stream({
          system,
          messages,
          tier: "smart",
          temperature: 0.2,
        })) {
          fullAnswer += delta;
          send({ delta });
        }

        const { text, citations } = resolveCitations(fullAnswer, chunks);
        await db.from("messages").insert({
          conversation_id: convoId, owner: user.id, role: "assistant",
          content: text, citations,
        });
        await logUsage(user.id, "chat", estimateTokens(system, ...messages.map((m) => m.content)), Math.ceil(fullAnswer.length / 4));
        send({ done: true, text, citations, conversationId: convoId });
      } catch (e: unknown) {
        send({ error: e instanceof Error ? e.message : "Generation failed." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
