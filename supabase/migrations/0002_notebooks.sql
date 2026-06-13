-- ============================================================
-- BOOK.NOTE — Notebooks (multi-source workspaces)
-- Adds the "Notebook" concept: a named container that groups
-- existing documents together for cross-source chat, Studio
-- outputs (Audio Overview, Mind Map, Study Guide, FAQ, Quiz,
-- Briefing) and notebook-scoped synthesis — BOOK.NOTE's take on
-- NotebookLM-style multi-source notebooks.
-- ============================================================

-- ------------------------------------------------------------
-- Notebooks
-- ------------------------------------------------------------
create table public.notebooks (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text,
  icon text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notebooks_owner_idx on public.notebooks (owner, created_at desc);
alter table public.notebooks enable row level security;
create policy "own notebooks" on public.notebooks for all
  using (auth.uid() = owner) with check (auth.uid() = owner);

-- ------------------------------------------------------------
-- Notebook <-> Document join (many-to-many sources)
-- ------------------------------------------------------------
create table public.notebook_sources (
  id uuid primary key default gen_random_uuid(),
  notebook_id uuid not null references public.notebooks (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  owner uuid not null references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (notebook_id, document_id)
);

create index notebook_sources_notebook_idx on public.notebook_sources (notebook_id);
create index notebook_sources_document_idx on public.notebook_sources (document_id);
alter table public.notebook_sources enable row level security;
create policy "own notebook sources" on public.notebook_sources for all
  using (auth.uid() = owner) with check (auth.uid() = owner);

-- ------------------------------------------------------------
-- Conversations: allow a conversation to be scoped to a notebook
-- (cross-source chat) in addition to a single document or the
-- whole library.
-- ------------------------------------------------------------
alter table public.conversations
  add column if not exists notebook_id uuid references public.notebooks (id) on delete cascade;

create index if not exists conversations_notebook_idx on public.conversations (notebook_id);

-- ------------------------------------------------------------
-- Outputs: allow Studio outputs (Audio Overview, Mind Map, Study
-- Guide, FAQ, Quiz, Briefing) to be scoped to a notebook covering
-- multiple sources, not just a single document. kind now also
-- includes: study_guide | faq | quiz | podcast | mindmap | briefing
-- ------------------------------------------------------------
alter table public.outputs
  add column if not exists notebook_id uuid references public.notebooks (id) on delete cascade;

create index if not exists outputs_notebook_idx on public.outputs (notebook_id);
