import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getLLM } from "@/lib/adapters/llm";
import { retrieve, resolveCitations } from "@/lib/rag/retrieve";
import { GROUNDED_ASSISTANT_SYSTEM, SYNTHESIS_SYSTEM, NOTEBOOK_CHAT_SYSTEM } from "@/lib/rag/prompts";
import { buildGroundedChatMessages, buildGroundedSystemPrompt, estimateTokens } from "@/lib/rag/generation";
import { checkChatAllowed, logUsage } from "@/lib/usage";
import { harnessEnabled, streamHarnessChat } from "@/lib/harness/chat";
import {
  addUsage,
  emptyUsage,
  finishRunMetrics,
  markFirstToken,
  resolvedUsage,
  startRunMetrics,
  type UsageTotals,
} from "@/lib/harness/measure";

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
  const requestStartedAt = Date.now();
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

  // Harness pilot: durable session reference lives on the conversation row
  // (migration 0005). Absent column / mock DB simply means "start fresh".
  let savedHarnessRef: string | null = null;
  try {
    const { data } = await db
      .from("conversations")
      .select("harness_session_ref")
      .eq("id", convoId)
      .eq("owner", user.id)
      .single();
    savedHarnessRef = (data as any)?.harness_session_ref ?? null;
  } catch {
    savedHarnessRef = null;
  }
  const harnessStore = {
    loadRef: async () => savedHarnessRef,
    saveRef: async (_conversationId: string, referenceJson: string) => {
      savedHarnessRef = referenceJson;
      try {
        await db
          .from("conversations")
          .update({ harness_session_ref: referenceJson } as any)
          .eq("id", convoId)
          .eq("owner", user.id);
      } catch {
        // column not migrated yet — session just won't resume next turn
      }
    },
  };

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
      const wantHarness = harnessEnabled();
      const metrics = startRunMetrics({
        conversationId: convoId,
        requestStartedAt,
        path: wantHarness ? "harness" : "fallback",
        harnessAttempted: wantHarness,
        estimatedInputTokens: estimateTokens(system, ...messages.map((m) => m.content)),
      });
      let harnessWasted: UsageTotals | null = null;
      let emittedAny = false;
      try {
        if (wantHarness) {
          try {
            for await (const delta of streamHarnessChat({
              conversationId: convoId,
              query,
              instructionAddendum: system,
              store: harnessStore,
              onUsage: (u) => addUsage(metrics.usage, u),
            })) {
              markFirstToken(metrics);
              emittedAny = true;
              fullAnswer += delta;
              send({ delta });
            }
          } catch (harnessErr: unknown) {
            // Mid-stream failure: never fall back (would duplicate output).
            if (emittedAny) throw harnessErr;
            // Pre-delta failure: keep the legacy stream as fallback.
            harnessWasted = { ...metrics.usage };
            metrics.usage = emptyUsage();
            metrics.harnessError =
              harnessErr instanceof Error ? harnessErr.message : "Harness unavailable";
            metrics.path = "fallback";
          }
        }

        if (!wantHarness || metrics.path === "fallback") {
          for await (const delta of llm.stream({
            system,
            messages,
            tier: "smart",
            temperature: 0.2,
          })) {
            markFirstToken(metrics);
            emittedAny = true;
            fullAnswer += delta;
            send({ delta });
          }
        }

        const { text, citations } = resolveCitations(fullAnswer, chunks);
        await db.from("messages").insert({
          conversation_id: convoId, owner: user.id, role: "assistant",
          content: text, citations,
        });
        finishRunMetrics(metrics, {
          status: "completed",
          estimatedOutputTokens: Math.ceil(fullAnswer.length / 4),
          harnessError: metrics.harnessError,
          path: metrics.path,
        });
        const resolved = resolvedUsage(metrics);
        await logUsage(user.id, "chat", resolved.inputTokens, resolved.outputTokens, {
          path: metrics.path,
          latencyMs: metrics.latencyMs,
          firstTokenMs: metrics.firstTokenMs,
          cachedInputTokens: resolved.cachedInputTokens,
        });
        send({
          done: true,
          text,
          citations,
          conversationId: convoId,
          metrics: {
            path: metrics.path,
            harnessAttempted: metrics.harnessAttempted,
            harnessError: metrics.harnessError ?? null,
            harnessWastedUsage: harnessWasted,
            latencyMs: metrics.latencyMs,
            firstTokenMs: metrics.firstTokenMs,
            inputTokens: resolved.inputTokens,
            outputTokens: resolved.outputTokens,
            cachedInputTokens: resolved.cachedInputTokens,
            estimated: resolved.estimated,
          },
        });
      } catch (e: unknown) {
        finishRunMetrics(metrics, {
          status: "failed",
          estimatedOutputTokens: Math.ceil(fullAnswer.length / 4),
          harnessError: metrics.harnessError,
          path: metrics.path,
        });
        send({ error: e instanceof Error ? e.message : "Generation failed.", metrics: { path: metrics.path, latencyMs: metrics.latencyMs ?? Date.now() - metrics.generationStartedAt, harnessAttempted: metrics.harnessAttempted, harnessError: metrics.harnessError ?? null } });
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
