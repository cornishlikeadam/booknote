-- ============================================================
-- BOOK.NOTE — Billing state
-- Isolates Stripe customer/subscription records from profiles.
-- ============================================================

create table if not exists public.billing_customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists billing_customers_stripe_customer_idx
  on public.billing_customers (stripe_customer_id);

alter table public.billing_customers enable row level security;

drop policy if exists "own billing customer read" on public.billing_customers;
create policy "own billing customer read"
  on public.billing_customers for select
  using (auth.uid() = user_id);

create table if not exists public.billing_subscriptions (
  stripe_subscription_id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  stripe_customer_id text not null,
  stripe_price_id text,
  status text not null,
  cancel_at_period_end boolean not null default false,
  current_period_start timestamptz,
  current_period_end timestamptz,
  canceled_at timestamptz,
  ended_at timestamptz,
  latest_invoice_id text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists billing_subscriptions_user_idx
  on public.billing_subscriptions (user_id, status);

create index if not exists billing_subscriptions_customer_idx
  on public.billing_subscriptions (stripe_customer_id);

alter table public.billing_subscriptions enable row level security;

drop policy if exists "own billing subscriptions read" on public.billing_subscriptions;
create policy "own billing subscriptions read"
  on public.billing_subscriptions for select
  using (auth.uid() = user_id);
