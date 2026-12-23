-- Add an optional instrument label to Top-Down analyses.
-- Existing analyses are preserved; historical rows remain NULL.
ALTER TABLE public.topdown_analyses
  ADD COLUMN IF NOT EXISTS instrument text;
