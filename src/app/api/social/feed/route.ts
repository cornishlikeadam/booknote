import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

type DiscoveryTargetType = "document" | "notebook";
type FeedTargetType = DiscoveryTargetType | "output";
type FeedVerb = "share_notebook" | "share_document" | "generate_output" | "comment";

type PublicItem = {
  id: string;
  target_type: DiscoveryTargetType;
  title: string;
  description: string | null;
  owner: string;
  created_at: string;
  source_count: number;
  metadata: Record<string, unknown>;
};

function keyFor(targetType: string, targetId: string) {
  return `${targetType}:${targetId}`;
}

function safeMetadata(value: unknown): Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, any>;
}

function displayName(profile: any) {
  return profile?.display_name || profile?.email?.split("@")[0] || "Reader";
}

function formatOutputKind(kind: string | null | undefined) {
  return (kind || "studio output").replace(/_/g, " ");
}

async function loadProfiles(db: any, profileIds: string[]) {
  const ids = Array.from(new Set(profileIds.filter(Boolean)));
  if (ids.length === 0) return new Map<string, any>();

  const { data } = await db
    .from("profiles")
    .select("id, email, display_name, handle, is_public")
    .in("id", ids);

  return new Map(((data as any[]) ?? []).map((profile) => [profile.id, profile]));
}

async function loadDiscoveryRows(db: any) {
  const { data, error } = await db
    .from("public_discovery_items")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return [];
  return (data as any[]) ?? [];
}

async function loadPublicDocuments(db: any) {
  const { data } = await db
    .from("documents")
    .select("*")
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(100);

  return (data as any[]) ?? [];
}

async function loadPublicNotebooks(db: any) {
  const { data: notebooks } = await db
    .from("notebooks")
    .select("*")
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(100);

  const rows = (notebooks as any[]) ?? [];
  const notebookIds = rows.map((notebook) => notebook.id);
  const counts = new Map<string, number>();

  if (notebookIds.length > 0) {
    const { data: sources } = await db
      .from("notebook_sources")
      .select("notebook_id")
      .in("notebook_id", notebookIds);

    for (const source of ((sources as any[]) ?? [])) {
      counts.set(source.notebook_id, (counts.get(source.notebook_id) ?? 0) + 1);
    }
  }

  return rows.map((notebook) => ({
    ...notebook,
    source_count: counts.get(notebook.id) ?? 0,
  }));
}

async function loadPublicPool(db: any) {
  const [discoveryRows, documentRows, notebookRows] = await Promise.all([
    loadDiscoveryRows(db),
    loadPublicDocuments(db),
    loadPublicNotebooks(db),
  ]);

  const discoveryByTarget = new Map(
    discoveryRows.map((item) => [keyFor(item.target_type, item.target_id), item])
  );

  const publicDocuments: PublicItem[] = documentRows.map((document) => {
    const discovery = discoveryByTarget.get(keyFor("document", document.id));
    return {
      id: document.id,
      target_type: "document",
      title: discovery?.title ?? document.title,
      description: discovery?.description ?? null,
      owner: document.owner,
      created_at: discovery?.created_at ?? document.created_at,
      source_count: discovery?.source_count ?? 1,
      metadata: {
        ...safeMetadata(discovery?.metadata),
        mime_type: document.mime_type ?? null,
        page_count: document.page_count ?? null,
        source: document.source ?? "upload",
      },
    };
  });

  const publicNotebooks: PublicItem[] = notebookRows.map((notebook) => {
    const discovery = discoveryByTarget.get(keyFor("notebook", notebook.id));
    return {
      id: notebook.id,
      target_type: "notebook",
      title: discovery?.title ?? notebook.title,
      description: discovery?.description ?? notebook.description ?? null,
      owner: notebook.owner,
      created_at: discovery?.created_at ?? notebook.created_at,
      source_count: discovery?.source_count ?? notebook.source_count ?? 0,
      metadata: {
        ...safeMetadata(discovery?.metadata),
        icon: notebook.icon ?? null,
      },
    };
  });

  const allPublicItems = [...publicDocuments, ...publicNotebooks].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );

  return { publicDocuments, publicNotebooks, allPublicItems };
}

async function loadRowsByIds(db: any, table: string, ids: string[]) {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return new Map<string, any>();

  const { data } = await db.from(table).select("*").in("id", uniqueIds);
  return new Map(((data as any[]) ?? []).map((row) => [row.id, row]));
}

function itemForTarget(
  targetType: string,
  targetId: string,
  documentMap: Map<string, PublicItem>,
  notebookMap: Map<string, PublicItem>
) {
  if (targetType === "document") return documentMap.get(targetId);
  if (targetType === "notebook") return notebookMap.get(targetId);
  return undefined;
}

function normalizeShareActivity(
  activity: any,
  actorProfile: any,
  item: PublicItem
) {
  const verb: FeedVerb = item.target_type === "notebook" ? "share_notebook" : "share_document";
  return {
    id: activity.id,
    actor_id: activity.actor_id,
    actor_name: displayName(actorProfile),
    verb,
    target_type: item.target_type,
    target_id: item.id,
    target_title: item.title,
    metadata: { ...safeMetadata(activity.metadata), ...item.metadata },
    created_at: activity.created_at,
  };
}

function normalizeCommentActivity(
  activity: any,
  actorProfile: any,
  comment: any,
  documentMap: Map<string, PublicItem>,
  notebookMap: Map<string, PublicItem>
) {
  const metadata = safeMetadata(activity.metadata);
  const targetType = comment?.target_type ?? metadata.target_type;
  const targetId = comment?.target_id ?? metadata.target_id;
  if (!targetType || !targetId) return null;

  const item = itemForTarget(targetType, targetId, documentMap, notebookMap);
  if (!item) return null;

  return {
    id: activity.id,
    actor_id: activity.actor_id,
    actor_name: displayName(actorProfile),
    verb: "comment" as FeedVerb,
    target_type: item.target_type,
    target_id: item.id,
    target_title: item.title,
    metadata: {
      ...metadata,
      target_type: item.target_type,
      target_id: item.id,
      comment_id: comment?.id ?? activity.target_id,
      comment: comment?.body ?? metadata.comment ?? null,
    },
    created_at: activity.created_at,
  };
}

function normalizeOutputActivity(
  activity: any,
  actorProfile: any,
  output: any,
  documentMap: Map<string, PublicItem>,
  notebookMap: Map<string, PublicItem>
) {
  if (!output) return null;

  const sourceType: DiscoveryTargetType | null = output.notebook_id
    ? "notebook"
    : output.document_id
      ? "document"
      : null;
  const sourceId = output.notebook_id ?? output.document_id;
  if (!sourceType || !sourceId) return null;

  const sourceItem = itemForTarget(sourceType, sourceId, documentMap, notebookMap);
  if (!sourceItem) return null;

  const metadata = safeMetadata(activity.metadata);
  return {
    id: activity.id,
    actor_id: activity.actor_id,
    actor_name: displayName(actorProfile),
    verb: "generate_output" as FeedVerb,
    target_type: "output" as FeedTargetType,
    target_id: output.id,
    target_title: metadata.title ?? `${formatOutputKind(output.kind)} for ${sourceItem.title}`,
    metadata: {
      ...metadata,
      source_target_type: sourceType,
      source_target_id: sourceItem.id,
      source_title: sourceItem.title,
      output_kind: output.kind,
    },
    created_at: activity.created_at,
  };
}

async function loadActivities(db: any, publicItems: PublicItem[]) {
  const documentMap = new Map(
    publicItems.filter((item) => item.target_type === "document").map((item) => [item.id, item])
  );
  const notebookMap = new Map(
    publicItems.filter((item) => item.target_type === "notebook").map((item) => [item.id, item])
  );

  const { data: activityRows } = await db
    .from("activity_events")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  const activities = (activityRows as any[]) ?? [];
  const commentIds = activities
    .filter((activity) => activity.target_type === "comment")
    .map((activity) => activity.target_id);
  const outputIds = activities
    .filter((activity) => activity.target_type === "output")
    .map((activity) => activity.target_id);

  const [commentMap, outputMap, profileMap] = await Promise.all([
    loadRowsByIds(db, "comments", commentIds),
    loadRowsByIds(db, "outputs", outputIds),
    loadProfiles(db, [
      ...activities.map((activity) => activity.actor_id),
      ...publicItems.map((item) => item.owner),
    ]),
  ]);

  const shareEventKeys = new Set<string>();
  const feedItems: any[] = [];

  for (const activity of activities) {
    const actorProfile = profileMap.get(activity.actor_id);
    const metadata = safeMetadata(activity.metadata);
    let normalized: any | null = null;

    if (activity.verb === "share_document" || (activity.target_type === "document" && activity.verb !== "comment")) {
      const item = documentMap.get(activity.target_id);
      if (item) {
        shareEventKeys.add(keyFor("document", item.id));
        normalized = normalizeShareActivity(activity, actorProfile, item);
      }
    } else if (activity.verb === "share_notebook" || (activity.target_type === "notebook" && activity.verb !== "comment")) {
      const item = notebookMap.get(activity.target_id);
      if (item) {
        shareEventKeys.add(keyFor("notebook", item.id));
        normalized = normalizeShareActivity(activity, actorProfile, item);
      }
    } else if (activity.verb === "comment" || activity.target_type === "comment") {
      normalized = normalizeCommentActivity(
        activity,
        actorProfile,
        commentMap.get(activity.target_id),
        documentMap,
        notebookMap
      );
    } else if (activity.verb === "generate_output" || activity.target_type === "output") {
      normalized = normalizeOutputActivity(
        { ...activity, metadata },
        actorProfile,
        outputMap.get(activity.target_id),
        documentMap,
        notebookMap
      );
    }

    if (normalized) feedItems.push(normalized);
  }

  for (const item of publicItems) {
    const shareKey = keyFor(item.target_type, item.id);
    if (shareEventKeys.has(shareKey)) continue;

    const actorProfile = profileMap.get(item.owner);
    feedItems.push({
      id: `discovery-${item.target_type}-${item.id}`,
      actor_id: item.owner,
      actor_name: displayName(actorProfile),
      verb: item.target_type === "notebook" ? "share_notebook" : "share_document",
      target_type: item.target_type,
      target_id: item.id,
      target_title: item.title,
      metadata: item.metadata,
      created_at: item.created_at,
    });
  }

  return feedItems
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, 50);
}

export async function GET() {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = supabaseAdmin();
  const [{ publicDocuments, publicNotebooks, allPublicItems }, { data: follows }, { data: followers }] =
    await Promise.all([
      loadPublicPool(db),
      db.from("follows").select("*").eq("follower_id", user.id),
      db.from("follows").select("*").eq("followee_id", user.id),
    ]);

  const activities = await loadActivities(db, allPublicItems);

  return NextResponse.json({
    currentUserId: user.id,
    activities,
    publicNotebooks,
    publicDocuments,
    followingIds: ((follows as any[]) ?? []).map((follow) => follow.followee_id),
    followerIds: ((followers as any[]) ?? []).map((follow) => follow.follower_id),
    counts: {
      following: ((follows as any[]) ?? []).length,
      followers: ((followers as any[]) ?? []).length,
    },
  });
}
