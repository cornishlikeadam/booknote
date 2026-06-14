import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

function publicProfile(profile: any) {
  return {
    id: profile.id,
    email: profile.email ?? null,
    display_name: profile.display_name ?? profile.email?.split("@")[0] ?? "Reader",
    handle: profile.handle ?? null,
    is_public: Boolean(profile.is_public),
  };
}

async function getProfilesById(db: any, ids: string[]) {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return new Map<string, any>();

  const { data } = await db
    .from("profiles")
    .select("id, email, display_name, handle, is_public")
    .in("id", uniqueIds);

  return new Map(((data as any[]) ?? []).map((profile) => [profile.id, publicProfile(profile)]));
}

async function getFollowCounts(db: any, profileId: string) {
  const [{ data: followers }, { data: following }] = await Promise.all([
    db.from("follows").select("id").eq("followee_id", profileId),
    db.from("follows").select("id").eq("follower_id", profileId),
  ]);

  return {
    followers: ((followers as any[]) ?? []).length,
    following: ((following as any[]) ?? []).length,
  };
}

async function readFolloweeId(req: Request) {
  const url = new URL(req.url);
  let followeeId = url.searchParams.get("followeeId");

  try {
    const body = await req.json();
    followeeId = body?.followeeId ?? followeeId;
  } catch {
    // DELETE requests may not have a JSON body.
  }

  return followeeId;
}

export async function GET(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = supabaseAdmin();
  const url = new URL(req.url);
  const subjectId = url.searchParams.get("userId") || user.id;
  const list = url.searchParams.get("list") || url.searchParams.get("type") || "all";

  const { data: subject } = await db
    .from("profiles")
    .select("id, email, display_name, handle, is_public")
    .eq("id", subjectId)
    .single();

  if (!subject) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

  const [followersResult, followingResult, viewerFollowingResult] = await Promise.all([
    list !== "following"
      ? db.from("follows").select("*").eq("followee_id", subjectId).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    list !== "followers"
      ? db.from("follows").select("*").eq("follower_id", subjectId).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    db.from("follows").select("*").eq("follower_id", user.id),
  ]);

  const followerRows = ((followersResult.data as any[]) ?? []);
  const followingRows = ((followingResult.data as any[]) ?? []);
  const viewerFollowingRows = ((viewerFollowingResult.data as any[]) ?? []);
  const profileMap = await getProfilesById(db, [
    ...followerRows.map((row) => row.follower_id),
    ...followingRows.map((row) => row.followee_id),
  ]);

  const counts = await getFollowCounts(db, subjectId);

  return NextResponse.json({
    profile: publicProfile(subject),
    counts,
    followers: followerRows.map((row) => ({
      ...row,
      profile: profileMap.get(row.follower_id) ?? { id: row.follower_id, display_name: "Reader" },
    })),
    following: followingRows.map((row) => ({
      ...row,
      profile: profileMap.get(row.followee_id) ?? { id: row.followee_id, display_name: "Reader" },
    })),
    followerIds: followerRows.map((row) => row.follower_id),
    followingIds: followingRows.map((row) => row.followee_id),
    viewerFollowingIds: viewerFollowingRows.map((row: any) => row.followee_id),
  });
}

export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { followeeId } = await req.json();
  if (!followeeId) return NextResponse.json({ error: "Missing followeeId" }, { status: 400 });
  if (followeeId === user.id) return NextResponse.json({ error: "Cannot follow yourself" }, { status: 400 });

  const db = supabaseAdmin();

  const { data: profile } = await db
    .from("profiles")
    .select("id")
    .eq("id", followeeId)
    .single();

  if (!profile) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

  const { data: existingRows } = await db
    .from("follows")
    .select("*")
    .eq("follower_id", user.id)
    .eq("followee_id", followeeId);

  const existing = ((existingRows as any[]) ?? [])[0];
  if (existing) {
    await db
      .from("follows")
      .delete()
      .eq("follower_id", user.id)
      .eq("followee_id", followeeId);

    const counts = await getFollowCounts(db, followeeId);
    return NextResponse.json({ following: false, counts });
  }

  const { error } = await db.from("follows").insert({
    follower_id: user.id,
    followee_id: followeeId,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const counts = await getFollowCounts(db, followeeId);
  return NextResponse.json({ following: true, counts });
}

export async function DELETE(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const followeeId = await readFolloweeId(req);
  if (!followeeId) return NextResponse.json({ error: "Missing followeeId" }, { status: 400 });

  const db = supabaseAdmin();
  await db
    .from("follows")
    .delete()
    .eq("follower_id", user.id)
    .eq("followee_id", followeeId);

  const counts = await getFollowCounts(db, followeeId);
  return NextResponse.json({ following: false, counts });
}
