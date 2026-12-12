/**
 * OpenWorker harness pilot for grounded chat — server-only.
 *
 * Opt-in with BOOKNOTE_HARNESS=1. The harness (Rust engine via
 * @openworkerai/harness-sdk) is started once per process, credentials stay
 * server-side, and the browser only ever talks to /api/chat.
 *
 * Fallback contract: callers stream from here; if this throws *before* any
 * delta was yielded, the route falls back to the pre-existing adapter
 * stream (getLLM()) — the keyword/mock path that shipped before. If any
 * delta was already yielded, the caller must NOT fall back (that would
 * duplicate output); it surfaces an error instead.
 *
 * Durable sessions: the SDK session reference is persisted by the caller
 * (conversations.harness_session_ref) and resumed on later turns, so
 * follow-ups keep context — unlike the legacy path, which sends only the
 * current query. State lives in OPENWORKER_STATE_DIR; on serverless hosts
 * that directory is ephemeral unless you point it at a persistent volume
 * or run the shared harness service (see docs/harness/guides/deployment).
 */

import path from "node:path";
import { getAvailableLLMProvider } from "@/lib/adapters/llm";
import type { UsageTotals } from "./measure";

export const HARNESS_AGENT_NAME = "booknote-grounded-chat-v1";

const STATIC_INSTRUCTIONS = `You are BOOK.NOTE grounded chat.
Answer only from the retrieved context supplied for this turn. If the context
is insufficient, say so plainly — never invent facts. For every substantive
claim include an inline citation [[cite:CHUNK_ID]] immediately after the claim,
using the chunk id shown in the context. Stay concise, warm and precise.`;

export interface HarnessSessionStore {
  loadRef(conversationId: string): Promise<string | null>;
  saveRef(conversationId: string, referenceJson: string): Promise<void>;
}

export class HarnessUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HarnessUnavailableError";
  }
}

export function harnessEnabled(): boolean {
  const v = (process.env.BOOKNOTE_HARNESS ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "on";
}

function providerConfig(): { name: string; api: "anthropic" | "responses"; baseUrl?: string; apiKeyEnv: string; model: string } {
  const provider = getAvailableLLMProvider();
  if (provider === "anthropic") {
    return {
      name: "Anthropic",
      api: "anthropic",
      apiKeyEnv: "ANTHROPIC_API_KEY",
      model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6",
    };
  }
  if (provider === "openai") {
    return {
      name: "OpenAI",
      api: "responses",
      baseUrl: process.env.OPENWORKER_MODEL_URL ?? "https://api.openai.com/v1",
      apiKeyEnv: "OPENAI_API_KEY",
      model: process.env.OPENAI_MODEL ?? "gpt-4o",
    };
  }
  throw new HarnessUnavailableError(
    `Harness pilot needs a real provider (LLM_PROVIDER=${provider}); mock mode stays on the fallback path.`,
  );
}

function stateDir(): string {
  const fromEnv = process.env.OPENWORKER_STATE_DIR?.trim();
  if (fromEnv) return fromEnv;
  // Vercel functions have an ephemeral /tmp; local dev keeps state in-repo.
  return process.env.VERCEL
    ? "/tmp/booknote-openworker-state"
    : path.join(process.cwd(), ".openworker-state");
}

// One harness + agent per process. Agent identity is immutable in the SDK:
// changing instructions/tools requires a new name (…-v2, …).
let agentPromise: Promise<{ agent: any; AttemptOutput: any }> | null = null;

async function getAgent() {
  if (!agentPromise) {
    agentPromise = (async () => {
      let sdk: any;
      try {
        sdk = await import("@openworkerai/harness-sdk");
      } catch (e) {
        throw new HarnessUnavailableError(
          `OpenWorker SDK unavailable: ${e instanceof Error ? e.message : "import failed"}`,
        );
      }
      const cfg = providerConfig();
      const harness = await sdk.Harness.start({
        stateDir: stateDir(),
        sandbox: "off",
        toolFingerprinting: false,
      });
      await harness.setModelProvider({
        name: cfg.name,
        api: cfg.api,
        ...(cfg.baseUrl ? { baseUrl: cfg.baseUrl } : {}),
        credentials: { apiKeyEnv: cfg.apiKeyEnv, storage: "memory" },
      });
      const agent = harness.createAgent({
        name: HARNESS_AGENT_NAME,
        instructions: STATIC_INSTRUCTIONS,
        defaultModel: { provider: cfg.name, name: cfg.model },
        tools: [],
        planning: false,
        memory: false,
        scheduling: false,
        builtinTools: { askUser: false, readHistory: false },
        limits: {
          maxModelCalls: 4,
          maxOutputTokens: 8192,
          maxOutputTokensPerCall: 2048,
          summaryTokens: 512,
        },
      });
      await agent.ready();
      return { agent, AttemptOutput: sdk.AttemptOutput };
    })();
    // Don't cache a failed startup forever — next turn may retry.
    agentPromise.catch(() => {
      agentPromise = null;
    });
  }
  return agentPromise;
}

export interface HarnessStreamArgs {
  conversationId: string;
  query: string;
  /** Trusted per-turn grounding context (base system + retrieved chunks). */
  instructionAddendum: string;
  store: HarnessSessionStore;
  onUsage?: (usage: UsageTotals) => void;
}

/**
 * Streams harness deltas for one turn. Persists/resumes the durable SDK
 * session for this conversation. Usage events are reported via onUsage.
 */
export async function* streamHarnessChat(
  args: HarnessStreamArgs,
): AsyncGenerator<string> {
  if (!harnessEnabled()) throw new HarnessUnavailableError("BOOKNOTE_HARNESS is not enabled.");
  const { agent, AttemptOutput } = await getAgent();

  let session: any = null;
  const savedRef = await args.store.loadRef(args.conversationId).catch(() => null);
  if (savedRef) {
    try {
      session = await agent.resumeSession(JSON.parse(savedRef));
    } catch {
      session = null; // incompatible/unknown ref — start fresh, context loss is surfaced by metrics path only
    }
  }
  session ??= await agent.newSession();
  await args.store
    .saveRef(args.conversationId, JSON.stringify(session.reference()))
    .catch(() => undefined);

  const run = await session.send(args.query, {
    instructionAddendum: args.instructionAddendum,
    submissionId: `booknote-chat-${args.conversationId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    output: { bufferAttempts: true },
  });

  const display = new AttemptOutput();
  let emitted = "";

  for await (const item of run.events()) {
    const summary: any = (item as any)?.summary;
    if (summary?.type === "model_usage" && args.onUsage) {
      args.onUsage({
        inputTokens: Number(summary.inputTokens ?? 0),
        outputTokens: Number(summary.outputTokens ?? 0),
        cachedInputTokens: Number(summary.cachedInputTokens ?? 0),
      });
    }
    display.apply(item);
    const text: string = display.text ?? "";
    if (text.length > emitted.length && text.startsWith(emitted)) {
      const delta = text.slice(emitted.length);
      emitted = text;
      yield delta;
    }
  }

  const result = await run.result();
  if (result.status !== "completed") {
    const detail = result.providerError
      ? `${result.providerError.category ?? "provider_error"}${result.providerError.httpStatus ? ` HTTP ${result.providerError.httpStatus}` : ""}`.trim()
      : (result.failure ?? result.status);
    throw new HarnessUnavailableError(`Harness run ended ${result.status}: ${detail}`);
  }
  const finalText: string = result.finalOutput ?? emitted;
  if (finalText.length > emitted.length && finalText.startsWith(emitted)) {
    yield finalText.slice(emitted.length);
  }
}
