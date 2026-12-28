-- Stage 3.8: record the last knowledge-base training/snapshot action.
create table if not exists public.learning_knowledge_state (
  user_id uuid not null,
  module_key text not null check (module_key in ('playbook','marketprofile','msnr')),
  trained_at timestamptz not null default now(),
  material_snapshot jsonb not null default '[]'::jsonb,
  primary key (user_id,module_key)
);
alter table public.learning_knowledge_state enable row level security;
comment on table public.learning_knowledge_state is 'Snapshot of materials explicitly included in the AI knowledge context; this is not model fine-tuning.';
