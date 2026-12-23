-- DeskAI initial schema
-- Single-owner deployment. Client roles receive no direct table access.
-- Server-side routes will use the Supabase service role key only on the server.

create extension if not exists pgcrypto;

create table if not exists public.journal_entries (
  id uuid primary key,
  trade_date date not null,
  instrument text not null,
  direction text not null check (direction in ('Long', 'Short')),
  setup text not null,
  entry_price numeric not null,
  stop_price numeric not null,
  exit_price numeric not null,
  result_r numeric not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists journal_entries_trade_date_idx
  on public.journal_entries (trade_date desc);

create table if not exists public.edge_observations (
  id uuid primary key,
  observation_date date not null,
  instrument text not null,
  setup text not null,
  market_context text not null default '',
  condition_text text not null,
  outcome text not null check (outcome in ('confirmed', 'not-confirmed', 'unclear')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists edge_observations_date_idx
  on public.edge_observations (observation_date desc);

create table if not exists public.topdown_analyses (
  id uuid primary key,
  title text not null,
  analysis_date timestamptz not null,
  frames jsonb not null,
  summary text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists topdown_analyses_date_idx
  on public.topdown_analyses (analysis_date desc);

create table if not exists public.app_settings (
  setting_key text primary key,
  setting_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_providers (
  id uuid primary key default gen_random_uuid(),
  provider_name text not null,
  provider_type text not null,
  endpoint text,
  model_name text,
  enabled boolean not null default false,
  credential_ciphertext text,
  credential_key_version integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mcp_servers (
  id uuid primary key default gen_random_uuid(),
  server_name text not null,
  endpoint text not null,
  transport text not null default 'streamable-http',
  enabled boolean not null default false,
  read_only boolean not null default true,
  allowed_tools text[] not null default '{}',
  connection_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- All tables are accessed through authenticated server routes only.
-- Do not expose the service role key to browser code.
alter table public.journal_entries enable row level security;
alter table public.edge_observations enable row level security;
alter table public.topdown_analyses enable row level security;
alter table public.app_settings enable row level security;
alter table public.ai_providers enable row level security;
alter table public.mcp_servers enable row level security;

comment on table public.journal_entries is 'Educational/demo journal entries; not live trading execution records.';
comment on table public.edge_observations is 'Research observations and evidence records.';
comment on table public.topdown_analyses is 'Manual multi-timeframe analysis notes.';
