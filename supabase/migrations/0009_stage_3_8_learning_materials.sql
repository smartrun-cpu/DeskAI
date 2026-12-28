-- Stage 3.8: shared educational materials and block AI reports.
-- Additive only. Existing migrations and user records are not modified.

create table if not exists public.learning_materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  module_key text not null check (module_key in ('playbook','marketprofile','msnr')),
  title text not null,
  body text not null default '',
  rules text not null default '',
  instrument text not null default '',
  timeframe text not null default '',
  classification text not null default 'example' check (classification in ('example','error')),
  storage_path text,
  mime_type text,
  byte_size bigint,
  included_in_ai boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists learning_materials_owner_module_idx
  on public.learning_materials(user_id,module_key,included_in_ai,updated_at desc);
alter table public.learning_materials enable row level security;

create table if not exists public.block_ai_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  module_key text not null,
  model_name text not null,
  prompt_summary text not null default '',
  report_text text not null,
  materials_used jsonb not null default '[]'::jsonb,
  prompt_tokens integer,
  completion_tokens integer,
  created_at timestamptz not null default now()
);
create index if not exists block_ai_reports_owner_module_idx
  on public.block_ai_reports(user_id,module_key,created_at desc);
alter table public.block_ai_reports enable row level security;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('learning-materials','learning-materials',false,3145728,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=false,file_size_limit=3145728,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

comment on table public.learning_materials is 'Shared educational materials for Playbook, TPO/Order Flow and MSNR; included materials are passed as AI context, not model fine-tuning.';
comment on table public.block_ai_reports is 'On-demand educational block analyses with cited knowledge materials and token usage.';
