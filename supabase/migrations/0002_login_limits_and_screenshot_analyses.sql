-- Persistent login throttling and screenshot analysis history.
-- All access is server-side through the Supabase service role key.

create table if not exists public.login_attempts (
  ip_hash text primary key,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.login_attempts enable row level security;

create or replace function public.check_login_rate_limit(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.login_attempts%rowtype;
begin
  select * into v_row from public.login_attempts where ip_hash = p_ip_hash;
  if not found then return true; end if;
  if v_row.locked_until is not null and v_row.locked_until > now() then
    return false;
  end if;
  if v_row.window_started_at < now() - interval '15 minutes' then
    update public.login_attempts
      set attempts = 0, window_started_at = now(), locked_until = null, updated_at = now()
      where ip_hash = p_ip_hash;
  end if;
  return true;
end;
$$;

create or replace function public.record_login_attempt(p_ip_hash text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.login_attempts (ip_hash, attempts, window_started_at, locked_until, updated_at)
  values (p_ip_hash, 1, now(), null, now())
  on conflict (ip_hash) do update set
    attempts = case
      when public.login_attempts.window_started_at < now() - interval '15 minutes' then 1
      else public.login_attempts.attempts + 1
    end,
    window_started_at = case
      when public.login_attempts.window_started_at < now() - interval '15 minutes' then now()
      else public.login_attempts.window_started_at
    end,
    locked_until = case
      when (case
        when public.login_attempts.window_started_at < now() - interval '15 minutes' then 1
        else public.login_attempts.attempts + 1
      end) >= 5 then now() + interval '15 minutes'
      else public.login_attempts.locked_until
    end,
    updated_at = now();
end;
$$;

create or replace function public.clear_login_attempts(p_ip_hash text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.login_attempts where ip_hash = p_ip_hash;
$$;

revoke all on function public.check_login_rate_limit(text) from public, anon, authenticated;
revoke all on function public.record_login_attempt(text) from public, anon, authenticated;
revoke all on function public.clear_login_attempts(text) from public, anon, authenticated;
grant execute on function public.check_login_rate_limit(text) to service_role;
grant execute on function public.record_login_attempt(text) to service_role;
grant execute on function public.clear_login_attempts(text) to service_role;

create table if not exists public.screenshot_analyses (
  id uuid primary key default gen_random_uuid(),
  screenshot_name text not null,
  mime_type text not null,
  model_name text not null,
  analysis_text text not null,
  created_at timestamptz not null default now()
);

create index if not exists screenshot_analyses_created_at_idx
  on public.screenshot_analyses (created_at desc);

alter table public.screenshot_analyses enable row level security;

comment on table public.screenshot_analyses is
  'Educational visual descriptions of user-uploaded chart screenshots. Image bytes are not stored.';
