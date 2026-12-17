-- Add per-test access password and student assignment table

alter table public.quizzes
  add column if not exists access_password text not null default '';

create table if not exists public.quiz_students (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  student_id text not null,
  created_at timestamptz not null default now(),
  unique (quiz_id, student_id)
);

create index if not exists idx_quiz_students_quiz_id on public.quiz_students(quiz_id);
create index if not exists idx_quiz_students_student_id on public.quiz_students(student_id);

alter table public.quiz_students enable row level security;
revoke all on table public.quiz_students from anon, authenticated;
