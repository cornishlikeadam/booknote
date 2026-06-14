-- ============================================================
-- BOOK.NOTE — Social Feed & Sharing
-- Adds follows, comments, activity log, and public/private toggles.
-- ============================================================

-- 1. Extend profiles and notebooks with public flags
alter table public.profiles
  add column if not exists is_public boolean not null default false,
  add column if not exists handle text unique;

alter table public.notebooks
  add column if not exists is_public boolean not null default false,
  add column if not exists share_slug text unique;

alter table public.documents
  add column if not exists is_public boolean not null default false;

-- Public discovery stores share references only. Source files remain owned
-- by the original user; this is the browsable catalog surface.
create table if not exists public.public_discovery_items (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('document', 'notebook')),
  target_id uuid not null,
  owner uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text,
  source_count int not null default 0,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (target_type, target_id)
);

create index if not exists public_discovery_owner_idx
  on public.public_discovery_items (owner, created_at desc);
create index if not exists public_discovery_target_idx
  on public.public_discovery_items (target_type, target_id);
alter table public.public_discovery_items enable row level security;

create policy "anyone read discovery items" on public.public_discovery_items
  for select using (true);
create policy "own discovery items write" on public.public_discovery_items
  for all using (auth.uid() = owner) with check (auth.uid() = owner);

-- 2. Follows table
create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (follower_id, followee_id)
);

create index if not exists follows_follower_idx on public.follows (follower_id);
create index if not exists follows_followee_idx on public.follows (followee_id);
alter table public.follows enable row level security;

create policy "anyone read follows" on public.follows for select using (true);
create policy "own follows delete/insert" on public.follows for all
  using (auth.uid() = follower_id) with check (auth.uid() = follower_id);

-- 3. Comments table (polymorphic targets)
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('document', 'notebook', 'output')),
  target_id uuid not null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists comments_target_idx on public.comments (target_type, target_id);
alter table public.comments enable row level security;

create policy "anyone read comments" on public.comments for select using (true);
create policy "own comments delete/update/insert" on public.comments for all
  using (auth.uid() = author_id) with check (auth.uid() = author_id);

-- 4. Activity Events table (Feed Source)
create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles (id) on delete cascade,
  verb text not null, -- share_notebook | share_document | generate_output | comment
  target_type text not null check (target_type in ('document', 'notebook', 'output', 'comment')),
  target_id uuid not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists activity_events_actor_idx on public.activity_events (actor_id, created_at desc);
alter table public.activity_events enable row level security;

create policy "anyone read public activities" on public.activity_events for select using (true);
create policy "own activities update/insert/delete" on public.activity_events for all
  using (auth.uid() = actor_id) with check (auth.uid() = actor_id);

-- Public-read policies let client-side social surfaces fetch shared references
-- without widening private owners' rows.
create policy "public profiles read" on public.profiles
  for select using (is_public = true or auth.uid() = id);
create policy "public documents read" on public.documents
  for select using (is_public = true or auth.uid() = owner);
create policy "public notebooks read" on public.notebooks
  for select using (is_public = true or auth.uid() = owner);
create policy "public notebook sources read" on public.notebook_sources
  for select using (
    auth.uid() = owner
    or exists (
      select 1 from public.notebooks n
      where n.id = notebook_id and n.is_public = true
    )
  );
