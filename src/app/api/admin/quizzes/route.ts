import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { slugify } from "@/lib/shuffle";

export async function GET() {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const supabase = getSupabaseAdmin();
  const { data: quizzes, error } = await supabase
    .from("quizzes")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const [{ data: questions }, { data: attempts }] = await Promise.all([
    supabase.from("questions").select("quiz_id"),
    supabase.from("attempts").select("quiz_id, status"),
  ]);

  const questionCounts = new Map<string, number>();
  for (const q of questions ?? []) {
    questionCounts.set(q.quiz_id, (questionCounts.get(q.quiz_id) ?? 0) + 1);
  }

  const submissionCounts = new Map<string, number>();
  for (const a of attempts ?? []) {
    if (a.status === "submitted") {
      submissionCounts.set(
        a.quiz_id,
        (submissionCounts.get(a.quiz_id) ?? 0) + 1
      );
    }
  }

  const summaries = (quizzes ?? []).map((quiz) => ({
    ...quiz,
    question_count: questionCounts.get(quiz.id) ?? 0,
    submission_count: submissionCounts.get(quiz.id) ?? 0,
  }));

  return NextResponse.json({ quizzes: summaries });
}

export async function POST(request: Request) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const body = await request.json();
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const instructions =
    typeof body?.instructions === "string" ? body.instructions.trim() : "";
  const durationMinutes = Number(body?.duration_minutes);
  const rawSlug =
    typeof body?.slug === "string" && body.slug.trim()
      ? slugify(body.slug)
      : slugify(title);
  const showResults = Boolean(body?.show_results);
  const status = body?.status === "open" ? "open" : "closed";

  if (!title) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 });
  }
  if (!rawSlug) {
    return NextResponse.json(
      { error: "A valid URL slug is required." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    return NextResponse.json(
      { error: "Duration must be a positive whole number of minutes." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("quizzes")
    .insert({
      title,
      slug: rawSlug,
      instructions,
      duration_minutes: durationMinutes,
      status,
      show_results: showResults,
    })
    .select("*")
    .single();

  if (error) {
    const isDuplicate = error.code === "23505";
    return NextResponse.json(
      {
        error: isDuplicate
          ? `A test with slug "${rawSlug}" already exists.`
          : error.message,
      },
      { status: isDuplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ quiz: data }, { status: 201 });
}
