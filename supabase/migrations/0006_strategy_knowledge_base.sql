-- Stage 3.6: private strategy knowledge base, examples and review feedback.
-- Existing migrations 0001-0005 are intentionally unchanged.

create table if not exists public.strategies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  description text not null default '',
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists strategies_owner_status_idx on public.strategies(user_id,status,updated_at desc);

create table if not exists public.strategy_materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  strategy_id uuid not null references public.strategies(id) on delete cascade,
  example_id uuid,
  kind text not null check (kind in ('note','rule','image','photo')),
  title text not null default '',
  content text not null default '',
  storage_path text,
  mime_type text,
  byte_size bigint,
  created_at timestamptz not null default now()
);
create index if not exists strategy_materials_strategy_idx on public.strategy_materials(strategy_id,created_at desc);

create table if not exists public.strategy_examples (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  strategy_id uuid not null references public.strategies(id) on delete cascade,
  instrument text not null,
  timeframe text not null,
  quality text not null check (quality in ('good','error')),
  comment text not null default '',
  result text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists strategy_examples_match_idx on public.strategy_examples(strategy_id,instrument,timeframe,created_at desc);

alter table public.strategy_materials
  add constraint strategy_materials_example_fk
  foreign key (example_id) references public.strategy_examples(id) on delete cascade;

create table if not exists public.strategy_analysis_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  strategy_id uuid not null references public.strategies(id) on delete cascade,
  instrument text not null,
  timeframe text not null,
  model_name text not null,
  report_text text not null,
  materials_used jsonb not null default '[]'::jsonb,
  prompt_tokens integer,
  completion_tokens integer,
  feedback_rating smallint check (feedback_rating between 1 and 5),
  feedback_text text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists strategy_reports_strategy_idx on public.strategy_analysis_reports(strategy_id,created_at desc);

alter table public.strategies enable row level security;
alter table public.strategy_materials enable row level security;
alter table public.strategy_examples enable row level security;
alter table public.strategy_analysis_reports enable row level security;

-- Images are private. Application routes use the service-role key server-side.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('strategy-library','strategy-library',false,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

comment on table public.strategies is 'User strategy knowledge base. Archived strategies and their materials remain available.';
comment on table public.strategy_materials is 'Notes, rules and private image/photo metadata for strategies and examples.';
comment on table public.strategy_examples is 'User-labelled educational examples: good or error.';
comment on table public.strategy_analysis_reports is 'AI visual reviews, cited materials, token usage and user feedback.';
