# BOOK.NOTE — Cost Control & Free-First Strategy

> "Use the blueprint as a map, not a cage. Preserve the destination, improve the route."

The architecture is adapter-first so every paid service is a config flag, not a rewrite. This doc is the blueprint audit: what to keep, replace, delay, or make optional — and the swap path for each.

⚠️ Pricing changes constantly. Nothing here quotes dollar figures — verify current pricing pages before committing a card. License notes reflect each project's published license; re-verify before commercial launch.

## Blueprint audit — keep / replace / delay

| Function | Blueprint pick | Verdict for MVP | Free / open alternative (swap later or now) | License notes |
|---|---|---|---|---|
| PDF/DOCX parsing | Unstructured.io API, LlamaParse | **Replace now** | `unpdf` + `mammoth` (already wired in `/api/ingest`); Apache Tika or Marker self-hosted for hard docs | Tika: Apache-2.0. Marker: check current license — has commercial-use terms to verify |
| OCR for scans | GPT-4o Vision / Unstructured | **Delay** — most user uploads are digital PDFs | Tesseract (Apache-2.0) behind `ocr/local.ts`; paid vision API only as fallback flag | Tesseract: Apache-2.0 ✅ |
| Embeddings | OpenAI / Gemini hosted | **Keep for MVP** (speed) | `bge` or `gte` family via self-hosted inference later; pgvector column dim must match | BGE models: check model card (most MIT/Apache) |
| Vector DB | Pinecone / Qdrant | **Replace now** | pgvector in Supabase Postgres (already the default) | PostgreSQL license ✅ |
| LLM inference | Claude / GPT-4o | **Keep** — quality is the product | Route `fast` tier to cheapest capable model; open-weights via vLLM only post-revenue (ops cost is real) | — |
| STT | Whisper API | **Keep, meter it** | faster-whisper self-hosted (MIT); browser Web Speech API as free input path | faster-whisper: MIT ✅ |
| TTS | ElevenLabs / Cartesia | **Make optional/metered** — biggest per-user cost risk | Kokoro-82M self-hosted (verify current license); browser speechSynthesis as free tier voice | Verify Kokoro license before commercial use |
| Auth/DB/Storage | Supabase | **Keep** | Self-host Supabase later if needed | Apache-2.0 core ✅ |
| Payments | Stripe | **Keep** | No serious free alternative worth the risk | — |
| Analytics | PostHog | **Keep free tier** | Self-host PostHog later | MIT core ✅ |
| Frontend | Next.js/Tailwind/shadcn | **Keep** | Already free | MIT ✅ |
| Catalog content | — | **Phase 2** | Project Gutenberg (public domain), Standard Ebooks (check per-book notes), arXiv/PubMed OA, federal gov docs | Public domain ≠ the ebook file's added material — verify per source |

## Per-user cost levers (implemented or stubbed in code)
1. **Tier routing** — `fast` vs `smart` in the LLM adapter. Titles, classification, search explainers never touch the premium model.
2. **Chunk budget** — retrieval caps context at top-k with token ceiling (`src/lib/rag/retrieve.ts`), not "stuff the window."
3. **Embedding cache** — chunks embed once at ingest; queries are the only runtime embedding cost.
4. **Output cache** — `outputs` table IS the cache: same doc + same kind + same persona = serve stored row, don't regenerate.
5. **TTS metering** — `usage_events` gates voice minutes per plan; free tier gets browser speechSynthesis.
6. **Batch ingest** — embed chunks in batched API calls, not per-chunk.
7. **Free-tier ceilings** — uploads/chats/voice per plan enforced in `src/lib/usage.ts` before any paid API is called.

## Legal guardrails (the not-a-Scribd-clone rules)
- v1 is **private user uploads only**. No shared catalog, no public re-distribution of uploaded files.
- Never ingest from piracy sources, paywalled scrapes, or "shadow library" corpora.
- Phase-2 catalog: public domain + open-access + government works only, with per-source license records in `documents.metadata`.
- User uploads: ToS states the user affirms they have the right to process the file; processing is for that user's private use.
