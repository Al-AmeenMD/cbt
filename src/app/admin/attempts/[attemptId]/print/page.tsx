import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { ShuffledQuestionEntry } from "@/lib/types";
import FormattedPrompt from "@/components/FormattedPrompt";
import PrintButton from "./PrintButton";

export const dynamic = "force-dynamic";

export default async function PrintableResultSlipPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    redirect("/admin");
  }

  const { attemptId } = await params;
  const supabase = getSupabaseAdmin();

  const { data: attempt } = await supabase
    .from("attempts")
    .select("*")
    .eq("id", attemptId)
    .single();

  if (!attempt) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex items-center justify-center p-6">
        <p className="text-sm text-[#5E5B55]">Attempt not found.</p>
      </div>
    );
  }

  const [{ data: quiz }, { data: questions }, { data: answers }, { data: stu }] =
    await Promise.all([
      supabase.from("quizzes").select("*").eq("id", attempt.quiz_id).single(),
      supabase
        .from("questions")
        .select("id, type, prompt, points, options(id, text, is_correct)")
        .eq("quiz_id", attempt.quiz_id),
      supabase.from("answers").select("*").eq("attempt_id", attempt.id),
      supabase
        .from("students")
        .select("cohort")
        .eq("student_id", attempt.student_id)
        .maybeSingle(),
    ]);

  const qById = new Map((questions ?? []).map((q) => [q.id, q]));
  const ansByQ = new Map((answers ?? []).map((a) => [a.question_id, a]));
  const order: ShuffledQuestionEntry[] = Array.isArray(attempt.shuffled_order)
    ? attempt.shuffled_order
    : [];

  const orderedQuestions =
    order.length > 0
      ? order
          .map((e) => qById.get(e.questionId))
          .filter((q): q is NonNullable<typeof q> => Boolean(q))
      : questions ?? [];

  const totalScore = Number(attempt.total_score ?? 0);
  const maxScore = Number(attempt.max_score ?? 0);
  const pct = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#F6F4EF] print:bg-white py-8 px-4 print:p-0">
      <div className="max-w-3xl mx-auto">
        {/* Top Action Bar (hidden when printing) */}
        <div className="flex items-center justify-between gap-3 mb-6 print:hidden">
          <Link
            href={`/admin/tests/${attempt.quiz_id}?tab=results`}
            className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5E5B55] hover:text-[#161614]"
          >
            ← Back to Results
          </Link>
          <PrintButton />
        </div>

        {/* Printable Sheet */}
        <div className="bg-white border border-[#E4DFD6] border-t-[4px] border-t-[#143D30] print:border-0 p-8 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E4DFD6]">
            <div>
              <div className="font-serif text-2xl font-semibold text-[#161614]">
                ExamDesk<span className="text-[#143D30]">.</span>
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5E5B55] mt-0.5">
                Official Candidate Result Slip
              </p>
            </div>
            <div className="text-right">
              <div className="text-[11px] uppercase tracking-[0.12em] text-[#5E5B55]">
                Final Score
              </div>
              <div className="font-serif text-3xl font-semibold text-[#143D30] tabular-nums">
                {totalScore} / {maxScore}{" "}
                <span className="text-base font-mono text-[#5E5B55]">
                  ({pct}%)
                </span>
              </div>
              {typeof quiz?.pass_percentage === "number" &&
                attempt.status === "submitted" && (
                  <div className="mt-1">
                    <span
                      className={`inline-block px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] border ${
                        pct >= quiz.pass_percentage
                          ? "bg-[#EBF5EF] text-[#1F6E4A] border-[#C6E4D2]"
                          : "bg-[#FEF0EE] text-[#B42318] border-[#F4C2BA]"
                      }`}
                    >
                      {pct >= quiz.pass_percentage ? "PASS" : "FAIL"} (Pass
                      mark: {quiz.pass_percentage}%)
                    </span>
                  </div>
                )}
            </div>
          </div>

          {/* Candidate & Assessment Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-[#FAF9F6] border border-[#E4DFD6] p-4 text-xs">
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-[#5E5B55]">
                Candidate
              </div>
              <div className="mt-1 font-semibold text-[#161614]">
                {attempt.student_name}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-[#5E5B55]">
                Student ID
              </div>
              <div className="mt-1 font-mono font-semibold text-[#143D30]">
                {attempt.student_id}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-[#5E5B55]">
                Assessment
              </div>
              <div className="mt-1 font-semibold text-[#161614]">
                {quiz?.title ?? "—"}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-[#5E5B55]">
                {stu?.cohort ? "Cohort" : "Submitted"}
              </div>
              <div className="mt-1 font-medium text-[#161614]">
                {stu?.cohort
                  ? stu.cohort
                  : attempt.submitted_at
                    ? new Date(attempt.submitted_at).toLocaleString()
                    : "In Progress"}
              </div>
            </div>
          </div>

          {/* Score Breakdown Row */}
          <div className="grid grid-cols-3 gap-4 border border-[#E4DFD6] divide-x divide-[#E4DFD6] text-center py-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-[#5E5B55]">
                MCQ Score
              </div>
              <div className="font-mono font-bold text-[#161614] mt-0.5">
                {Number(attempt.mcq_score ?? 0)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-[#5E5B55]">
                Code Score
              </div>
              <div className="font-mono font-bold text-[#161614] mt-0.5">
                {Number(attempt.manual_score ?? 0)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-[#5E5B55]">
                Tab Switches
              </div>
              <div className="font-mono font-bold text-[#161614] mt-0.5">
                {Number(attempt.tab_switches ?? 0)}
              </div>
            </div>
          </div>

          {/* Question-by-Question Breakdown */}
          <div className="space-y-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
              Question Breakdown ({orderedQuestions.length})
            </h2>
            {orderedQuestions.map((q, idx) => {
              const ans = ansByQ.get(q.id);
              const opts: { id: string; text: string; is_correct: boolean }[] =
                Array.isArray(q.options) ? q.options : [];
              const picked = opts.find((o) => o.id === ans?.selected_option_id);
              const correct = opts.find((o) => o.is_correct);
              const isRight = Boolean(picked?.is_correct);

              return (
                <div
                  key={q.id}
                  className="border border-[#E4DFD6] p-3.5 text-xs break-inside-avoid"
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="font-mono font-bold text-[#5E5B55]">
                      Q{idx + 1} · {q.type.toUpperCase()}
                    </span>
                    {q.type === "mcq" ? (
                      <span
                        className={`font-semibold ${
                          isRight ? "text-[#1F6E4A]" : "text-[#B42318]"
                        }`}
                      >
                        {isRight ? `Correct (+${q.points})` : "Incorrect (0)"}
                      </span>
                    ) : (
                      <span className="font-mono font-semibold text-[#143D30]">
                        Mark: {ans?.manual_score ?? "—"} / {q.points}
                      </span>
                    )}
                  </div>

                  <div className="font-serif text-sm text-[#161614]">
                    <FormattedPrompt text={q.prompt} />
                  </div>

                  {q.type === "mcq" ? (
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[#5E5B55]">
                      <span>
                        Selected:{" "}
                        <strong className="text-[#161614]">
                          {picked ? picked.text : "Unanswered"}
                        </strong>
                      </span>
                      {!isRight && correct && (
                        <span>
                          Correct:{" "}
                          <strong className="text-[#1F6E4A]">
                            {correct.text}
                          </strong>
                        </span>
                      )}
                    </div>
                  ) : (
                    <pre className="mt-2 bg-[#141716] text-[#F2F4F3] p-2.5 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                      {ans?.code_answer?.trim() || "(No answer submitted)"}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
