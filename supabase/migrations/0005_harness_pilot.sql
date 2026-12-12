-- OpenWorker harness pilot: durable chat sessions + per-conversation metrics.
-- Safe to run before or after deploy; app falls back cleanly if absent.

alter table public.conversations
  add column if not exists harness_session_ref text;

alter table public.usage_events
  add column if not exists path text,
  add column if not exists latency_ms int,
  add column if not exists first_token_ms int,
  add column if not exists cached_input_tokens int not null default 0;
