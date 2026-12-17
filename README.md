# CBT Exam Portal

A simple, reliable Computer-Based Test (CBT) web app for running multiple separate tests, built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase**, ready to deploy on **Vercel**.

## Features

- **Multi-test Admin Dashboard (`/admin`)**: Protected by a single password (`ADMIN_PASSWORD`) with an HTTP-only signed session cookie. Create, open/close, edit, duplicate, and delete tests with confirmation.
- **Per-test Question Management**: Add, edit, and delete MCQ and Python **code** questions (manual marking). Bulk import MCQs from `.xlsx` with row validation and preview, plus a downloadable template (`public/sample-questions-template.xlsx` or `/api/admin/template`).
- **Student Exam Flow (`/` and `/t/[slug]`)**: Mobile-friendly layout, one attempt per Student ID per test (resumes on refresh/reconnect), per-student shuffled questions & options (graded strictly by option ID), server-synced countdown timer, autosave on every answer, confirmation modal on manual submit, and auto-submit at `00:00`.
- **Results & Excel Export**: View each student's MCQ score, code answers, enter manual code marks, and export results to `.xlsx`.
- **Security**: Correct answers are never sent to the browser. All database reads/writes happen server-side with `SUPABASE_SERVICE_ROLE_KEY`; all Supabase tables have RLS enabled with direct `anon`/`authenticated` access revoked. Late submissions past the server deadline + 10s grace period are rejected.

---

## Setup Guide

### 1. Supabase Project & Database Schema

A Supabase project (`cbt-platform`) has already been provisioned with the schema applied, or you can use any new Supabase project:

1. Create a project in [Supabase](https://supabase.com/dashboard).
2. Open **SQL Editor** and run the migration SQL in [`supabase/migrations/001_init_cbt_schema.sql`](supabase/migrations/001_init_cbt_schema.sql).
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`)

### 2. Environment Variables

Copy `.env.example` to `.env.local` for local development (and add the same variables in Vercel):

```env
SUPABASE_URL=https://szaayijkhspxduxdweyg.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
ADMIN_PASSWORD=choose-a-strong-admin-password
```

> **Important:** Never prefix `SUPABASE_SERVICE_ROLE_KEY` or `ADMIN_PASSWORD` with `NEXT_PUBLIC_`.

### 3. Run Locally

```bash
npm install
npm run dev
```

- Student portal: `http://localhost:3000`
- Admin dashboard: `http://localhost:3000/admin`

### 4. Deploy to Vercel

1. Push this repository to GitHub.
2. Go to [Vercel](https://vercel.com/new) and import the repository.
3. Add the three environment variables (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`) in **Project Settings → Environment Variables**.
4. Click **Deploy**.

---

## Project Structure

```text
├── public/
│   └── sample-questions-template.xlsx   # 5 example Python MCQs for bulk import
├── supabase/
│   └── migrations/
│       └── 001_init_cbt_schema.sql      # Full schema, indexes, and RLS lockdown
└── src/
    ├── lib/
    │   ├── auth.ts                      # Signed admin session cookie + password check
    │   ├── excel.ts                     # xlsx template, parser/validator, results exporter
    │   ├── grading.ts                   # Server-side option-ID grading & deadline+grace check
    │   ├── shuffle.ts                   # Fisher-Yates shuffle & slug/ID helpers
    │   ├── supabase.ts                  # Server-only Supabase service_role client
    │   └── types.ts                     # Shared TypeScript interfaces
    └── app/
        ├── page.tsx                     # Student home page (open tests only)
        ├── t/[slug]/                    # Student test-taking flow
        ├── admin/                       # Admin login, dashboard & per-test editor
        └── api/
            ├── admin/                   # Protected admin CRUD, import, grading & export APIs
            └── student/                 # Start/resume, autosave & server-marked submit APIs
```
