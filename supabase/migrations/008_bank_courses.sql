-- Group Question Bank questions by course

alter table public.bank_questions
  add column if not exists course text not null default 'General';

create index if not exists idx_bank_questions_course on public.bank_questions(course);
