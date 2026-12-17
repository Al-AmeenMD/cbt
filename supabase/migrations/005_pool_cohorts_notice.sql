-- Add random question subset limit & test-day notice to quizzes,
-- and cohort/class tag to students directory.

alter table public.quizzes
  add column if not exists question_limit integer check (question_limit is null or question_limit > 0),
  add column if not exists notice text not null default '';

alter table public.students
  add column if not exists cohort text not null default '';
