-- Add optional pass_percentage (0-100) to quizzes for Pass/Fail grading summaries

alter table public.quizzes
  add column if not exists pass_percentage integer check (pass_percentage is null or (pass_percentage >= 0 and pass_percentage <= 100));
