# BOOK.NOTE

**Talk to your library.** Upload books, PDFs, scans, notes, and documents. Ask questions with cited answers, search by meaning, generate tailored outputs (summaries, study notes, scripts, flashcards), and listen by voice.

Private-uploads-first by design — this is an intelligence layer over **your own documents**, not a licensed-catalog play. Public-domain seeding (Project Gutenberg) is a phase-2 pipeline.

## Stack

| Layer | Choice | Swappable via |
|---|---|---|
| Frontend | Next.js 14 (App Router) + TypeScript + Tailwind | — |
| Backend / Auth / DB / Storage | Supabase (Postgres + pgvector + Storage + magic-link auth) | `lib/adapters/storage`, `lib/adapters/vector` |
| LLM | Claude (default) or GPT-4o | `LLM_PROVIDER` env |
| Embeddings | OpenAI text-embedding-3-small (default) or Gemini | `EMBEDDING_PROVIDER` env |
| OCR / parsing | Local (unpdf + mammoth, free) or Unstructured API | `OCR_PROVIDER` env |
| TTS | Browser speechSynthesis (free) or ElevenLabs | `TTS_PROVIDER` env |
| STT | Browser Web Speech API (free) or Whisper | `STT_PROVIDER` env |
| Payments | Stripe (Pro subscription + add-on packs) | — |

Every external provider sits behind an adapter in `src/lib/adapters/` — swap any of them by changing one env var, without touching the RAG layer or UI.

## Quickstart

```bash
npm install
cp .env.example .env.local        # fill in Supabase keys at minimum
# run supabase/migrations/0001_init.sql in the Supabase SQL editor
npm run dev
```

Full setup, including Supabase, Stripe, and deploy: see **[BUILD_GUIDE.md](./BUILD_GUIDE.md)**.

## Repo map

```
booknote/
├── BUILD_GUIDE.md           ← A–Z setup: Supabase → keys → Stripe → deploy
├── docs/
│   ├── ARCHITECTURE.md      ← system design, data flow
│   ├── API_MAP.md           ← every endpoint, request/response shapes
│   ├── DATABASE.md          ← schema, hybrid RRF search, RLS model
│   ├── PROMPT_PACK.md       ← all 10 product prompts mapped to routes
│   ├── COST_CONTROL.md      ← keep/replace/delay audit + free-first swap paths
│   └── LAUNCH_PLAN.md       ← 90-day build order, what NOT to build yet
├── design/
│   ├── polaroid-holo.html   ← STANDALONE design playground — open in a browser & play
│   └── DESIGN_SYSTEM.md     ← Polaroid Holo / NVH language, tokens, signature components
├── supabase/migrations/     ← full schema: pgvector, RLS, hybrid RRF search
├── src/
│   ├── styles/design-tokens.css  ← THE design file — restyle the app here
│   ├── lib/adapters/        ← 7 swappable provider adapters
│   ├── lib/rag/             ← chunker, retrieval, prompt pack
│   ├── app/api/             ← upload, ingest, chat (SSE), search, outputs, voice, stripe
│   ├── app/                 ← landing, login, library, reader, search, billing
│   └── components/          ← Polaroid cards, scan-line dropzone, voice orb, chat panel
└── middleware.ts            ← auth-protected routes
```

## Working with AI coding assistants

This repo is structured to be dropped into Cursor / Claude Code / Antigravity. The architecture docs in `docs/` are written to serve as context for an assistant — point it at `docs/ARCHITECTURE.md` plus the relevant adapter before asking for changes.

## License & content guardrails

User uploads only. No scraping, no paywall bypass, no copyrighted catalog ingestion. The phase-2 catalog pipeline targets public-domain sources (Project Gutenberg, Standard Ebooks, open-access papers) exclusively.
