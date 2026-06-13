# BOOK.NOTE — API Map

All routes require a Supabase session cookie unless noted. Errors return `{ "error": string }` with an appropriate status.

## POST /api/upload
`multipart/form-data` with `file` (.pdf .docx .txt .md .epub, ≤50 MB)
→ `{ "documentId": uuid }`
Enforces per-plan upload limits (429-style 400 on limit).

## POST /api/ingest
`{ "documentId": uuid }`
Parses → chunks → embeds → indexes. Sets document status `processing → ready | error`.
→ `{ "ok": true, "chunks": n, "pages": n }`

## POST /api/chat  (SSE stream)
`{ "query": string, "documentIds"?: uuid[], "conversationId"?: uuid }`
Stream events:
```
data: {"delta": "text fragment"}
data: {"done": true, "text": "final text with [n] markers",
       "citations": [{"n":1,"chunk_id":"...","document_id":"...",
                      "title":"...","page":12,"snippet":"..."}],
       "conversationId": "uuid"}
```
Omit `documentIds` (or pass several) for cross-book synthesis — the system prompt switches automatically. Daily chat limits → HTTP 429.

## POST /api/search
`{ "query": string, "documentIds"?: uuid[] }`
→ `{ "results": [{ "document_id", "title", "passages": [{ "chunk_id","content","page","section","score" }] }] }`
Hybrid RRF (vector + keyword) under the hood.

## POST /api/outputs
`{ "documentId": uuid, "kind": "summary"|"study_notes"|"action_steps"|"script"|"flashcards"|"outline"|"narration"|"resume_bridge", "mode"?: "student"|"creator"|"researcher"|"job_seeker"|"founder", "focus"?: string }`
→ `{ "output": { id, kind, mode, content: <JSON per kind> } }`
Content schemas are defined in `src/lib/rag/prompts.ts` (`OUTPUT_PROMPTS`).

## POST /api/voice/tts
`{ "text": string }` → `audio/mpeg` bytes, **or HTTP 204** when `TTS_PROVIDER=none` (client should fall back to `speechSynthesis`).

## POST /api/voice/stt
`multipart/form-data` with `audio` → `{ "text": string }`. Only active when `STT_PROVIDER=whisper`; browser mode transcribes client-side.

## POST /api/stripe/checkout
`{ "product": "pro" | "creator_pack" }` → `{ "url": string }` (Stripe Checkout).

## POST /api/stripe/webhook
Stripe-signed. Syncs `profiles.plan` on subscription lifecycle events. No auth cookie (signature-verified).

## GET /auth/callback
Magic-link exchange → redirects to `/library`.
