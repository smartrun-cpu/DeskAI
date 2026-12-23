-- Stage 3.5: user-configurable workspace blocks and optional journal values.
-- Existing migrations 0001-0004 are intentionally unchanged.
alter table public.journal_entries
  alter column entry_price drop not null,
  alter column stop_price drop not null,
  alter column exit_price drop not null,
  alter column result_r drop not null,
  add column if not exists custom_fields jsonb not null default '{}'::jsonb;

alter table public.edge_observations
  add column if not exists custom_fields jsonb not null default '{}'::jsonb;

-- Outcome labels are user-managed values, so do not restrict them to the starter set.
alter table public.edge_observations drop constraint if exists edge_observations_outcome_check;

create index if not exists app_settings_owner_key_updated_idx
  on public.app_settings(user_id, setting_key, updated_at desc);

comment on column public.journal_entries.custom_fields is
  'User-defined journal field values keyed by stable field IDs. Hidden fields remain stored.';
comment on column public.edge_observations.custom_fields is
  'User-defined Edge Database field values keyed by stable field IDs. Hidden fields remain stored.';
comment on table public.app_settings is
  'Supabase-backed workspace preferences and customization schema.';
