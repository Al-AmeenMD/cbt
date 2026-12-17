import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id: quizId } = await context.params;
  const supabase = getSupabaseAdmin();

  const { data: quiz, error: quizErr } = await supabase
    .from("quizzes")
    .select("*")
    .eq("id", quizId)
    .single();

  if (quizErr || !quiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  const [{ data: questions }, { data: attempts }] = await Promise.all([
    supabase
      .from("questions")
      .select("id, type, prompt, points, sort_order, options(id, text, is_correct, sort_order)")
      .eq("quiz_id", quizId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("attempts")
      .select("*")
      .eq("quiz_id", quizId)
      .order("submitted_at", { ascending: false, nullsFirst: false })
      .order("started_at", { ascending: false }),
  ]);

  const attemptIds = (attempts ?? []).map((a) => a.id);
  let answers: {
    id: string;
    attempt_id: string;
    question_id: string;
    selected_option_id: string | null;
    code_answer: string | null;
    is_correct: boolean | null;
    manual_score: number | null;
  }[] = [];

  if (attemptIds.length > 0) {
    const { data: ansData } = await supabase
      .from("answers")
      .select(
        "id, attempt_id, question_id, selected_option_id, code_answer, is_correct, manual_score"
      )
      .in("attempt_id", attemptIds);
    answers = ansData ?? [];
  }

  const answersByAttempt = new Map<string, typeof answers>();
  for (const ans of answers) {
    const list = answersByAttempt.get(ans.attempt_id) ?? [];
    list.push(ans);
    answersByAttempt.set(ans.attempt_id, list);
  }

  const normalizedQuestions = (questions ?? []).map((q) => ({
    id: q.id,
    type: q.type as "mcq" | "code",
    prompt: q.prompt,
    points: Number(q.points) || 1,
    options: [...(Array.isArray(q.options) ? q.options : [])].sort(
      (a: { sort_order: number }, b: { sort_order: number }) =>
        a.sort_order - b.sort_order
    ),
  }));

  const mcqQuestions = normalizedQuestions.filter((q) => q.type === "mcq");
  const codeQuestions = normalizedQuestions.filter((q) => q.type === "code");

  const results = (attempts ?? []).map((attempt) => {
    const attemptAnswers = answersByAttempt.get(attempt.id) ?? [];
    const answeredCount = attemptAnswers.filter(
      (a) =>
        Boolean(a.selected_option_id) ||
        Boolean(a.code_answer && a.code_answer.trim().length > 0)
    ).length;

    return {
      ...attempt,
      mcq_score: Number(attempt.mcq_score ?? 0),
      manual_score: Number(attempt.manual_score ?? 0),
      total_score: Number(attempt.total_score ?? 0),
      max_score: Number(attempt.max_score ?? 0),
      tab_switches: Number(attempt.tab_switches ?? 0),
      extra_minutes: Number(attempt.extra_minutes ?? 0),
      answered_count: answeredCount,
      answers: attemptAnswers,
    };
  });

  // Per-question MCQ accuracy analytics across submitted attempts
  const submittedResults = results.filter((r) => r.status === "submitted");
  const questionAnalytics = mcqQuestions.map((mq) => {
    const correctOption = mq.options.find(
      (o: { is_correct: boolean }) => o.is_correct
    );
    let correctCount = 0;
    for (const att of submittedResults) {
      const ans = att.answers.find(
        (a: { question_id: string; selected_option_id: string | null }) =>
          a.question_id === mq.id
      );
      if (
        correctOption &&
        ans?.selected_option_id &&
        ans.selected_option_id === correctOption.id
      ) {
        correctCount++;
      }
    }
    const totalSubmitted = submittedResults.length;
    const accuracyPercent =
      totalSubmitted > 0
        ? Math.round((correctCount / totalSubmitted) * 100)
        : 0;
    return {
      questionId: mq.id,
      prompt: mq.prompt,
      correctCount,
      totalSubmitted,
      accuracyPercent,
    };
  });

  return NextResponse.json({
    quiz,
    serverNow: new Date().toISOString(),
    totalQuestions: normalizedQuestions.length,
    mcqQuestions,
    codeQuestions,
    questionAnalytics,
    results,
  });
}
