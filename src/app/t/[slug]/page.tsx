import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getEffectiveQuizState } from "@/lib/schedule";
import StudentTestClient from "./StudentTestClient";

export const dynamic = "force-dynamic";

export default async function StudentTestPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = getSupabaseAdmin();

  const { data: quiz } = await supabase
    .from("quizzes")
    .select(
      "id, title, slug, instructions, duration_minutes, status, opens_at, closes_at, question_limit"
    )
    .eq("slug", slug)
    .maybeSingle();

  if (!quiz) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex flex-col items-center justify-center px-4 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5E5B55]">
          404 · ExamDesk
        </p>
        <h1 className="mt-2 font-serif text-3xl font-medium text-[#161614]">
          Assessment Not Found
        </h1>
        <p className="mt-2 text-sm text-[#5E5B55] max-w-sm">
          This test link is invalid or the test has been removed by your
          instructor.
        </p>
        <Link
          href="/"
          className="mt-6 bg-[#143D30] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D2B22] transition-colors"
        >
          Return to ExamDesk
        </Link>
      </div>
    );
  }

  const { count } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quiz.id);

  const effectiveStatus = getEffectiveQuizState({
    status: quiz.status as "open" | "closed",
    opens_at: quiz.opens_at,
    closes_at: quiz.closes_at,
  });

  const totalPool = count ?? 0;
  const servedCount =
    typeof quiz.question_limit === "number" &&
    quiz.question_limit > 0 &&
    quiz.question_limit < totalPool
      ? quiz.question_limit
      : totalPool;

  return (
    <StudentTestClient
      quiz={{
        id: quiz.id,
        title: quiz.title,
        slug: quiz.slug,
        instructions: quiz.instructions,
        duration_minutes: quiz.duration_minutes,
        status: effectiveStatus,
        opens_at: quiz.opens_at ?? null,
        closes_at: quiz.closes_at ?? null,
        question_count: servedCount,
      }}
    />
  );
}
