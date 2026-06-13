# Roadmap: a social feed for BOOK.NOTE

This is a planning document, not yet implemented. It sketches how BOOK.NOTE could grow from "a private tool for your own documents" into a place where people upload books/notes, follow each other, and comment on what they're reading — inspired by Scribd/Everand and Fable.

## What Scribd/Everand and Fable actually do

**Scribd (now branded Everand)** is subscription-driven — roughly 92% of its revenue comes from recurring memberships, paid out to publishers per read, similar to how Netflix licenses shows. Its lesser-known engine is **user-generated content**: people upload their own documents (papers, sheet music, presentations, study guides), which drives huge organic search traffic ("how to..." documents ranking on Google), and that traffic funnels into subscription signups. Everand has recently been moving from a fully "unlimited" model toward credit-based tiers (a set number of premium titles per month per plan).

**Fable** is the social layer on top of reading: a feed of what friends are reading, rating, and writing about; the ability to follow people and their book lists; in-book highlights, comments, and reactions shared with others; and book clubs with chapter-by-chapter discussion threads. Everand and Fable recently combined into a shared subscription, pairing Everand's catalog/UGC engine with Fable's social graph.

The pattern worth borrowing: **uploads create content → content creates a feed → the feed creates follows and comments → follows and comments create a reason to come back daily.**

## What this could look like in BOOK.NOTE

BOOK.NOTE's core idea — your documents, your AI-generated study materials, your notebooks — is private by design. A social layer would sit *alongside* that as something a user opts into per item, not a default.

A rough shape:

- **Public profile** — a user can turn on a profile page listing the documents and notebooks they've chosen to make public, plus the Studio outputs (study guides, mind maps, briefings, audio overviews) they've generated from them. This is the "shelf" people browse.
- **Follow graph** — users follow other users (or specific notebooks/shelves). A `follows` table (`follower_id`, `followee_id`) is enough to start.
- **Feed** — an activity stream built from events: "X published a notebook on _Topic_", "X generated a Study Guide for _Document_", "X commented on _Notebook_". Initially this can be a simple `activity_events` table queried per-follower; a dedicated feed service only matters at real scale.
- **Comments & reactions** — threaded comments on a public document, notebook, or a specific Studio output (e.g., commenting on someone's Mind Map or Quiz), plus lightweight reactions. This maps naturally onto the existing `outputs` and `notebooks` tables — a `comments` table with a polymorphic `target_type`/`target_id` pair.
- **"Local public server"** — read as: a community instance where uploaded files and their generated companions (summaries, mind maps, audio overviews) live on a shared server that members of that community can browse and discuss, rather than a single global catalog. This fits BOOK.NOTE's existing per-user Supabase storage model — it's the *visibility* and *feed* layer that's new, not the storage layer.

## A possible phased plan

1. **Public notebooks (read-only)** — a toggle on a notebook makes its sources' titles, description, and Studio outputs viewable via a shareable link. No accounts needed to view. This alone gets you the "Scribd UGC" effect (shareable, linkable study materials) without any social graph work.
2. **Profiles + follow** — opt-in public profile pages, a `follows` table, and a "Discover" page listing recently published public notebooks.
3. **Feed** — a per-user feed assembled from people you follow, surfaced on `/feed` (new route alongside `/library` and `/notebooks`).
4. **Comments & reactions** — on public notebooks and Studio outputs, with the same citation-aware rendering already used in chat (`[[cite:CHUNK_ID]]`), so comments can reference a specific passage.
5. **Book clubs (optional, later)** — a shared notebook multiple people can co-chat in, with a discussion thread per Studio output — directly analogous to Fable's chapter rooms.

## The big caveat: copyright

Scribd/Everand's UGC model works at their scale because they have licensing deals and DMCA infrastructure for the catalog side, and UGC is mostly original or fair-use material (study guides, presentations, sheet music). BOOK.NOTE's README is explicit that it's "private-uploads-first... not a licensed-catalog play." A public feed should default to sharing **derived materials a user generated** (their own summaries, mind maps, study guides — original work) rather than encouraging redistribution of copyrighted source PDFs. The phased plan above is ordered so step 1 (publish *outputs*, optionally with snippets/citations rather than full source files) is the safest starting point, with full-document sharing deferred until there's a takedown/reporting flow.

## Schema sketch (new tables, additive to `0002_notebooks.sql`)

- `profiles.is_public boolean default false`, `profiles.handle text unique`
- `follows (follower_id, followee_id, created_at)`
- `notebooks.is_public boolean default false`, `notebooks.share_slug text unique`
- `comments (id, target_type, target_id, author_id, body, created_at)`
- `activity_events (id, actor_id, verb, target_type, target_id, created_at)` — feed source

All of these are additive and RLS-friendly: private data stays governed by the existing `owner = auth.uid()` policies, and public rows get a parallel `select using (is_public = true)` policy.

---

### Sources

- [Scribd is discontinuing its unlimited subscription model — Good e-Reader](https://goodereader.com/blog/e-book-news/scribd-is-discontinuing-its-unlimited-subscription-model)
- [Everand and Fable launch a single shared subscription — PR Newswire](https://www.prnewswire.com/news-releases/everand-and-fable-launch-a-single-shared-subscription-302788169.html)
- [How Does Scribd Company Work? — Business Model Canvas Template](https://businessmodelcanvastemplate.com/blogs/how-it-works/scribd-how-it-works)
- [Fable: Track & Discuss Books — App Store](https://apps.apple.com/us/app/fable-track-discuss-books/id1488170618)
- [Fable Social Reading App Moves Beyond Book Club — Good e-Reader](https://goodereader.com/blog/technology/fable-social-reading-app-moves-beyond-book-club)
