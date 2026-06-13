# BOOK.NOTE — System Architecture

## Principle

> "Use the blueprint as a map, not a cage. Preserve the destination, but improve the route."

The product vision (private uploads → grounded chat → semantic search → tailored outputs → voice) is preserved exactly from the founder blueprint. The route is optimized: **one database for everything** (Supabase Postgres + pgvector), **free-first defaults** on every provider, and a **7-adapter abstraction layer** so any paid service can be swapped without refactoring.

## Data flow

```
upload (file) ──► /api/upload ──► Storage (documents/{uid}/{docId}/file)
                                  documents row (status: uploaded)
                                        │
                  /api/ingest ◄─────────┘
                       │
        1. OCR adapter parses → pages[]
        2. Chunker: recursive split, ~1024 tokens, 15% overlap
        3. Embedding adapter: batched (64/call)
        4. chunks rows: content + page + section + embedding + tsvector
                       │ (status: ready)
                       ▼
   ┌────────────── retrieval layer ───────────────┐
   │  hybrid_search_chunks() in Postgres:          │
   │  dense cosine (HNSW) ⊕ full-text rank,        │
   │  fused with Reciprocal Rank Fusion (k=60)     │
   └───────┬───────────────────────────┬───────────┘
           ▼                           ▼
     /api/chat (SSE)              /api/search
     grounded answer +            grouped passages
     [[cite:chunk_id]] →          per document
     numbered citation slips
           │
           ▼
     /api/outputs — same retrieval, different prompt per kind
     (summary | study_notes | action_steps | script | flashcards |
      outline | narration | resume_bridge)
```

## The adapter layer (swap plan)

| Adapter | Default | Alternates wired | Future drop-ins |
|---|---|---|---|
| `adapters/llm` | Anthropic Claude (smart=Sonnet, fast=Haiku) | OpenAI | vLLM/self-hosted Llama via the same interface |
| `adapters/embeddings` | OpenAI text-embedding-3-small @1536d | Gemini embedding @1536d | bge-large via TEI server |
| `adapters/ocr` | Local (unpdf + mammoth) — free | Unstructured API | Marker, Tesseract worker |
| `adapters/tts` | none → browser speechSynthesis — free | ElevenLabs | Kokoro-82M self-hosted |
| `adapters/stt` | browser Web Speech API — free | OpenAI Whisper | faster-whisper self-hosted |
| `adapters/vector` | pgvector (hybrid RRF in SQL) | — | Qdrant, Pinecone |
| `adapters/storage` | Supabase Storage | — | S3, R2 |

**Rule:** UI and RAG code import only from `adapters/*/index.ts`. Provider files never leak upward.

**Embedding swap caveat:** vectors from different models are not comparable. Changing `EMBEDDING_PROVIDER` after launch requires re-embedding the library (delete chunks → re-run `/api/ingest` per document).

## Cost-control strategy (built in, not aspirational)

1. **Model routing** — `tier: "fast" | "smart"` on the LLM adapter. Titles, classification, simple transforms go to the cheap model; synthesis goes to the smart model.
2. **Retrieval-bounded generation** — outputs never stuff a whole book into context; they retrieve the top 8–12 chunks (≈10–12k tokens max per call).
3. **Batched embeddings** — 64 chunks per API call at ingestion.
4. **Free-tier voice** — browser TTS/STT by default; ElevenLabs/Whisper are Pro-gated upgrades.
5. **Free local parsing** — digital-native PDFs/DOCX parse at $0; only scans need the paid OCR path.
6. **Plan limits** — `lib/usage.ts` enforces uploads + chats/day per plan; every AI call writes a `usage_events` row so unit economics are queryable from day one.
7. **Idempotent ingest** — re-running ingest deletes and replaces chunks; no double-paying for embeddings on retries... but cache wins: a re-upload of an identical file can short-circuit on byte hash (TODO marked for phase 2).

## Security model

- RLS on every table: `owner = auth.uid()`.
- Storage policy: first path folder must equal `auth.uid()`.
- Service-role key used only in server-side admin client (webhooks, ingestion); never shipped to the browser.
- All API routes re-verify the session before touching data.

## Scaling ingestion (when books get big)

The MVP runs ingest in a request handler (fine to ~100 pages on Vercel Pro). The upgrade path, in order:

1. Supabase Edge Function triggered by a `documents` insert — removes the serverless time cap.
2. A `jobs` table + cron worker (poor-man's Celery) for retries and progress.
3. Dedicated worker (Railway/Fly) running Marker for high-fidelity scan conversion — only if scan-heavy users show up.

## Phase map

| Phase | Scope | Status in this repo |
|---|---|---|
| 1 — Intelligence layer | Upload → ingest → grounded chat → search → outputs → voice → billing | **Built** |
| 2 — Catalog | Public-domain pipeline (Gutenberg/Standard Ebooks seed), shared library UX | Schema-ready (`documents.source`) |
| 3 — Resume.Beer bridge | Career-doc mode | Prompt shipped (`resume_bridge` output kind); productize as a pack |
| 4 — Offline / Nomad | Local Gemma + faster-whisper + Kokoro on a flash drive/tablet | Adapter interfaces already match; see ALTERNATIVES.md |
