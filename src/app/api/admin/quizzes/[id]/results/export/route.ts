import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { buildResultsExportBuffer } from "@/lib/excel";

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
      .select("id, type, prompt, points, sort_order")
      .eq("quiz_id", quizId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("attempts")
      .select("*")
      .eq("quiz_id", quizId)
      .order("submitted_at", { ascending: false, nullsFirst: false }),
  ]);

  const codeQuestions = (questions ?? []).filter((q) => q.type === "code");
  const attemptIds = (attempts ?? []).map((a) => a.id);

  let answers: {
    attempt_id: string;
    question_id: string;
    code_answer: string | null;
    manual_score: number | null;
  }[] = [];

  if (attemptIds.length > 0) {
    const { data: ansData } = await supabase
      .from("answers")
      .select("attempt_id, question_id, code_answer, manual_score")
      .in("attempt_id", attemptIds);
    answers = ansData ?? [];
  }

  const answerMap = new Map<
    string,
    { code_answer: string | null; manual_score: number | null }
  >();
  for (const ans of answers) {
    answerMap.set(`${ans.attempt_id}:${ans.question_id}`, ans);
  }

  const rows = (attempts ?? []).map((attempt) => {
    const codeAnswers: Record<string, string> = {};
    codeQuestions.forEach((cq, idx) => {
      const ans = answerMap.get(`${attempt.id}:${cq.id}`);
      codeAnswers[`Code Q${idx + 1} Answer`] = ans?.code_answer ?? "";
      codeAnswers[`Code Q${idx + 1} Mark (/${cq.points})`] =
        ans?.manual_score !== null && ans?.manual_score !== undefined
          ? String(ans.manual_score)
          : "";
    });

    const totalScore = Number(attempt.total_score ?? 0);
    const maxScore = Number(attempt.max_score ?? 0);
    const percentage =
      maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
    const passPct =
      typeof quiz.pass_percentage === "number" ? quiz.pass_percentage : null;
    const outcome =
      attempt.status !== "submitted"
        ? "In Progress"
        : passPct === null
          ? "—"
          : percentage >= passPct
            ? "Pass"
            : "Fail";

    return {
      studentName: attempt.student_name,
      studentId: attempt.student_id,
      status: attempt.status,
      mcqScore: Number(attempt.mcq_score ?? 0),
      manualScore: Number(attempt.manual_score ?? 0),
      totalScore,
      maxScore,
      percentage,
      outcome,
      tabSwitches: Number(attempt.tab_switches ?? 0),
      extraMinutes: Number(attempt.extra_minutes ?? 0),
      startedAt: attempt.started_at
        ? new Date(attempt.started_at).toISOString()
        : "",
      submittedAt: attempt.submitted_at
        ? new Date(attempt.submitted_at).toISOString()
        : "",
      codeAnswers,
    };
  });

  const buffer = buildResultsExportBuffer(quiz.title, rows);
  const filename = `${quiz.slug}-results.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
