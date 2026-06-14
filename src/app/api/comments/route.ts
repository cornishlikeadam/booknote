import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

/**
 * GET /api/comments?targetId=...&targetType=...
 * POST /api/comments { targetId, targetType, body }
 */
async function isPublicCommentTarget(db: any, targetType: string, targetId: string) {
  if (targetType === "document") {
    const { data } = await db
      .from("documents")
      .select("id")
      .eq("id", targetId)
      .eq("is_public", true)
      .single();
    return Boolean(data);
  }

  if (targetType === "notebook") {
    const { data } = await db
      .from("notebooks")
      .select("id")
      .eq("id", targetId)
      .eq("is_public", true)
      .single();
    return Boolean(data);
  }

  if (targetType === "output") {
    const { data: output } = await db
      .from("outputs")
      .select("*")
      .eq("id", targetId)
      .single();

    if (!output) return false;
    if ((output as any).notebook_id) return isPublicCommentTarget(db, "notebook", (output as any).notebook_id);
    if ((output as any).document_id) return isPublicCommentTarget(db, "document", (output as any).document_id);
  }

  return false;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const targetId = searchParams.get("targetId");
  const targetType = searchParams.get("targetType");

  if (!targetId || !targetType) {
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  }

  const db = supabaseAdmin();
  const isPublic = await isPublicCommentTarget(db, targetType, targetId);
  if (!isPublic) return NextResponse.json({ error: "Comment target not found" }, { status: 404 });

  const { data: comments, error } = await db
    .from("comments")
    .select("*")
    .eq("target_id", targetId)
    .eq("target_type", targetType)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Join simple author profile info manually
  const authorIds = Array.from(new Set((comments || []).map((c: any) => c.author_id)));
  const { data: profiles } = await db.from("profiles").select("id, email, display_name").in("id", authorIds);
  const profileMap = new Map<string, any>((profiles as any[] ?? []).map((p: any) => [p.id, p]));

  const enriched = (comments || []).map((c: any) => {
    const profile = profileMap.get(c.author_id);
    return {
      ...c,
      author_name: profile?.display_name || profile?.email?.split("@")[0] || "User",
    };
  });

  return NextResponse.json({ comments: enriched });
}

export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { targetId, targetType, body } = await req.json();
  if (!targetId || !targetType || !body?.trim()) {
    return NextResponse.json({ error: "Missing required comment data" }, { status: 400 });
  }

  const db = supabaseAdmin();
  const isPublic = await isPublicCommentTarget(db, targetType, targetId);
  if (!isPublic) return NextResponse.json({ error: "Comment target not found" }, { status: 404 });

  const { data: comment, error } = await db
    .from("comments")
    .insert({
      target_id: targetId,
      target_type: targetType,
      author_id: user.id,
      body: body.trim(),
    })
    .select()
    .single();

  if (error || !comment) {
    return NextResponse.json({ error: error?.message || "Failed to post comment" }, { status: 400 });
  }

  const { data: profile } = await db.from("profiles").select("display_name, email").eq("id", user.id).single();
  const enriched = {
    ...comment,
    author_name: (profile as any)?.display_name || (profile as any)?.email?.split("@")[0] || "User",
  };

  // Add an activity event
  await db.from("activity_events").insert({
    actor_id: user.id,
    verb: "comment",
    target_type: "comment",
    target_id: comment.id,
    metadata: { target_id: targetId, target_type: targetType },
  });

  return NextResponse.json({ comment: enriched });
}
