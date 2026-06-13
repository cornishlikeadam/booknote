-- ============================================================
-- BOOK.NOTE — initial schema
-- Postgres + pgvector on Supabase. One database for app data
-- AND semantic search (no separate vector DB needed for MVP).
-- Embedding dimension is 1536: matches OpenAI
-- text-embedding-3-small and gemini-embedding-001 truncated to
-- 1536. If you change EMBEDDING_DIMENSIONS, change vector(1536)
-- here and re-run.
-- ============================================================

create extension if not exists vector;
create extension if not exists pg_trgm;

-- ------------------------------------------------------------
-- Profiles (mirrors auth.users)
-- ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  -- user mode drives personalized outputs: student | creator | researcher | job_seeker | founder
  default_mode text not null default 'student',
  plan text not null default 'free',          -- free | pro
  stripe_customer_id text,
  uploads_used int not null default 0,
  chats_used int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
create policy "own profile read"  on public.profiles for select using (auth.uid() = id);
create policy "own profile write" on public.profiles for update using (auth.uid() = id);

-- auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- Documents
-- ------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  file_path text not null,                    -- path inside the 'documents' storage bucket
  mime_type text,
  byte_size bigint,
  status text not null default 'uploaded',    -- uploaded | processing | ready | error
  status_detail text,
  page_count int,
  word_count int,
  source text not null default 'upload',      -- upload | public_domain (later: Gutenberg pipeline)
  metadata jsonb not null default '{}',       -- author, year, genre, etc. (used for filtered search)
  created_at timestamptz not null default now()
);

create index documents_owner_idx on public.documents (owner, created_at desc);
alter table public.documents enable row level security;
create policy "own docs" on public.documents for all
  using (auth.uid() = owner) with check (auth.uid() = owner);

-- ------------------------------------------------------------
-- Chunks (the RAG substrate)
-- Recursive split ~1024 tokens, 15% overlap. Citation engine:
-- page + section are stored on every chunk so every answer can
-- cite [Document, p. X].
-- ------------------------------------------------------------
create table public.chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  owner uuid not null references public.profiles (id) on delete cascade,
  chunk_index int not null,
  content text not null,
  page int,
  section text,
  token_estimate int,
  embedding vector(1536),
  tsv tsvector generated always as (to_tsvector('english', content)) stored
);

create index chunks_doc_idx on public.chunks (document_id, chunk_index);
create index chunks_owner_idx on public.chunks (owner);
create index chunks_tsv_idx on public.chunks using gin (tsv);
-- HNSW = good recall/latency for serverless Postgres
create index chunks_embedding_idx on public.chunks
  using hnsw (embedding vector_cosine_ops);

alter table public.chunks enable row level security;
create policy "own chunks" on public.chunks for all
  using (auth.uid() = owner) with check (auth.uid() = owner);

-- ------------------------------------------------------------
-- Conversations + messages (grounded chat with citations)
-- ------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles (id) on delete cascade,
  -- null document_id = cross-library ("Cross-Book Synthesis") conversation
  document_id uuid references public.documents (id) on delete cascade,
  title text,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  owner uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]',      -- [{document_id, title, page, snippet}]
  created_at timestamptz not null default now()
);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
create policy "own convos" on public.conversations for all
  using (auth.uid() = owner) with check (auth.uid() = owner);
create policy "own messages" on public.messages for all
  using (auth.uid() = owner) with check (auth.uid() = owner);

-- ------------------------------------------------------------
-- Generated outputs (summaries, notes, flashcards, scripts...)
-- ------------------------------------------------------------
create table public.outputs (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles (id) on delete cascade,
  document_id uuid references public.documents (id) on delete cascade,
  kind text not null,                          -- summary | study_notes | action_steps | script | flashcards | outline | resume_bridge
  mode text,                                   -- student | creator | researcher | job_seeker | founder
  content jsonb not null,                      -- structured output (schema per kind)
  created_at timestamptz not null default now()
);

alter table public.outputs enable row level security;
create policy "own outputs" on public.outputs for all
  using (auth.uid() = owner) with check (auth.uid() = owner);

-- ------------------------------------------------------------
-- Usage events (cost control + plan limits)
-- ------------------------------------------------------------
create table public.usage_events (
  id bigint generated always as identity primary key,
  owner uuid not null references public.profiles (id) on delete cascade,
  kind text not null,                          -- ingest | chat | search | output | tts | stt
  input_tokens int default 0,
  output_tokens int default 0,
  created_at timestamptz not null default now()
);

create index usage_owner_idx on public.usage_events (owner, created_at desc);
alter table public.usage_events enable row level security;
create policy "own usage read" on public.usage_events for select using (auth.uid() = owner);

-- ------------------------------------------------------------
-- SEMANTIC SEARCH: cosine similarity over owned chunks
-- ------------------------------------------------------------
create or replace function public.match_chunks(
  query_embedding vector(1536),
  p_owner uuid,
  p_document_ids uuid[] default null,
  match_count int default 8
)
returns table (
  chunk_id uuid,
  document_id uuid,
  content text,
  page int,
  section text,
  similarity float
)
language sql stable as $$
  select
    c.id,
    c.document_id,
    c.content,
    c.page,
    c.section,
    1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c
  where c.owner = p_owner
    and (p_document_ids is null or c.document_id = any (p_document_ids))
    and c.embedding is not null
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- ------------------------------------------------------------
-- HYBRID SEARCH: Reciprocal Rank Fusion of dense vectors + BM25-ish
-- full-text rank. k=60 is the standard RRF constant.
-- ------------------------------------------------------------
create or replace function public.hybrid_search_chunks(
  query_text text,
  query_embedding vector(1536),
  p_owner uuid,
  p_document_ids uuid[] default null,
  match_count int default 8
)
returns table (
  chunk_id uuid,
  document_id uuid,
  content text,
  page int,
  section text,
  score float
)
language sql stable as $$
  with semantic as (
    select c.id, row_number() over (order by c.embedding <=> query_embedding) as rank
    from public.chunks c
    where c.owner = p_owner
      and (p_document_ids is null or c.document_id = any (p_document_ids))
      and c.embedding is not null
    order by c.embedding <=> query_embedding
    limit 40
  ),
  keyword as (
    select c.id, row_number() over (
      order by ts_rank_cd(c.tsv, websearch_to_tsquery('english', query_text)) desc
    ) as rank
    from public.chunks c
    where c.owner = p_owner
      and (p_document_ids is null or c.document_id = any (p_document_ids))
      and c.tsv @@ websearch_to_tsquery('english', query_text)
    limit 40
  ),
  fused as (
    select
      coalesce(s.id, k.id) as id,
      coalesce(1.0 / (60 + s.rank), 0) + coalesce(1.0 / (60 + k.rank), 0) as rrf
    from semantic s
    full outer join keyword k on s.id = k.id
  )
  select c.id, c.document_id, c.content, c.page, c.section, f.rrf as score
  from fused f
  join public.chunks c on c.id = f.id
  order by f.rrf desc
  limit match_count;
$$;

-- ------------------------------------------------------------
-- Storage bucket for originals (private; access via signed URLs)
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('documents', 'documents', false)
on conflict (id) do nothing;

create policy "own files read" on storage.objects for select
  using (bucket_id = 'documents' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "own files write" on storage.objects for insert
  with check (bucket_id = 'documents' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "own files delete" on storage.objects for delete
  using (bucket_id = 'documents' and auth.uid()::text = (storage.foldername(name))[1]);
