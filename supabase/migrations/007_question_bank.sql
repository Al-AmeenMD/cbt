-- Topic-tagged Question Bank tables

create table if not exists public.bank_questions (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'mcq' check (type in ('mcq', 'code')),
  topic text not null default 'General',
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  prompt text not null,
  points integer not null default 1 check (points > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.bank_options (
  id uuid primary key default gen_random_uuid(),
  bank_question_id uuid not null references public.bank_questions(id) on delete cascade,
  text text not null,
  is_correct boolean not null default false,
  sort_order integer not null default 0
);

create index if not exists idx_bank_questions_topic on public.bank_questions(topic);
create index if not exists idx_bank_questions_difficulty on public.bank_questions(difficulty);
create index if not exists idx_bank_options_question_id on public.bank_options(bank_question_id);

alter table public.bank_questions enable row level security;
alter table public.bank_options enable row level security;

revoke all on table public.bank_questions from anon, authenticated;
revoke all on table public.bank_options from anon, authenticated;
