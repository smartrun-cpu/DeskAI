-- Single-owner data ownership. Existing migrations 0001-0003 remain unchanged.
-- Permanent owner UUID for the current single-user deployment.
-- The application obtains this value only in server-side code.
do $$
declare v_owner constant uuid := '11111111-1111-4111-8111-111111111111';
begin
  alter table public.journal_entries add column if not exists user_id uuid;
  update public.journal_entries set user_id=v_owner where user_id is null;
  alter table public.journal_entries alter column user_id set default '11111111-1111-4111-8111-111111111111';
  alter table public.journal_entries alter column user_id set not null;

  alter table public.edge_observations add column if not exists user_id uuid;
  update public.edge_observations set user_id=v_owner where user_id is null;
  alter table public.edge_observations alter column user_id set default '11111111-1111-4111-8111-111111111111';
  alter table public.edge_observations alter column user_id set not null;

  alter table public.topdown_analyses add column if not exists user_id uuid;
  update public.topdown_analyses set user_id=v_owner where user_id is null;
  alter table public.topdown_analyses alter column user_id set default '11111111-1111-4111-8111-111111111111';
  alter table public.topdown_analyses alter column user_id set not null;

  alter table public.screenshot_analyses add column if not exists user_id uuid;
  update public.screenshot_analyses set user_id=v_owner where user_id is null;
  alter table public.screenshot_analyses alter column user_id set default '11111111-1111-4111-8111-111111111111';
  alter table public.screenshot_analyses alter column user_id set not null;

  alter table public.screenshot_daily_usage add column if not exists user_id uuid;
  update public.screenshot_daily_usage set user_id=v_owner where user_id is null;
  alter table public.screenshot_daily_usage alter column user_id set default '11111111-1111-4111-8111-111111111111';
  alter table public.screenshot_daily_usage alter column user_id set not null;

  alter table public.app_settings add column if not exists user_id uuid;
  update public.app_settings set user_id=v_owner where user_id is null;
  alter table public.app_settings alter column user_id set default '11111111-1111-4111-8111-111111111111';
  alter table public.app_settings alter column user_id set not null;

  alter table public.ai_providers add column if not exists user_id uuid;
  update public.ai_providers set user_id=v_owner where user_id is null;
  alter table public.ai_providers alter column user_id set default '11111111-1111-4111-8111-111111111111';
  alter table public.ai_providers alter column user_id set not null;

  alter table public.mcp_servers add column if not exists user_id uuid;
  update public.mcp_servers set user_id=v_owner where user_id is null;
  alter table public.mcp_servers alter column user_id set default '11111111-1111-4111-8111-111111111111';
  alter table public.mcp_servers alter column user_id set not null;
end $$;

create index if not exists journal_entries_user_date_idx on public.journal_entries(user_id,trade_date desc);
create index if not exists edge_observations_user_date_idx on public.edge_observations(user_id,observation_date desc);
create index if not exists topdown_analyses_user_date_idx on public.topdown_analyses(user_id,analysis_date desc);
create index if not exists screenshot_analyses_user_date_idx on public.screenshot_analyses(user_id,created_at desc);
create index if not exists screenshot_daily_usage_user_date_idx on public.screenshot_daily_usage(user_id,usage_date desc);
create index if not exists app_settings_user_idx on public.app_settings(user_id);
create index if not exists ai_providers_user_idx on public.ai_providers(user_id);
create index if not exists mcp_servers_user_idx on public.mcp_servers(user_id);

create or replace function public.consume_screenshot_daily_quota(
  p_owner_hash text,
  p_daily_limit integer default 10,
  p_user_id uuid default '11111111-1111-4111-8111-111111111111'
)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_count integer;
begin
  insert into public.screenshot_daily_usage as current_usage
    (owner_hash,usage_date,request_count,user_id,updated_at)
  values (p_owner_hash,timezone('Europe/Kyiv',now())::date,1,p_user_id,now())
  on conflict (owner_hash,usage_date) do update set
    request_count=current_usage.request_count+1,
    user_id=excluded.user_id,
    updated_at=now()
  where current_usage.request_count < greatest(1,least(p_daily_limit,100))
  returning request_count into v_count;
  return found;
end; $$;

revoke all on function public.consume_screenshot_daily_quota(text,integer,uuid) from public,anon,authenticated;
grant execute on function public.consume_screenshot_daily_quota(text,integer,uuid) to service_role;
