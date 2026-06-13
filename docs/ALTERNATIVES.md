# BOOK.NOTE — Provider Audit & Alternatives Matrix

> The brief's instruction: *"Use the blueprint as a map, not a cage. Preserve the destination,
> but improve the route."* This document is the audit of every tool/API the two blueprints
> recommended, the decision made for this scaffold, and the swap path for each. Every row maps
> to an adapter in `src/lib/adapters/` — swapping is an env-var change plus (at most) one new
> provider file, never an app rewrite.

**Legend:** ✅ KEEP (used now) · 🔁 REPLACED (cheaper/simpler chosen) · ⏸️ DELAYED (post-revenue) · 🔀 OPTIONAL (env-switchable)

---

## 1. Decision summary

| # | Function | Blueprint suggestion | Decision | What this scaffold ships | Swap path |
|---|---|---|---|---|---|
| 1 | Web framework | Next.js + TS + Tailwind + shadcn/ui | ✅ KEEP (minus shadcn) | Next.js 14 App Router + TS + Tailwind; hand-rolled components on design tokens | Add shadcn/ui later if you want its primitives — tokens already map |
| 2 | Auth / DB / Storage | Supabase | ✅ KEEP | Supabase Auth (magic link), Postgres, Storage, RLS | Self-host Supabase OSS or move to raw Postgres + S3; storage adapter isolates it |
| 3 | Vector DB | Pinecone Serverless / Qdrant / Elasticsearch | 🔁 REPLACED → **pgvector** | pgvector in the same Postgres, HNSW index, hybrid RRF in SQL (`hybrid_search_chunks`) | `VECTOR_PROVIDER` adapter; Qdrant impl is a drop-in when you outgrow one DB (~millions of chunks) |
| 4 | LLM | Claude 3.5 Sonnet / GPT-4o / OpenAI Responses API | ✅ KEEP (Anthropic, current models) | `claude-sonnet-4-6` (smart tier) + `claude-haiku-4-5` (fast tier) via `LLM_PROVIDER` | OpenAI impl included; self-hosted Llama/DeepSeek via vLLM = one new adapter file |
| 5 | Embeddings | OpenAI text-embedding-3-small / Gemini / bge-large | ✅ KEEP (OpenAI small) | `text-embedding-3-small` @ 1536d — cheap (~$0.02/1M tokens), stable | Gemini impl included. ⚠️ Swapping embeddings means re-embedding the whole corpus (vectors aren't compatible across models) — see ARCHITECTURE.md |
| 6 | OCR / parsing | Unstructured.io / LlamaParse / Tika / GPT-4o Vision | 🔁 REPLACED → **local-first free** | `unpdf` (PDF) + `mammoth` (DOCX) + plain text/MD/EPUB handling, in-process, $0 | `OCR_PROVIDER=unstructured` flips to the hosted API for messy scans; Tesseract/Marker = future adapter |
| 7 | TTS | ElevenLabs Multilingual v2 / Cartesia | 🔁 REPLACED for MVP → **browser speechSynthesis** ($0) | `/api/voice/tts` returns 204 → client falls back to the Web Speech API | `TTS_PROVIDER=elevenlabs` + key = premium narration, zero code changes. ⏸️ Pay for it post-revenue; it's the right call for Creator Pack quality |
| 8 | STT | Whisper-large-v3 streaming WebSocket | 🔁 REPLACED for MVP → **browser Web Speech API** ($0) | Voice orb uses on-device recognition | `STT_PROVIDER=whisper` for server-side accuracy; faster-whisper self-host = future adapter |
| 9 | Payments | Stripe | ✅ KEEP | Checkout + webhook, Pro subscription + Creator Pack one-time | Lemon Squeezy is the simpler-tax alternative if needed; isolated in `src/lib/stripe.ts` |
| 10 | Orchestration | LangChain / LlamaIndex | 🔁 REPLACED → **none** | ~300 lines of direct retrieval code (`src/lib/rag/`) — fewer deps, full control, easier debugging | Add a framework only if you build complex agent graphs later |
| 11 | Background jobs | Celery + Redis / FastAPI workers | 🔁 REPLACED → **serverless route** | `/api/ingest` with `maxDuration: 300`, idempotent re-runs | Supabase Edge Functions / QStash / Inngest when files get huge — section in ARCHITECTURE.md |
| 12 | Search infra | Elasticsearch v8+ | 🔁 REPLACED → **Postgres FTS** | Generated `tsvector` column + GIN index fused with dense vectors via RRF | Only revisit at serious scale; pgvector+FTS covers a personal-library product for a long time |
| 13 | Analytics | PostHog | ⏸️ DELAYED | `usage_events` table captures the core product analytics for free | Add PostHog snippet when you need funnels/retention dashboards |
| 14 | Structured outputs | OpenAI Structured Outputs / Instructor+Pydantic | 🔁 REPLACED → **prompt-enforced JSON + zod** | Output prompts demand strict JSON; zod validates at the boundary | Anthropic tool-use schema enforcement is a small upgrade inside the LLM adapter |
| 15 | Deployment | Vercel + Supabase hosted | ✅ KEEP | BUILD_GUIDE covers the Vercel deploy | Any Node host works; no Vercel-only APIs used |
| 16 | Public-domain catalog | Project Gutenberg seeding (10k texts) | ⏸️ DELAYED (Phase 2) | Schema supports it (documents are per-user; a shared-catalog flag is a one-column migration) | Gutenberg/Standard Ebooks/Internet Archive OL — all legally clean; pipeline sketch in ARCHITECTURE.md |
| 17 | Resume.Beer bridge | Modular integration | 🔀 OPTIONAL (shipped lightweight) | `resume_bridge` output kind + prompt already in `src/lib/rag/prompts.ts` | Grows into Career Pack; gated by Stripe plan when ready |
| 18 | Offline / Nomad | Gemma + local stack | ⏸️ DELAYED (Phase 4) | Adapter interfaces are the contract: local Gemma (LLM), faster-whisper (STT), Kokoro-82M (TTS), SQLite-vec (vector) each slot in | Build only after the cloud product earns trust — per the blueprint's own launch order |

---

## 2. Cost picture (free-first MVP as shipped)

| Service | MVP cost | What triggers spend |
|---|---|---|
| Supabase | $0 (free tier: 500MB DB, 1GB storage) | ~Hundreds of active users → $25/mo Pro |
| Vercel | $0 (hobby) | Team/commercial → $20/mo |
| Anthropic API | Pay-per-use only | ~$0.003–0.01 per grounded chat on the fast/smart split |
| OpenAI embeddings | Pay-per-use only | ~$0.001 per average book ingested |
| OCR, TTS, STT | $0 (local/browser) | Only when you flip env vars to hosted providers |
| Stripe | $0 fixed | 2.9% + 30¢ per transaction |

The seven cost-control levers (model routing, batching, caching, chunk budgets, local
processing, free tiers, plan limits) are detailed in `docs/ARCHITECTURE.md §Cost control`.

## 3. Legal guardrails (carried through the build)

- **User uploads only** in v1 — the user asserts rights to what they upload (storage is
  private-bucket, per-user RLS; nothing is shared or redistributed).
- **Public-domain only** for the Phase 2 catalog: Project Gutenberg (US PD), Standard
  Ebooks (PD + CC0 typography), open-access papers (check per-paper CC license),
  government documents (US federal = PD).
- No scraping of protected books, no paywall bypass, no shadow-library sources — ever.
- ⚠️ *Needs verification at integration time:* current Gutenberg robot-access policy and
  rate limits, plus per-source CC license terms for any open-access corpus you add.
  Pricing/limits cited above for Supabase, Anthropic, and OpenAI should be re-checked
  against official pricing pages before launch — they change.
