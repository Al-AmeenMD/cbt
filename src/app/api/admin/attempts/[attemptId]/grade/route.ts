import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { computeAttemptScores } from "@/lib/grading";

type RouteContext = { params: Promise<{ attemptId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { attemptId } = await context.params;
  const body = await request.json();
  const marks: { questionId: string; score: number }[] = Array.isArray(
    body?.marks
  )
    ? body.marks
    : [];

  if (marks.length === 0) {
    return NextResponse.json(
      { error: "No marks provided." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: attempt, error: attErr } = await supabase
    .from("attempts")
    .select("*")
    .eq("id", attemptId)
    .single();

  if (attErr || !attempt) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  const { data: questions, error: qErr } = await supabase
    .from("questions")
    .select("id, type, points, options(id, is_correct)")
    .eq("quiz_id", attempt.quiz_id);

  if (qErr || !questions) {
    return NextResponse.json(
      { error: qErr?.message ?? "Failed to load questions." },
      { status: 500 }
    );
  }

  const codeQuestionMap = new Map<string, number>();
  for (const q of questions) {
    if (q.type === "code") {
      codeQuestionMap.set(q.id, Number(q.points) || 1);
    }
  }

  for (const item of marks) {
    const maxPts = codeQuestionMap.get(item.questionId);
    if (maxPts === undefined) continue;
    const score = Number(item.score);
    if (!Number.isFinite(score) || score < 0 || score > maxPts) {
      return NextResponse.json(
        { error: `Score must be between 0 and ${maxPts}.` },
        { status: 400 }
      );
    }

    await supabase.from("answers").upsert(
      {
        attempt_id: attemptId,
        question_id: item.questionId,
        manual_score: score,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "attempt_id,question_id" }
    );
  }

  const { data: allAnswers } = await supabase
    .from("answers")
    .select("question_id, selected_option_id, manual_score")
    .eq("attempt_id", attemptId);

  const allGradeableById = new Map(
    questions.map((q) => {
      const opts = Array.isArray(q.options) ? q.options : [];
      const correctOpt = opts.find((o: { is_correct: boolean }) => o.is_correct);
      return [
        q.id,
        {
          id: q.id,
          type: q.type as "mcq" | "code",
          points: Number(q.points) || 1,
          correctOptionId: correctOpt ? correctOpt.id : null,
        },
      ];
    })
  );

  const storedOrder: { questionId: string }[] = Array.isArray(
    attempt.shuffled_order
  )
    ? attempt.shuffled_order
    : [];

  const gradeableQuestions =
    storedOrder.length > 0
      ? storedOrder
          .map((e) => allGradeableById.get(e.questionId))
          .filter((q): q is NonNullable<typeof q> => Boolean(q))
      : [...allGradeableById.values()];

  const scores = computeAttemptScores(gradeableQuestions, allAnswers ?? []);

  const { data: updatedAttempt, error: updErr } = await supabase
    .from("attempts")
    .update({
      mcq_score: scores.mcqScore,
      manual_score: scores.manualScore,
      total_score: scores.totalScore,
      max_score: scores.maxScore,
    })
    .eq("id", attemptId)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  return NextResponse.json({ attempt: updatedAttempt });
}
