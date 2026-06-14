# HANDOFF — BOOK.NOTE

Status snapshot for whoever (or whatever) picks this folder up next — including an AI coding tool wired up to GitHub/Vercel.

## What this is

BOOK.NOTE: a Next.js 14 + TypeScript + Tailwind app for chatting with your documents (grounded answers with citations, semantic search, generated study materials, voice), plus a new **Notebooks** feature — multi-document workspaces with a "Studio" panel that generates Audio Overviews (podcast-style), Mind Maps, Study Guides, FAQs, Quizzes, and Briefing Docs. Conceptually, Notebooks is BOOK.NOTE's version of NotebookLM's notebooks/Studio.

## Current state

- **Runs in mock mode right now** — `npm install && npm run dev`, no external services required. `npx tsc --noEmit` passes clean.
- Mock mode uses a JSON file (`mock_db.json`, gitignored) as a fake database and a canned LLM that generates plausible demo content. Good for clicking through the UI; **not** wired to real AI or real persistence.
- Not yet a git repo (no `.git` here). Nothing has been pushed anywhere.

## To make this a real, deployable product

This is documented in full in **[BUILD_GUIDE.md](./BUILD_GUIDE.md)** (steps A–J). Short version:

1. `cp .env.example .env.local` and fill in:
   - A [Supabase](https://supabase.com) project's URL + anon key + service role key (required — this is the real database/auth/storage, replacing mock mode).
   - One LLM key (Anthropic or OpenAI) — this replaces the canned mock responses with real AI.
   - An embeddings key (OpenAI or Gemini) for semantic search / RAG.
2. In the Supabase SQL editor, run the migrations in order:
   - `supabase/migrations/0001_init.sql` (core schema: documents, chunks, chat, RLS, pgvector)
   - `supabase/migrations/0002_notebooks.sql` (Notebooks + Studio outputs)
   - `supabase/migrations/0003_social_feed.sql` (social feed tables, if you are keeping that feature)
   - `supabase/migrations/0004_billing.sql` (Stripe billing customer/subscription state)
3. `npm run dev` and smoke-test using BUILD_GUIDE.md section F (includes a Notebooks/Studio checklist).

Once `NEXT_PUBLIC_SUPABASE_URL` is set, mock mode automatically turns off (`isMockMode()` in `src/lib/supabase/mockDbServer.ts`) — no code changes needed.

## Push to GitHub + deploy to Vercel

1. `git init`, `git add -A`, `git commit -m "BOOK.NOTE + Notebooks/Studio"`, create a repo on GitHub, then `git remote add origin <url> && git push -u origin main`.
2. In Vercel: "Import Git Repository" → select the repo → add every variable from `.env.local` to the Vercel project's Environment Variables → deploy.
3. Set `NEXT_PUBLIC_APP_URL` to the production URL, and in Supabase **Authentication → URL Configuration** add `https://<your-domain>/auth/callback`.
4. Note: `/api/ingest` and `/api/notebooks/[id]/outputs` set `maxDuration` above 60s — Vercel Hobby caps functions at 60s, so large documents/Studio generations may need the Pro plan (see BUILD_GUIDE.md → H).

Full details, Stripe setup, and a common-errors table: **[BUILD_GUIDE.md](./BUILD_GUIDE.md)**.

## What to read next

- [`README.md`](./README.md) — repo map, stack, design system.
- [`BUILD_GUIDE.md`](./BUILD_GUIDE.md) — the A–Z setup/deploy guide.
- [`docs/WHATS_NEW_NOTEBOOKS.md`](./docs/WHATS_NEW_NOTEBOOKS.md) — plain-language tour of the new Notebooks/Studio feature.
- [`docs/SOCIAL_FEED_ROADMAP.md`](./docs/SOCIAL_FEED_ROADMAP.md) — proposed next feature: a public feed where people upload, follow each other, and comment on books/notebooks (Scribd/Everand/Fable-inspired).
