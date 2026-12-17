import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const supabase = getSupabaseAdmin();

  const { data: student, error: stuErr } = await supabase
    .from("students")
    .select("*")
    .eq("id", id)
    .single();

  if (stuErr || !student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  const { data: attempts } = await supabase
    .from("attempts")
    .select(
      "id, quiz_id, status, started_at, submitted_at, mcq_score, manual_score, total_score, max_score, tab_switches, extra_minutes, quizzes(id, title, slug, pass_percentage)"
    )
    .eq("student_id", student.student_id)
    .order("started_at", { ascending: false });

  const history = (attempts ?? []).map((att) => {
    const q = Array.isArray(att.quizzes) ? att.quizzes[0] : att.quizzes;
    const total = Number(att.total_score ?? 0);
    const max = Number(att.max_score ?? 0);
    const percentage = max > 0 ? Math.round((total / max) * 100) : 0;
    const passPct =
      typeof q?.pass_percentage === "number" ? q.pass_percentage : null;

    return {
      attemptId: att.id,
      quizId: att.quiz_id,
      quizTitle: q?.title ?? "Deleted Test",
      quizSlug: q?.slug ?? "",
      status: att.status,
      startedAt: att.started_at,
      submittedAt: att.submitted_at,
      mcqScore: Number(att.mcq_score ?? 0),
      manualScore: Number(att.manual_score ?? 0),
      totalScore: total,
      maxScore: max,
      percentage,
      passPercentage: passPct,
      passed:
        att.status === "submitted" && passPct !== null
          ? percentage >= passPct
          : null,
      tabSwitches: Number(att.tab_switches ?? 0),
    };
  });

  const submitted = history.filter((h) => h.status === "submitted");
  const averagePercent =
    submitted.length > 0
      ? Math.round(
          submitted.reduce((sum, h) => sum + h.percentage, 0) / submitted.length
        )
      : null;

  return NextResponse.json({
    student,
    summary: {
      testsTaken: history.length,
      submittedCount: submitted.length,
      averagePercent,
      totalTabSwitches: history.reduce((sum, h) => sum + h.tabSwitches, 0),
    },
    history,
  });
}
