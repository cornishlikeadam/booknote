import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

type SocialTargetType = "document" | "notebook";

async function getNotebookSourceCount(db: any, notebookId: string) {
  const { data } = await db.from("notebook_sources").select("id").eq("notebook_id", notebookId);
  return ((data as any[]) ?? []).length;
}

async function removeDiscoveryReference(db: any, targetType: SocialTargetType, targetId: string) {
  await db
    .from("public_discovery_items")
    .delete()
    .eq("target_type", targetType)
    .eq("target_id", targetId);
}

async function syncDiscoveryReference(
  db: any,
  targetType: SocialTargetType,
  item: any,
  sourceCount: number
) {
  const now = new Date().toISOString();
  const reference = {
    target_type: targetType,
    target_id: item.id,
    owner: item.owner,
    title: item.title,
    description: targetType === "notebook" ? item.description ?? null : null,
    source_count: sourceCount,
    metadata:
      targetType === "document"
        ? {
            mime_type: item.mime_type ?? null,
            page_count: item.page_count ?? null,
            source: item.source ?? "upload",
          }
        : { icon: item.icon ?? null },
    updated_at: now,
  };

  const { data: existing } = await db
    .from("public_discovery_items")
    .select("id")
    .eq("target_type", targetType)
    .eq("target_id", item.id);

  const existingId = ((existing as any[]) ?? [])[0]?.id;
  if (existingId) {
    await db.from("public_discovery_items").update(reference).eq("id", existingId);
    return;
  }

  await db.from("public_discovery_items").insert({
    ...reference,
    created_at: now,
  });
}

async function createShareActivity(db: any, userId: string, targetType: SocialTargetType, item: any) {
  await db.from("activity_events").insert({
    actor_id: userId,
    verb: targetType === "notebook" ? "share_notebook" : "share_document",
    target_type: targetType,
    target_id: item.id,
    metadata: { title: item.title },
  });
}

export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { targetType, targetId, isPublic } = await req.json();
  if ((targetType !== "document" && targetType !== "notebook") || !targetId || typeof isPublic !== "boolean") {
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  }

  const db = supabaseAdmin();

  if (targetType === "document") {
    const { data: existingDoc } = await db
      .from("documents")
      .select("*")
      .eq("id", targetId)
      .eq("owner", user.id)
      .single();

    if (!existingDoc) return NextResponse.json({ error: "Document not found or unauthorized" }, { status: 404 });

    const wasPublic = Boolean((existingDoc as any).is_public);
    const { data: doc, error } = await db
      .from("documents")
      .update({ is_public: isPublic })
      .eq("id", targetId)
      .eq("owner", user.id)
      .select()
      .single();

    if (error || !doc) {
      return NextResponse.json({ error: error?.message || "Document not found or unauthorized" }, { status: 400 });
    }

    if (isPublic) {
      await syncDiscoveryReference(db, "document", doc, 1);
      await db.from("profiles").update({ is_public: true }).eq("id", user.id);
      if (!wasPublic) await createShareActivity(db, user.id, "document", doc);
    } else {
      await removeDiscoveryReference(db, "document", doc.id);
    }

    return NextResponse.json({ success: true, isPublic, discoveryItem: isPublic ? doc.id : null });
  }

  if (targetType === "notebook") {
    const { data: existingNotebook } = await db
      .from("notebooks")
      .select("*")
      .eq("id", targetId)
      .eq("owner", user.id)
      .single();

    if (!existingNotebook) return NextResponse.json({ error: "Notebook not found or unauthorized" }, { status: 404 });

    const wasPublic = Boolean((existingNotebook as any).is_public);
    const { data: nb, error } = await db
      .from("notebooks")
      .update({ is_public: isPublic })
      .eq("id", targetId)
      .eq("owner", user.id)
      .select()
      .single();

    if (error || !nb) {
      return NextResponse.json({ error: error?.message || "Notebook not found or unauthorized" }, { status: 400 });
    }

    if (isPublic) {
      const sourceCount = await getNotebookSourceCount(db, nb.id);
      await syncDiscoveryReference(db, "notebook", nb, sourceCount);
      await db.from("profiles").update({ is_public: true }).eq("id", user.id);
      if (!wasPublic) await createShareActivity(db, user.id, "notebook", nb);
    } else {
      await removeDiscoveryReference(db, "notebook", nb.id);
    }

    return NextResponse.json({ success: true, isPublic, discoveryItem: isPublic ? nb.id : null });
  }

  return NextResponse.json({ error: "Unsupported targetType" }, { status: 400 });
}
