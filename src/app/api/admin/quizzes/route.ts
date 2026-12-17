import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { parseStudentIdList, slugify } from "@/lib/shuffle";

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

  const [{ data: questions }, { data: attempts }, { data: assignments }] =
    await Promise.all([
      supabase.from("questions").select("quiz_id"),
      supabase.from("attempts").select("quiz_id, status"),
      supabase.from("quiz_students").select("quiz_id"),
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

  const assignedCounts = new Map<string, number>();
  for (const s of assignments ?? []) {
    assignedCounts.set(s.quiz_id, (assignedCounts.get(s.quiz_id) ?? 0) + 1);
  }

  const summaries = (quizzes ?? []).map((quiz) => ({
    ...quiz,
    question_count: questionCounts.get(quiz.id) ?? 0,
    submission_count: submissionCounts.get(quiz.id) ?? 0,
    assigned_student_count: assignedCounts.get(quiz.id) ?? 0,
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
  const accessPassword =
    typeof body?.access_password === "string"
      ? body.access_password.trim()
      : "";
  const assignedStudentIds = parseStudentIdList(body?.assigned_student_ids);
  const showResults = Boolean(body?.show_results);
  const showReview = Boolean(body?.show_review);
  const opensAt =
    typeof body?.opens_at === "string" && body.opens_at.trim()
      ? new Date(body.opens_at).toISOString()
      : null;
  const closesAt =
    typeof body?.closes_at === "string" && body.closes_at.trim()
      ? new Date(body.closes_at).toISOString()
      : null;
  const rawLimit = body?.question_limit;
  const questionLimit =
    rawLimit === null || rawLimit === undefined || rawLimit === ""
      ? null
      : Number(rawLimit);
  const rawPass = body?.pass_percentage;
  const passPercentage =
    rawPass === null || rawPass === undefined || rawPass === ""
      ? null
      : Number(rawPass);
  const notice = typeof body?.notice === "string" ? body.notice.trim() : "";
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
  if (!accessPassword) {
    return NextResponse.json(
      { error: "A test password is required." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    return NextResponse.json(
      { error: "Duration must be a positive whole number of minutes." },
      { status: 400 }
    );
  }

  if (opensAt && closesAt && new Date(closesAt) <= new Date(opensAt)) {
    return NextResponse.json(
      { error: "Close time must be after open time." },
      { status: 400 }
    );
  }

  if (
    questionLimit !== null &&
    (!Number.isInteger(questionLimit) || questionLimit <= 0)
  ) {
    return NextResponse.json(
      { error: "Question limit must be a positive whole number or left blank." },
      { status: 400 }
    );
  }

  if (
    passPercentage !== null &&
    (!Number.isInteger(passPercentage) ||
      passPercentage < 0 ||
      passPercentage > 100)
  ) {
    return NextResponse.json(
      { error: "Pass mark must be a whole number between 0 and 100." },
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
      show_review: showReview,
      opens_at: opensAt,
      closes_at: closesAt,
      question_limit: questionLimit,
      pass_percentage: passPercentage,
      notice,
      access_password: accessPassword,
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

  if (assignedStudentIds.length > 0) {
    await supabase.from("quiz_students").insert(
      assignedStudentIds.map((student_id) => ({
        quiz_id: data.id,
        student_id,
      }))
    );
  }

  return NextResponse.json(
    { quiz: data, assignedStudentIds },
    { status: 201 }
  );
}
