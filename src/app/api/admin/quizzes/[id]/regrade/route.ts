import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { computeAttemptScores } from "@/lib/grading";
import type { ShuffledQuestionEntry } from "@/lib/types";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Recalculates MCQ + manual scores for all submitted attempts of a quiz
 * using the current answer keys in the database.
 */
export async function POST(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id: quizId } = await context.params;
  const supabase = getSupabaseAdmin();

  const { data: questions, error: qErr } = await supabase
    .from("questions")
    .select("id, type, points, options(id, is_correct)")
    .eq("quiz_id", quizId);

  if (qErr || !questions) {
    return NextResponse.json(
      { error: qErr?.message ?? "Failed to load questions." },
      { status: 500 }
    );
  }

  const { data: attempts, error: attErr } = await supabase
    .from("attempts")
    .select("id, shuffled_order, status")
    .eq("quiz_id", quizId)
    .eq("status", "submitted");

  if (attErr) {
    return NextResponse.json({ error: attErr.message }, { status: 500 });
  }

  const submittedAttempts = attempts ?? [];
  if (submittedAttempts.length === 0) {
    return NextResponse.json({ regradedCount: 0 });
  }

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

  for (const att of submittedAttempts) {
    const { data: answers } = await supabase
      .from("answers")
      .select("id, question_id, selected_option_id, manual_score")
      .eq("attempt_id", att.id);

    const order: ShuffledQuestionEntry[] = Array.isArray(att.shuffled_order)
      ? att.shuffled_order
      : [];

    const servedQuestions =
      order.length > 0
        ? order
            .map((entry) => allGradeableById.get(entry.questionId))
            .filter((q): q is NonNullable<typeof q> => Boolean(q))
        : [...allGradeableById.values()];

    const scores = computeAttemptScores(servedQuestions, answers ?? []);

    for (const ans of answers ?? []) {
      const isCorrect = scores.perQuestionCorrect[ans.question_id];
      if (typeof isCorrect === "boolean") {
        await supabase
          .from("answers")
          .update({ is_correct: isCorrect })
          .eq("id", ans.id);
      }
    }

    await supabase
      .from("attempts")
      .update({
        mcq_score: scores.mcqScore,
        manual_score: scores.manualScore,
        total_score: scores.totalScore,
        max_score: scores.maxScore,
      })
      .eq("id", att.id);
  }

  return NextResponse.json({ regradedCount: submittedAttempts.length });
}
