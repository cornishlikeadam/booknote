/**
 * Per-conversation measurement for the harness pilot.
 *
 * Pure helpers only — no SDK, no DB, no env. The chat route records one
 * metrics object per assistant turn and persists it on the existing
 * usage_events row (kind stays "chat" so plan limits keep counting).
 */

export type ChatPath = "harness" | "fallback";

export interface UsageTotals {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
}

export interface ConversationRunMetrics {
  conversationId: string;
  path: ChatPath;
  /** Harness was attempted (and may have failed before any delta). */
  harnessAttempted: boolean;
  harnessError?: string;
  status: "running" | "completed" | "failed";
  /** Generation start (after retrieval), ms epoch. */
  generationStartedAt: number;
  /** Total request start (route entry), ms epoch. */
  requestStartedAt: number;
  latencyMs: number | null;
  firstTokenMs: number | null;
  usage: UsageTotals;
  /** Estimated input tokens when the provider reported no usage. */
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
}

export function emptyUsage(): UsageTotals {
  return { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
}

export function addUsage(into: UsageTotals, part: Partial<UsageTotals>): UsageTotals {
  into.inputTokens += Math.max(0, Math.floor(part.inputTokens ?? 0));
  into.outputTokens += Math.max(0, Math.floor(part.outputTokens ?? 0));
  into.cachedInputTokens += Math.max(0, Math.floor(part.cachedInputTokens ?? 0));
  return into;
}

export function startRunMetrics(args: {
  conversationId: string;
  requestStartedAt: number;
  path: ChatPath;
  harnessAttempted: boolean;
  estimatedInputTokens: number;
}): ConversationRunMetrics {
  return {
    conversationId: args.conversationId,
    path: args.path,
    harnessAttempted: args.harnessAttempted,
    harnessError: undefined,
    status: "running",
    generationStartedAt: Date.now(),
    requestStartedAt: args.requestStartedAt,
    latencyMs: null,
    firstTokenMs: null,
    usage: emptyUsage(),
    estimatedInputTokens: args.estimatedInputTokens,
    estimatedOutputTokens: 0,
  };
}

/** Call on the first streamed delta only. */
export function markFirstToken(m: ConversationRunMetrics): void {
  if (m.firstTokenMs != null) return;
  m.firstTokenMs = Math.max(0, Date.now() - m.generationStartedAt);
}

export function finishRunMetrics(
  m: ConversationRunMetrics,
  args: { status: "completed" | "failed"; estimatedOutputTokens: number; harnessError?: string; path?: ChatPath },
): ConversationRunMetrics {
  m.status = args.status;
  m.latencyMs = Math.max(0, Date.now() - m.generationStartedAt);
  m.estimatedOutputTokens = args.estimatedOutputTokens;
  if (args.harnessError) m.harnessError = args.harnessError.slice(0, 300);
  if (args.path) m.path = args.path;
  return m;
}

/** Reported provider usage wins; estimates are only a fallback label. */
export function resolvedUsage(m: ConversationRunMetrics): UsageTotals & { estimated: boolean } {
  const reported =
    m.usage.inputTokens > 0 || m.usage.outputTokens > 0 || m.usage.cachedInputTokens > 0;
  if (reported) return { ...m.usage, estimated: false };
  return {
    inputTokens: m.estimatedInputTokens,
    outputTokens: m.estimatedOutputTokens,
    cachedInputTokens: 0,
    estimated: true,
  };
}
