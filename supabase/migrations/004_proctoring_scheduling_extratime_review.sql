-- Add scheduled open/close window, student answer review toggle,
-- tab-switch counter, and per-student extra minutes.

alter table public.quizzes
  add column if not exists opens_at timestamptz,
  add column if not exists closes_at timestamptz,
  add column if not exists show_review boolean not null default false;

alter table public.attempts
  add column if not exists tab_switches integer not null default 0,
  add column if not exists extra_minutes integer not null default 0;
