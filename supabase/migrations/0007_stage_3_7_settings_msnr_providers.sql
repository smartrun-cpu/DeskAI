-- Stage 3.7: site preferences, MSNR workspace and read-only provider imports.
-- Migrations 0001-0006 are intentionally unchanged.

create table if not exists public.msnr_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  instrument text not null,
  timeframe text not null,
  level_type text not null,
  price numeric,
  status text not null default 'active',
  storyline text not null default '',
  note text not null default '',
  checklist jsonb not null default '{}'::jsonb,
  screenshot_path text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists msnr_records_owner_idx on public.msnr_records(user_id,deleted_at,updated_at desc);
alter table public.msnr_records enable row level security;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('msnr-library','msnr-library',false,3145728,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=false,file_size_limit=3145728,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

create table if not exists public.market_provider_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  provider text not null check(provider in ('OANDA','FXCM','FTMO')),
  connection_type text not null check(connection_type in ('csv','api','ctrader')),
  status text not null default 'not_connected' check(status in ('not_connected','pending','connected','error')),
  last_checked_at timestamptz,
  last_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,provider)
);
alter table public.market_provider_connections enable row level security;

create table if not exists public.trade_import_fingerprints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  source text not null,
  fingerprint text not null,
  journal_entry_id uuid,
  imported_at timestamptz not null default now(),
  unique(user_id,source,fingerprint)
);
alter table public.trade_import_fingerprints enable row level security;

create or replace function public.import_journal_csv(p_user_id uuid,p_source text,p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  inserted_count integer := 0;
  duplicate_count integer := 0;
  row_id uuid;
  fp text;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception 'Invalid import batch';
  end if;
  for item in select value from jsonb_array_elements(p_rows)
  loop
    fp := item->>'fingerprint';
    if fp is null or length(fp) < 16 then
      raise exception 'Invalid fingerprint';
    end if;
    row_id := gen_random_uuid();
    insert into trade_import_fingerprints(user_id,source,fingerprint,journal_entry_id)
      values(p_user_id,p_source,fp,row_id)
      on conflict(user_id,source,fingerprint) do nothing;
    if not found then
      duplicate_count := duplicate_count + 1;
      continue;
    end if;
    insert into journal_entries(id,user_id,trade_date,instrument,direction,setup,entry_price,stop_price,exit_price,result_r,notes,custom_fields)
    values(
      row_id,p_user_id,(item->>'date')::date,left(item->>'instrument',40),
      case when lower(item->>'direction') in ('short','sell') then 'Short' else 'Long' end,
      left(coalesce(item->>'setup','Imported'),160),
      nullif(item->>'entry','')::numeric,nullif(item->>'stop','')::numeric,
      nullif(item->>'exit','')::numeric,nullif(item->>'resultR','')::numeric,
      left(coalesce(item->>'notes',''),10000),
      jsonb_build_object('importSource',p_source,'importFingerprint',fp)
    );
    inserted_count := inserted_count + 1;
  end loop;
  return jsonb_build_object('inserted',inserted_count,'duplicates',duplicate_count);
end;
$$;
revoke all on function public.import_journal_csv(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.import_journal_csv(uuid,text,jsonb) to service_role;

comment on table public.msnr_records is 'User-managed MSNR level cards and setup checklists; screenshots are stored privately.';
comment on table public.trade_import_fingerprints is 'Idempotency keys for CSV-imported journal records.';
