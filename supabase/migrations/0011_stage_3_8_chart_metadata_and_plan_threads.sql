-- Stage 3.8 follow-up: per-image chart metadata and linked plan/update/review threads.
alter table public.screenshot_analyses
  add column if not exists screenshot_metadata jsonb not null default '[]'::jsonb;

alter table public.block_ai_reports
  add column if not exists screenshot_metadata jsonb not null default '[]'::jsonb,
  add column if not exists analysis_phase text not null default 'standalone'
    check (analysis_phase in ('standalone','morning','update','post')),
  add column if not exists analysis_thread_id uuid,
  add column if not exists parent_report_id uuid references public.block_ai_reports(id) on delete set null;

create index if not exists block_ai_reports_thread_idx
  on public.block_ai_reports(user_id,module_key,analysis_thread_id,created_at asc);

comment on column public.block_ai_reports.analysis_thread_id is 'Links a morning plan, intraday updates and post-analysis into one review thread.';
comment on column public.screenshot_analyses.screenshot_metadata is 'Per-image chart type and timeframe supplied by the user.';
