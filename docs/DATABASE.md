# BOOK.NOTE — Database Schema

One Postgres database (Supabase) for app data AND semantic search via `pgvector`. No separate vector DB at MVP — fewer moving parts, one bill, one backup. The vector adapter (`src/lib/adapters/vector/`) means Qdrant/Pinecone can be swapped in later without touching app code.

Run the files in `supabase/migrations/` in order with the Supabase SQL editor or `supabase db push`.

## Tables

| Table | Purpose | Key columns |
|---|---|---|
| `profiles` | 1:1 with `auth.users`; user preferences and legacy plan fields | `default_mode`, `plan`, `email`, `display_name` |
| `billing_customers` | Stripe customer mapping isolated from profiles | `user_id`, `stripe_customer_id`, `email` |
| `billing_subscriptions` | Stripe subscription lifecycle snapshots | `stripe_subscription_id`, `status`, `current_period_end`, `cancel_at_period_end` |
| `documents` | One row per upload | `status` (uploading→processing→ready→error), `storage_path`, `page_count`, `metadata` jsonb |
| `chunks` | RAG units | `content`, `embedding vector(1536)`, `page`, `section`, `token_count`, `tsv` (generated tsvector for keyword leg) |
| `conversations` | Chat sessions | `document_ids uuid[]` (multi-doc = cross-book synthesis) |
| `messages` | Chat turns | `role`, `content`, `citations` jsonb |
| `outputs` | Generated deliverables | `kind` (summary/notes/script/flashcards/actions/narration/resume_bullets), `content`, `audio_path` |
| `usage_events` | Metering for plan limits | `event` (upload/chat/tts/stt), `tokens`, `cost_estimate` |

## Hybrid search
`match_chunks(query_embedding, query_text, ...)` SQL function performs Reciprocal Rank Fusion: dense cosine similarity (`embedding <=> $1`) fused with keyword `ts_rank` over `tsv`, with document-id and user-id pre-filtering BEFORE the vector scan. Index: HNSW on `embedding`, GIN on `tsv`.

## Security
- RLS ON for every table: `auth.uid() = user_id` policies for select/insert/update/delete.
- Storage bucket `documents` is private; paths are `{user_id}/{document_id}/{filename}`; storage policies match folder owner.
- Service-role key used ONLY server-side (ingest worker, Stripe webhook) — never shipped to the client.

## Embedding dimensions
The schema pins `vector(1536)`. If you switch embedding models (e.g., a 768-dim open-source model), change BOTH `EMBEDDING_DIMENSIONS` in `.env` and the column type in a new migration, then re-embed. The cost-control doc covers when that's worth it.
