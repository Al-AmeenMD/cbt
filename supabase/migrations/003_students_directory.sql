-- Student directory table (names + unique Student IDs)

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  student_id text not null unique,
  full_name text not null,
  created_at timestamptz not null default now()
);

alter table public.students enable row level security;
revoke all on table public.students from anon, authenticated;
