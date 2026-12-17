import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeStudentId } from "@/lib/shuffle";
import { computeAttemptScores, isPastDeadlineWithGrace } from "@/lib/grading";

type RouteContext = { params: Promise<{ attemptId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { attemptId } = await context.params;
  const body = await request.json();

  const studentId = normalizeStudentId(
    typeof body?.studentId === "string" ? body.studentId : ""
  );

  if (!studentId) {
    return NextResponse.json({ error: "Missing studentId." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  const { data: attempt, error: attErr } = await supabase
    .from("attempts")
    .select("*")
    .eq("id", attemptId)
    .single();

  if (attErr || !attempt || attempt.student_id !== studentId) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  const { data: quiz, error: quizErr } = await supabase
    .from("quizzes")
    .select("id, duration_minutes, show_results")
    .eq("id", attempt.quiz_id)
    .single();

  if (quizErr || !quiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  const { data: questions, error: qErr } = await supabase
    .from("questions")
    .select("id, type, points, options(id, is_correct)")
    .eq("quiz_id", quiz.id);

  if (qErr || !questions) {
    return NextResponse.json(
      { error: qErr?.message ?? "Failed to load questions." },
      { status: 500 }
    );
  }

  const hasCodeQuestions = questions.some((q) => q.type === "code");

  // Idempotent return if already submitted
  if (attempt.status === "submitted") {
    return NextResponse.json({
      status: "submitted",
      submittedAt: attempt.submitted_at,
      showResults: quiz.show_results,
      score: quiz.show_results
        ? {
            mcqScore: Number(attempt.mcq_score ?? 0),
            manualScore: Number(attempt.manual_score ?? 0),
            totalScore: Number(attempt.total_score ?? 0),
            maxScore: Number(attempt.max_score ?? 0),
            hasCodeQuestions,
          }
        : null,
    });
  }

  // Enforce server deadline + 10 second grace period
  if (isPastDeadlineWithGrace(attempt.started_at, quiz.duration_minutes)) {
    return NextResponse.json(
      {
        error:
          "Submission rejected: the test deadline (including grace period) has passed.",
        expired: true,
      },
      { status: 400 }
    );
  }

  const { data: answers } = await supabase
    .from("answers")
    .select("id, question_id, selected_option_id, manual_score")
    .eq("attempt_id", attemptId);

  const gradeableQuestions = questions.map((q) => {
    const opts = Array.isArray(q.options) ? q.options : [];
    const correctOpt = opts.find((o: { is_correct: boolean }) => o.is_correct);
    return {
      id: q.id,
      type: q.type as "mcq" | "code",
      points: Number(q.points) || 1,
      correctOptionId: correctOpt ? correctOpt.id : null,
    };
  });

  const scores = computeAttemptScores(gradeableQuestions, answers ?? []);

  // Persist per-answer is_correct for MCQ answers
  for (const ans of answers ?? []) {
    const isCorrect = scores.perQuestionCorrect[ans.question_id];
    if (typeof isCorrect === "boolean") {
      await supabase
        .from("answers")
        .update({ is_correct: isCorrect })
        .eq("id", ans.id);
    }
  }

  const submittedAt = new Date().toISOString();
  const { error: updErr } = await supabase
    .from("attempts")
    .update({
      status: "submitted",
      submitted_at: submittedAt,
      mcq_score: scores.mcqScore,
      manual_score: scores.manualScore,
      total_score: scores.totalScore,
      max_score: scores.maxScore,
    })
    .eq("id", attemptId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  return NextResponse.json({
    status: "submitted",
    submittedAt,
    showResults: quiz.show_results,
    score: quiz.show_results
      ? {
          mcqScore: scores.mcqScore,
          manualScore: scores.manualScore,
          totalScore: scores.totalScore,
          maxScore: scores.maxScore,
          hasCodeQuestions,
        }
      : null,
  });
}
