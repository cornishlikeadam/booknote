import { supabaseAdmin, supabaseServiceRole } from "@/lib/supabase/admin";

/** Free-tier ceilings — tune freely. Pro = effectively uncapped for MVP. */
export const LIMITS = {
  free: { uploads: 5, chatsPerDay: 25 },
  pro: { uploads: 500, chatsPerDay: 1000 },
} as const;

export async function getPlan(owner: string): Promise<keyof typeof LIMITS> {
  const { data } = await supabaseAdmin()
    .from("profiles").select("plan").eq("id", owner).single();
  return (data?.plan === "pro" ? "pro" : "free");
}

export async function checkUploadAllowed(owner: string) {
  const plan = await getPlan(owner);
  const { count } = await supabaseAdmin()
    .from("documents").select("id", { count: "exact", head: true }).eq("owner", owner);
  if ((count ?? 0) >= LIMITS[plan].uploads) {
    throw new Error(`Upload limit reached for the ${plan} plan. Upgrade to add more documents.`);
  }
}

export async function checkChatAllowed(owner: string) {
  const plan = await getPlan(owner);
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await supabaseAdmin()
    .from("usage_events").select("id", { count: "exact", head: true })
    .eq("owner", owner).eq("kind", "chat").gte("created_at", since);
  if ((count ?? 0) >= LIMITS[plan].chatsPerDay) {
    throw new Error(`Daily chat limit reached for the ${plan} plan.`);
  }
}

export async function logUsage(
  owner: string,
  kind: string,
  inputTokens = 0,
  outputTokens = 0,
  extra?: { path?: string; latencyMs?: number | null; firstTokenMs?: number | null; cachedInputTokens?: number },
) {
  const base = { owner, kind, input_tokens: inputTokens, output_tokens: outputTokens };
  if (extra) {
    // Pilot columns (migration 0005). If not applied yet, fall back to the
    // plain insert so plan-limit counting never breaks.
    const { error } = await supabaseServiceRole().from("usage_events").insert({
      ...base,
      path: extra.path ?? null,
      latency_ms: extra.latencyMs ?? null,
      first_token_ms: extra.firstTokenMs ?? null,
      cached_input_tokens: extra.cachedInputTokens ?? 0,
    });
    if (!error) return;
  }
  await supabaseServiceRole().from("usage_events").insert(base);
}
