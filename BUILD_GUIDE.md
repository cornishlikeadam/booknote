# BOOK.NOTE — BUILD GUIDE (A–Z)

From zero to a running app. Steps A–F get you a working local build with **only free services**. G–I add payments and deploy.

---

## A. Prerequisites

- Node.js 20+ and npm
- A [Supabase](https://supabase.com) account (free tier works)
- API key for at least one LLM provider (Anthropic or OpenAI)
- An OpenAI key **or** Gemini key for embeddings (OpenAI key can do both LLM + embeddings + Whisper)

## B. Install

```bash
npm install
cp .env.example .env.local
```

## C. Supabase setup (~10 minutes)

1. Create a new Supabase project.
2. **Project Settings → API**: copy into `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (service_role — keep secret, server-only)
3. **SQL Editor → New query**: paste the entire contents of `supabase/migrations/0001_init.sql` and run it. This creates:
   - all tables (profiles, documents, chunks, conversations, messages, outputs, usage_events)
   - the pgvector extension + HNSW index
   - `match_chunks` and `hybrid_search_chunks` (RRF) functions
   - row-level security on everything
   - the private `documents` storage bucket with per-user policies
3b. **SQL Editor → New query**: paste the entire contents of `supabase/migrations/0002_notebooks.sql` and run it. This adds the **Notebooks** feature (multi-source workspaces + Studio outputs: Audio Overview, Mind Map, Study Guide, FAQ, Quiz, Briefing):
   - `notebooks` and `notebook_sources` tables + RLS
   - `notebook_id` columns on `conversations` and `outputs`
4. **Authentication → Providers**: make sure Email is enabled (magic links are on by default).
5. **Authentication → URL Configuration**: add `http://localhost:3000/auth/callback` to redirect URLs.

## D. AI provider keys

Minimum viable configuration (one OpenAI key covers everything):

```env
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
EMBEDDING_PROVIDER=openai
```

Recommended configuration (Claude for answers, OpenAI for embeddings):

```env
LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...        # embeddings only
EMBEDDING_PROVIDER=openai
```

Leave `OCR_PROVIDER=local`, `TTS_PROVIDER=none`, `STT_PROVIDER=browser` — these are the free, zero-key defaults.

## E. Run

```bash
npm run dev
```

Open http://localhost:3000 → sign in by magic link → you land in `/library`.

## F. Smoke test (do these in order)

1. Drop a text-based PDF onto the upload card. Watch the scan-line run; the card flips to "ready".
2. Open it → ask a question in the chat panel → verify the answer streams and citation slips appear with page numbers.
3. Click **Summary** → verify a JSON-structured summary renders.
4. Click **read aloud** on an answer → browser voice speaks it.
5. Go to `/search` → type an idea (not a keyword) → verify grouped passages return.
6. Toggle **chronicle** in the library header → the NVH dark theme applies.
7. Go to `/notebooks` → create a notebook → add 1-2 documents as sources → chat across them → click **Audio Overview**, **Mind Map**, **Study Guide**, **FAQ**, and **Quiz** in the Studio panel and confirm each renders.

If a scanned (image-only) PDF returns "No extractable text," that's expected on the free local parser — set `OCR_PROVIDER=unstructured` with an API key for scans.

## G. Stripe (when you're ready to charge)

1. Create one product in the Stripe dashboard:
   - **Pro** — recurring monthly price → copy price ID to `STRIPE_PRICE_PRO_MONTHLY`
2. Copy your secret key to `STRIPE_SECRET_KEY`.
3. Local webhook testing:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   Copy the printed signing secret to `STRIPE_WEBHOOK_SECRET`.
4. In production, add a webhook endpoint at `{your-domain}/api/stripe/webhook` for events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`.
5. Test: `/billing` → Upgrade to Pro → pay with card `4242 4242 4242 4242` → `billing_customers` and `billing_subscriptions` record the Stripe customer/subscription state.

## H. Deploy (Vercel)

1. Push to GitHub. Import the repo in Vercel.
2. Add every variable from `.env.local` to Vercel project settings.
3. Set `NEXT_PUBLIC_APP_URL` to your production URL.
4. In Supabase **Authentication → URL Configuration**, add `https://your-domain/auth/callback`.
5. Note: `/api/ingest` sets `maxDuration = 300`. On Vercel Hobby the cap is 60s — large books may need the Pro plan, or move ingestion to a Supabase Edge Function / background queue (see ARCHITECTURE.md → "Scaling ingestion").

## I. Post-launch hardening checklist

- [ ] Add PostHog (or similar) for activation/retention events
- [ ] Move ingestion to a background queue for >100-page books
- [ ] Add rate limiting on `/api/chat` per IP (in addition to per-user)
- [ ] Re-embedding script if you ever change `EMBEDDING_PROVIDER`
- [ ] Nightly Supabase backup verification
- [ ] Sentry or equivalent error tracking on API routes

## Common errors

| Symptom | Fix |
|---|---|
| `relation "chunks" does not exist` | Migration not run — see step C3 |
| `hybrid search failed` | pgvector extension missing, or embedding dimension mismatch (`EMBEDDING_DIMENSIONS` must equal the `vector(1536)` in the migration) |
| 401 on every API call | Cookie/session issue — confirm middleware.ts is at repo root and redirect URL is registered |
| Upload succeeds, ingest 500s | Check `SUPABASE_SERVICE_ROLE_KEY` is the service key, not anon |
| Stripe webhook 400 | Wrong `STRIPE_WEBHOOK_SECRET` for the environment |

---

## J. Design workflow (the separate design piece)

1. Open `design/polaroid-holo.html` directly in a browser — no server needed.
2. Flip between **Polaroid Holo** (light) and **NVH** (dark), edit colors/radius/motion live in the Token Control Deck.
3. When it feels right, click **Copy tokens as CSS** and paste the block into `src/styles/design-tokens.css` (replacing the matching `:root` values).
4. The whole app restyles from that one file — components read CSS variables, Tailwind reads the variables, nothing else changes.
