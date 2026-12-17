import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function StudentPerformancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    redirect("/admin");
  }

  const { id } = await params;
  const supabase = getSupabaseAdmin();

  const { data: student } = await supabase
    .from("students")
    .select("*")
    .eq("id", id)
    .single();

  if (!student) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex flex-col items-center justify-center p-6">
        <p className="text-sm text-[#5E5B55]">Student not found.</p>
        <Link
          href="/admin/students"
          className="mt-4 text-sm font-semibold text-[#143D30] underline"
        >
          Back to Student Directory
        </Link>
      </div>
    );
  }

  const { data: attempts } = await supabase
    .from("attempts")
    .select(
      "id, quiz_id, status, started_at, submitted_at, mcq_score, manual_score, total_score, max_score, tab_switches, quizzes(id, title, pass_percentage)"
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
      quizTitle: q?.title ?? "Assessment",
      status: att.status,
      submittedAt: att.submitted_at,
      startedAt: att.started_at,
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
  const totalTabSwitches = history.reduce((sum, h) => sum + h.tabSwitches, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF]">
      <header className="bg-white border-b border-[#E4DFD6] sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/students"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#5E5B55] hover:text-[#161614]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Directory
            </Link>
            <span className="text-[#D8D2C7]">/</span>
            <h1 className="font-serif text-xl font-medium text-[#161614]">
              Candidate Profile
            </h1>
          </div>
          <span className="font-mono text-xs font-semibold text-[#143D30] bg-[#EBF5EF] border border-[#C6E4D2] px-2.5 py-1">
            {student.student_id}
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5E5B55]">
                Candidate Performance Record
              </p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#161614]">
                {student.full_name}
              </h2>
            </div>
            {student.cohort && (
              <span className="text-xs font-semibold bg-[#F4F2EC] border border-[#E4DFD6] px-3 py-1 text-[#5E5B55]">
                {student.cohort}
              </span>
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 border border-[#E4DFD6] divide-y sm:divide-y-0 divide-x divide-[#E4DFD6]">
            <div className="p-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                Tests Taken
              </div>
              <div className="mt-1 font-serif text-2xl font-medium text-[#161614] tabular-nums">
                {history.length}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                Submitted
              </div>
              <div className="mt-1 font-serif text-2xl font-medium text-[#1F6E4A] tabular-nums">
                {submitted.length}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                Average Score
              </div>
              <div className="mt-1 font-serif text-2xl font-medium text-[#143D30] tabular-nums">
                {averagePercent !== null ? `${averagePercent}%` : "—"}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                Total Tab Switches
              </div>
              <div className="mt-1 font-serif text-2xl font-medium text-[#161614] tabular-nums">
                {totalTabSwitches}
              </div>
            </div>
          </div>
        </div>

        {/* Attempts Table */}
        <div className="bg-white border border-[#E4DFD6]">
          <div className="px-5 py-3.5 border-b border-[#E4DFD6] bg-[#FAF9F6]">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
              Assessment History ({history.length})
            </h3>
          </div>

          {history.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5E5B55]">
              This student has not started any tests yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E4DFD6] text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5E5B55]">
                  <tr>
                    <th className="px-4 py-3">Assessment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Tab Switches</th>
                    <th className="px-4 py-3 text-right">Slip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {history.map((h) => (
                    <tr key={h.attemptId} className="hover:bg-[#FAF9F6]/60">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/tests/${h.quizId}?tab=results`}
                          className="font-medium text-[#161614] hover:text-[#143D30] hover:underline"
                        >
                          {h.quizTitle}
                        </Link>
                        <div className="text-xs text-[#5E5B55] mt-0.5">
                          {h.submittedAt
                            ? `Submitted ${new Date(h.submittedAt).toLocaleString()}`
                            : `Started ${new Date(h.startedAt).toLocaleString()}`}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 border ${
                            h.status === "submitted"
                              ? "bg-[#EBF5EF] text-[#1F6E4A] border-[#C6E4D2]"
                              : "bg-[#FEF6E6] text-[#A15C07] border-[#F0D59E]"
                          }`}
                        >
                          {h.status === "submitted"
                            ? "Submitted"
                            : "In Progress"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        <span className="font-semibold text-[#161614]">
                          {h.totalScore} / {h.maxScore}
                        </span>{" "}
                        <span className="text-[#5E5B55]">({h.percentage}%)</span>
                        {h.passed !== null && (
                          <span
                            className={`ml-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase border ${
                              h.passed
                                ? "bg-[#EBF5EF] text-[#1F6E4A] border-[#C6E4D2]"
                                : "bg-[#FEF0EE] text-[#B42318] border-[#F4C2BA]"
                            }`}
                          >
                            {h.passed ? "Pass" : "Fail"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#5E5B55]">
                        {h.tabSwitches}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/attempts/${h.attemptId}/print`}
                          target="_blank"
                          className="inline-flex items-center gap-1 border border-[#D8D2C7] bg-white px-2.5 py-1 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Slip
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
