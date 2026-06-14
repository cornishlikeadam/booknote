import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { retrieve } from "@/lib/rag/retrieve";
import { logUsage } from "@/lib/usage";

/** POST { query, documentIds? } → ranked passages grouped by document. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const payload = await req.json().catch(() => ({}));
  const query = typeof payload.query === "string" ? payload.query.trim() : "";
  const documentIds = normalizeDocumentIds(payload.documentIds);
  if (!query) return NextResponse.json({ results: [] });

  try {
    const chunks = await retrieve({ query, owner: user.id, documentIds, limit: 16 });
    await logUsage(user.id, "search");

    // group by document for the UI
    const grouped: Record<string, { document_id: string; title: string; passages: typeof chunks }> = {};
    for (const c of chunks) {
      grouped[c.document_id] ??= { document_id: c.document_id, title: c.title, passages: [] };
      grouped[c.document_id].passages.push(c);
    }
    return NextResponse.json({ results: Object.values(grouped) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function normalizeDocumentIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const ids = value.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  return ids.length > 0 ? ids : undefined;
}
