-- CBT Platform Database Schema
-- Run this in Supabase SQL Editor (or via Supabase CLI migrations)

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  instructions text not null default '',
  duration_minutes integer not null check (duration_minutes > 0),
  status text not null default 'closed' check (status in ('open', 'closed')),
  show_results boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  type text not null default 'mcq' check (type in ('mcq', 'code')),
  prompt text not null,
  points integer not null default 1 check (points > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  text text not null,
  is_correct boolean not null default false,
  sort_order integer not null default 0
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  student_name text not null,
  student_id text not null,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  shuffled_order jsonb not null default '[]'::jsonb,
  mcq_score numeric(10,2) not null default 0,
  manual_score numeric(10,2) not null default 0,
  total_score numeric(10,2) not null default 0,
  max_score numeric(10,2) not null default 0,
  unique (quiz_id, student_id)
);

create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option_id uuid references public.options(id) on delete set null,
  code_answer text,
  is_correct boolean,
  manual_score numeric(10,2),
  updated_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

-- Indexes on foreign keys and lookup columns
create index if not exists idx_questions_quiz_id on public.questions(quiz_id);
create index if not exists idx_options_question_id on public.options(question_id);
create index if not exists idx_attempts_quiz_id on public.attempts(quiz_id);
create index if not exists idx_answers_attempt_id on public.answers(attempt_id);
create index if not exists idx_answers_question_id on public.answers(question_id);
create index if not exists idx_answers_selected_option_id on public.answers(selected_option_id);

-- Automatically maintain updated_at on quizzes
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_quizzes_updated_at on public.quizzes;
create trigger trg_quizzes_updated_at
  before update on public.quizzes
  for each row execute function public.set_updated_at();

-- Lock down all tables: enable RLS with no public/anon/authenticated policies,
-- and revoke direct API access from anon & authenticated roles.
-- All app access goes through Next.js server routes using the service_role key.
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.options enable row level security;
alter table public.attempts enable row level security;
alter table public.answers enable row level security;

revoke all on table public.quizzes from anon, authenticated;
revoke all on table public.questions from anon, authenticated;
revoke all on table public.options from anon, authenticated;
revoke all on table public.attempts from anon, authenticated;
revoke all on table public.answers from anon, authenticated;
