"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

type Activity = {
  id: string;
  actor_id: string;
  actor_name: string;
  verb: "share_notebook" | "share_document" | "generate_output" | "comment";
  target_type: "document" | "notebook" | "output" | "comment";
  target_id: string;
  target_title: string;
  metadata?: any;
  created_at: string;
};

type PublicItem = {
  id: string;
  title: string;
  description?: string | null;
  owner: string;
  created_at: string;
  source_count?: number;
};

type DiscussionTarget = {
  id: string;
  type: "document" | "notebook" | "output";
};

function getDiscussionTarget(activity: Activity): DiscussionTarget {
  if (activity.target_type === "notebook") return { id: activity.target_id, type: "notebook" };
  if (activity.target_type === "output") return { id: activity.target_id, type: "output" };
  return { id: activity.target_id, type: "document" };
}

function discussionKey(target: DiscussionTarget) {
  return `${target.type}:${target.id}`;
}

export default function SocialFeed() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [publicNotebooks, setPublicNotebooks] = useState<PublicItem[]>([]);
  const [publicDocuments, setPublicDocuments] = useState<PublicItem[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, any[]>>({});
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [newCommentBody, setNewCommentBody] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchFeed();
  }, []);

  async function fetchFeed() {
    try {
      const res = await fetch("/api/social/feed");
      const data = await res.json();
      if (res.ok) {
        setActivities(data.activities);
        setPublicNotebooks(data.publicNotebooks);
        setPublicDocuments(data.publicDocuments);
        setFollowingIds(data.followingIds || []);
        setCurrentUserId(data.currentUserId || null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function handleFollow(actorId: string) {
    try {
      const res = await fetch("/api/social/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followeeId: actorId }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.following) {
          setFollowingIds((prev) => (prev.includes(actorId) ? prev : [...prev, actorId]));
        } else {
          setFollowingIds((prev) => prev.filter((id) => id !== actorId));
        }
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function handleClone(type: "document" | "notebook", id: string) {
    setCloningId(id);
    try {
      const res = await fetch("/api/social/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: type, targetId: id }),
      });
      if (res.ok) {
        alert(`${type === "notebook" ? "Notebook" : "Book"} successfully added to your library!`);
      } else {
        const err = await res.json();
        alert(`Failed: ${err.error}`);
      }
    } catch (e) {
      alert("Failed to add to library.");
    } finally {
      setCloningId(null);
    }
  }

  async function toggleComments(activity: Activity) {
    const target = getDiscussionTarget(activity);
    const key = discussionKey(target);
    const isExpanded = !expandedComments[key];
    setExpandedComments((prev) => ({ ...prev, [key]: isExpanded }));

    if (isExpanded && !commentsMap[key]) {
      try {
        const res = await fetch(`/api/comments?targetId=${target.id}&targetType=${target.type}`);
        const data = await res.json();
        if (res.ok) {
          setCommentsMap((prev) => ({ ...prev, [key]: data.comments }));
        }
      } catch (e) {
        console.error(e);
      }
    }
  }

  async function postComment(activity: Activity) {
    const target = getDiscussionTarget(activity);
    const key = discussionKey(target);
    const body = newCommentBody[key] || "";
    if (!body.trim()) return;

    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId: target.id, targetType: target.type, body }),
      });
      const data = await res.json();
      if (res.ok) {
        setCommentsMap((prev) => ({
          ...prev,
          [key]: [...(prev[key] || []), data.comment],
        }));
        setNewCommentBody((prev) => ({ ...prev, [key]: "" }));
      }
    } catch (e) {
      console.error(e);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <p className="bn-sys">[SOCIAL] Fable & Scribd Catalog Layer</p>
          <h1 className="bn-book-text text-4xl">Discover Feed</h1>
        </div>
        <nav className="flex items-center gap-4">
          <Link href="/library" className="bn-sys underline decoration-dotted underline-offset-4">library</Link>
          <Link href="/notebooks" className="bn-sys underline decoration-dotted underline-offset-4">notebooks</Link>
          <Link href="/search" className="bn-sys underline decoration-dotted underline-offset-4">search</Link>
          <ThemeToggle />
        </nav>
      </header>

      {loading ? (
        <div className="bn-sys py-12 text-center">Loading social feed activities...</div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          {/* Left: Activity feed stream */}
          <section className="space-y-6">
            <h2 className="bn-sys mb-4 border-b border-hairline pb-2 font-semibold">Community Activity</h2>
            {activities.length === 0 ? (
              <p className="bn-sys text-center py-12">No recent social activities on the catalog yet.</p>
            ) : (
              activities.map((act) => {
                const followed = followingIds.includes(act.actor_id);
                const target = getDiscussionTarget(act);
                const targetKey = discussionKey(target);
                return (
                  <div key={act.id} className="bn-polaroid p-6 relative flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-display font-semibold text-sm">{act.actor_name}</span>
                        {act.actor_id !== currentUserId && (
                          <button
                            onClick={() => handleFollow(act.actor_id)}
                            className="text-[10px] px-2 py-0.5 rounded border border-hairline hover:bg-ink hover:text-canvas transition-colors"
                          >
                            {followed ? "following" : "+ follow"}
                          </button>
                        )}
                      </div>
                      <span className="bn-sys text-[11px]">
                        {new Date(act.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <p className="text-sm">
                      {act.verb === "share_notebook" && (
                        <>Published a public notebook: <strong className="font-display">{act.target_title}</strong></>
                      )}
                      {act.verb === "share_document" && (
                        <>Shared a book catalog entry: <strong className="font-display">{act.target_title}</strong></>
                      )}
                      {act.verb === "generate_output" && (
                        <>Generated Studio summary resource: <strong className="font-display">{act.target_title}</strong></>
                      )}
                      {act.verb === "comment" && (
                        <>Commented on <strong className="font-display">{act.target_title}</strong></>
                      )}
                    </p>

                    {act.metadata?.comment && (
                      <blockquote className="border-l-2 border-prism pl-3 text-xs italic text-graphite">
                        "{act.metadata.comment}"
                      </blockquote>
                    )}

                    {/* Action buttons */}
                    <div className="flex items-center gap-4 mt-2 border-t border-hairline pt-3">
                      {(act.verb === "share_notebook" || act.verb === "share_document") && (
                        <button
                          onClick={() => handleClone(act.verb === "share_notebook" ? "notebook" : "document", act.target_id)}
                          disabled={cloningId === act.target_id}
                          className="bn-sys text-[11px] px-3 py-1 rounded bg-prism hover:opacity-90 font-semibold"
                          style={{ background: "var(--bn-prism)", color: "var(--bn-ink)" }}
                        >
                          {cloningId === act.target_id ? "Cloning..." : "Add to My Library"}
                        </button>
                      )}

                      <button
                        onClick={() => toggleComments(act)}
                        className="bn-sys text-[11px] hover:underline"
                      >
                        {expandedComments[targetKey] ? "Hide comments" : "Discussion / Comments"}
                      </button>
                    </div>

                    {/* Comments Thread */}
                    {expandedComments[targetKey] && (
                      <div className="mt-3 bg-frame rounded-chip p-4 space-y-3">
                        <div className="space-y-2">
                          {(commentsMap[targetKey] || []).map((c: any) => (
                            <div key={c.id} className="text-xs border-b border-hairline pb-2 last:border-b-0">
                              <span className="font-semibold">{c.author_name}</span>: {c.body}
                              <div className="text-[9px] text-graphite mt-0.5">
                                {new Date(c.created_at).toLocaleDateString()}
                              </div>
                            </div>
                          ))}
                          {(commentsMap[targetKey] || []).length === 0 && (
                            <p className="bn-sys text-[10px] text-graphite">No comments yet. Start the discussion!</p>
                          )}
                        </div>

                        {/* Add Comment */}
                        <div className="flex gap-2 mt-2">
                          <input
                            type="text"
                            placeholder="Add a comment..."
                            value={newCommentBody[targetKey] || ""}
                            onChange={(e) =>
                              setNewCommentBody((prev) => ({ ...prev, [targetKey]: e.target.value }))
                            }
                            className="flex-1 rounded border border-hairline bg-card px-2 py-1 text-xs outline-none focus:shadow-halo"
                          />
                          <button
                            onClick={() => postComment(act)}
                            className="rounded px-3 py-1 text-xs font-semibold text-canvas bg-ink hover:opacity-90"
                          >
                            Post
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>

          {/* Right: Public catalog list */}
          <aside className="space-y-6">
            <div className="bn-polaroid p-6">
              <h3 className="bn-sys border-b border-hairline pb-2 font-semibold">Featured Notebooks</h3>
              <ul className="mt-3 space-y-3">
                {publicNotebooks.map((nb) => (
                  <li key={nb.id} className="text-xs space-y-1">
                    <strong className="font-display font-semibold block">{nb.title}</strong>
                    <span className="bn-sys">{nb.source_count || 0} sources</span>
                    <button
                      onClick={() => handleClone("notebook", nb.id)}
                      disabled={cloningId === nb.id}
                      className="text-[9px] mt-1 block hover:underline text-prism"
                      style={{ color: "var(--bn-accent-2)" }}
                    >
                      {cloningId === nb.id ? "Adding..." : "Clone Catalog Notebook"}
                    </button>
                  </li>
                ))}
                {publicNotebooks.length === 0 && (
                  <p className="bn-sys text-[10px] text-graphite">No notebooks shared yet.</p>
                )}
              </ul>
            </div>

            <div className="bn-polaroid p-6">
              <h3 className="bn-sys border-b border-hairline pb-2 font-semibold">Public Documents</h3>
              <ul className="mt-3 space-y-3">
                {publicDocuments.map((doc) => (
                  <li key={doc.id} className="text-xs space-y-1">
                    <strong className="font-display font-semibold block">{doc.title}</strong>
                    <button
                      onClick={() => handleClone("document", doc.id)}
                      disabled={cloningId === doc.id}
                      className="text-[9px] mt-1 block hover:underline text-prism"
                      style={{ color: "var(--bn-accent-2)" }}
                    >
                      {cloningId === doc.id ? "Adding..." : "Add to Library"}
                    </button>
                  </li>
                ))}
                {publicDocuments.length === 0 && (
                  <p className="bn-sys text-[10px] text-graphite">No documents shared yet.</p>
                )}
              </ul>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
