import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeStudentId } from "@/lib/shuffle";
import { isPastDeadlineWithGrace } from "@/lib/grading";

type RouteContext = { params: Promise<{ attemptId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { attemptId } = await context.params;
  const body = await request.json();

  const studentId = normalizeStudentId(
    typeof body?.studentId === "string" ? body.studentId : ""
  );
  const questionId =
    typeof body?.questionId === "string" ? body.questionId : "";

  if (!studentId || !questionId) {
    return NextResponse.json(
      { error: "Missing studentId or questionId." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: attempt, error: attErr } = await supabase
    .from("attempts")
    .select("id, quiz_id, student_id, started_at, status, extra_minutes")
    .eq("id", attemptId)
    .single();

  if (attErr || !attempt || attempt.student_id !== studentId) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  if (attempt.status === "submitted") {
    return NextResponse.json(
      { error: "This attempt has already been submitted." },
      { status: 409 }
    );
  }

  const { data: quiz } = await supabase
    .from("quizzes")
    .select("duration_minutes, notice")
    .eq("id", attempt.quiz_id)
    .single();

  if (!quiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  const extraMinutes = Number(attempt.extra_minutes ?? 0);
  if (
    isPastDeadlineWithGrace(
      attempt.started_at,
      quiz.duration_minutes,
      Date.now(),
      extraMinutes
    )
  ) {
    return NextResponse.json(
      {
        error: "Time is up. Answers can no longer be saved.",
        expired: true,
      },
      { status: 400 }
    );
  }

  // Verify question belongs to this quiz
  const { data: question } = await supabase
    .from("questions")
    .select("id, type")
    .eq("id", questionId)
    .eq("quiz_id", attempt.quiz_id)
    .single();

  if (!question) {
    return NextResponse.json(
      { error: "Question does not belong to this test." },
      { status: 400 }
    );
  }

  const selectedOptionId =
    question.type === "mcq" && typeof body.selectedOptionId === "string"
      ? body.selectedOptionId
      : null;
  const codeAnswer =
    question.type === "code" && typeof body.codeAnswer === "string"
      ? body.codeAnswer
      : null;

  if (question.type === "mcq" && selectedOptionId) {
    const { data: opt } = await supabase
      .from("options")
      .select("id")
      .eq("id", selectedOptionId)
      .eq("question_id", questionId)
      .single();
    if (!opt) {
      return NextResponse.json(
        { error: "Invalid option for this question." },
        { status: 400 }
      );
    }
  }

  const { error: upsertErr } = await supabase.from("answers").upsert(
    {
      attempt_id: attemptId,
      question_id: questionId,
      selected_option_id: selectedOptionId,
      code_answer: codeAnswer,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "attempt_id,question_id" }
  );

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  return NextResponse.json({
    saved: true,
    savedAt: new Date().toISOString(),
    durationMinutes: Number(quiz.duration_minutes) + extraMinutes,
    extraMinutes,
    notice: quiz.notice ?? "",
  });
}
