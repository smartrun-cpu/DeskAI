-- Atomic login attempt reservations and daily screenshot-analysis quota.
create or replace function public.begin_login_attempt(p_ip_hash text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_attempts integer; v_locked_until timestamptz;
begin
  insert into public.login_attempts as current_attempt (ip_hash, attempts, window_started_at, locked_until, updated_at)
  values (p_ip_hash, 1, now(), null, now())
  on conflict (ip_hash) do update set
    attempts = case when current_attempt.locked_until > now() then current_attempt.attempts
      when current_attempt.window_started_at < now() - interval '15 minutes' then 1
      else current_attempt.attempts + 1 end,
    window_started_at = case when current_attempt.locked_until > now() then current_attempt.window_started_at
      when current_attempt.window_started_at < now() - interval '15 minutes' then now()
      else current_attempt.window_started_at end,
    locked_until = case when current_attempt.locked_until > now() then current_attempt.locked_until
      when current_attempt.window_started_at < now() - interval '15 minutes' then null
      else current_attempt.locked_until end,
    updated_at = now()
  returning attempts, locked_until into v_attempts, v_locked_until;
  return v_attempts <= 5 and (v_locked_until is null or v_locked_until <= now());
end; $$;

create or replace function public.finish_login_attempt(p_ip_hash text, p_success boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_success then
    delete from public.login_attempts where ip_hash = p_ip_hash;
  else
    update public.login_attempts set
      locked_until = case when attempts >= 5 then now() + interval '15 minutes' else locked_until end,
      updated_at = now()
    where ip_hash = p_ip_hash;
  end if;
end; $$;

revoke all on function public.begin_login_attempt(text) from public, anon, authenticated;
revoke all on function public.finish_login_attempt(text, boolean) from public, anon, authenticated;
grant execute on function public.begin_login_attempt(text) to service_role;
grant execute on function public.finish_login_attempt(text, boolean) to service_role;

alter table public.screenshot_analyses
  add column if not exists instrument text not null default 'OTHER',
  add column if not exists timeframe text not null default 'unknown',
  add column if not exists screenshot_count integer not null default 1;

create table if not exists public.screenshot_daily_usage (
  owner_hash text not null,
  usage_date date not null,
  request_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (owner_hash, usage_date)
);
alter table public.screenshot_daily_usage enable row level security;

create or replace function public.consume_screenshot_daily_quota(p_owner_hash text, p_daily_limit integer default 10)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  insert into public.screenshot_daily_usage as current_usage (owner_hash, usage_date, request_count, updated_at)
  values (p_owner_hash, timezone('Europe/Kyiv', now())::date, 1, now())
  on conflict (owner_hash, usage_date) do update set
    request_count = current_usage.request_count + 1,
    updated_at = now()
  where current_usage.request_count < greatest(1, least(p_daily_limit, 100))
  returning request_count into v_count;
  return found;
end; $$;

revoke all on function public.consume_screenshot_daily_quota(text, integer) from public, anon, authenticated;
grant execute on function public.consume_screenshot_daily_quota(text, integer) to service_role;
comment on table public.screenshot_daily_usage is 'Atomic daily request counters for single-owner educational screenshot review.';
