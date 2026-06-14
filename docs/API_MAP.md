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
`{ "documentId": uuid, "kind": "summary"|"study_notes"|"action_steps"|"script"|"flashcards"|"outline"|"narration"|"resume_bridge"|"podcast", "mode"?: "student"|"creator"|"researcher"|"job_seeker"|"founder", "focus"?: string }`
→ `{ "output": { id, kind, mode, content: <JSON per kind> } }`
Content schemas are defined in `src/lib/rag/prompts.ts` (`OUTPUT_PROMPTS`).

## POST /api/voice/tts
`{ "text": string, "speaker"?: "Host A"|"Host B", "voice"?: string }` → `audio/mpeg` bytes, **or HTTP 204** when `TTS_PROVIDER=none` (client should fall back to `speechSynthesis`).

Provider routing:
- `TTS_PROVIDER=elevenlabs`: Host A uses `ELEVENLABS_HOST_A_VOICE_ID`; Host B uses `ELEVENLABS_HOST_B_VOICE_ID`; `ELEVENLABS_VOICE_ID` remains the fallback.
- `TTS_PROVIDER=openai`: Host A uses `OPENAI_TTS_HOST_A_VOICE` (default `onyx`); Host B uses `OPENAI_TTS_HOST_B_VOICE` (default `nova`); model defaults to `gpt-4o-mini-tts`.

The Audio Overview player requests one segment at a time and chains playback in speaker order, caching mp3 blobs for replay.

## POST /api/voice/stt
`multipart/form-data` with `audio` → `{ "text": string }`. Only active when `STT_PROVIDER=whisper`; browser mode transcribes client-side.

## GET /api/social/feed
Returns database-backed community feed items, public discovery references, and the current user's follow IDs.

## POST /api/social/share
`{ "targetType": "document"|"notebook", "targetId": uuid, "isPublic": boolean }`
→ toggles public visibility and syncs the public discovery reference.

## GET /api/social/follow
`?userId=uuid&list=followers|following|all`
→ follower/following rows with profile summaries and counts.

## POST /api/social/follow
`{ "followeeId": uuid }`
→ toggles the current user's follow relation for that profile.

## DELETE /api/social/follow
`{ "followeeId": uuid }` or `?followeeId=uuid`
→ removes the follow relation.

## POST /api/stripe/checkout
`{ "product": "pro" }` → `{ "url": string }` (Stripe Checkout for the Pro monthly subscription).

## POST /api/stripe/webhook
Stripe-signed. Verifies the raw request body with `STRIPE_WEBHOOK_SECRET`, then syncs Stripe customer and subscription state into `billing_customers` and `billing_subscriptions`. No auth cookie.

## GET /auth/callback
Magic-link exchange → redirects to `/library`.
