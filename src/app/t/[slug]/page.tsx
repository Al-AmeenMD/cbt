import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase";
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
    .select("id, title, slug, instructions, duration_minutes, status")
    .eq("slug", slug)
    .maybeSingle();

  if (!quiz) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Test Not Found</h1>
        <p className="mt-2 text-sm text-slate-600">
          This test link is invalid or the test has been removed.
        </p>
        <Link
          href="/"
          className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Back to Available Tests
        </Link>
      </div>
    );
  }

  const { count } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quiz.id);

  return (
    <StudentTestClient
      quiz={{
        id: quiz.id,
        title: quiz.title,
        slug: quiz.slug,
        instructions: quiz.instructions,
        duration_minutes: quiz.duration_minutes,
        status: quiz.status as "open" | "closed",
        question_count: count ?? 0,
      }}
    />
  );
}
