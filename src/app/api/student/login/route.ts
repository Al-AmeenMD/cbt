import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeStudentId } from "@/lib/shuffle";
import { isQuizCurrentlyOpen } from "@/lib/schedule";

export async function POST(request: Request) {
  const body = await request.json();
  const studentId = normalizeStudentId(
    typeof body?.studentId === "string" ? body.studentId : ""
  );
  const password =
    typeof body?.password === "string" ? body.password.trim() : "";

  if (!studentId) {
    return NextResponse.json(
      { error: "Please enter your Student ID." },
      { status: 400 }
    );
  }
  if (!password) {
    return NextResponse.json(
      { error: "Please enter the test password." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  // Find all quizzes assigned to this student ID
  const { data: assignments, error: assignErr } = await supabase
    .from("quiz_students")
    .select("quiz_id")
    .eq("student_id", studentId);

  if (assignErr) {
    return NextResponse.json({ error: assignErr.message }, { status: 500 });
  }

  const assignedQuizIds = (assignments ?? []).map((a) => a.quiz_id);
  if (assignedQuizIds.length === 0) {
    return NextResponse.json(
      {
        error:
          "No open tests matched your Student ID and test password. Please check with your instructor.",
      },
      { status: 401 }
    );
  }

  // Filter to open quizzes whose access_password and schedule window match
  const { data: quizzes, error: quizErr } = await supabase
    .from("quizzes")
    .select(
      "id, title, slug, instructions, duration_minutes, status, opens_at, closes_at, access_password, created_at"
    )
    .in("id", assignedQuizIds)
    .eq("status", "open")
    .order("created_at", { ascending: false });

  if (quizErr) {
    return NextResponse.json({ error: quizErr.message }, { status: 500 });
  }

  const nowMs = Date.now();
  const matchedQuizzes = (quizzes ?? []).filter(
    (q) =>
      (q.access_password ?? "").trim() === password &&
      isQuizCurrentlyOpen(
        {
          status: q.status as "open" | "closed",
          opens_at: q.opens_at,
          closes_at: q.closes_at,
        },
        nowMs
      )
  );

  if (matchedQuizzes.length === 0) {
    return NextResponse.json(
      {
        error:
          "No open tests matched your Student ID and test password. Please check with your instructor.",
      },
      { status: 401 }
    );
  }

  const matchedIds = matchedQuizzes.map((q) => q.id);
  const [{ data: questions }, { data: studentProfile }] = await Promise.all([
    supabase.from("questions").select("quiz_id").in("quiz_id", matchedIds),
    supabase
      .from("students")
      .select("full_name")
      .eq("student_id", studentId)
      .maybeSingle(),
  ]);

  const counts = new Map<string, number>();
  for (const q of questions ?? []) {
    counts.set(q.quiz_id, (counts.get(q.quiz_id) ?? 0) + 1);
  }

  // Never include access_password in response
  const publicQuizzes = matchedQuizzes.map((q) => ({
    id: q.id,
    title: q.title,
    slug: q.slug,
    instructions: q.instructions,
    duration_minutes: q.duration_minutes,
    question_count: counts.get(q.id) ?? 0,
  }));

  return NextResponse.json({
    studentId,
    studentName: studentProfile?.full_name ?? null,
    quizzes: publicQuizzes,
  });
}
