import Link from "next/link";
import { Clock, FileText, ArrowRight, ShieldCheck } from "lucide-react";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

interface OpenQuiz {
  id: string;
  title: string;
  slug: string;
  instructions: string;
  duration_minutes: number;
  question_count: number;
}

async function getOpenQuizzes(): Promise<{
  quizzes: OpenQuiz[];
  configError: string | null;
}> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: quizzes, error } = await supabase
      .from("quizzes")
      .select("id, title, slug, instructions, duration_minutes")
      .eq("status", "open")
      .order("created_at", { ascending: false });

    if (error) {
      return { quizzes: [], configError: error.message };
    }

    const quizIds = (quizzes ?? []).map((q) => q.id);
    const counts = new Map<string, number>();

    if (quizIds.length > 0) {
      const { data: questions } = await supabase
        .from("questions")
        .select("quiz_id")
        .in("quiz_id", quizIds);

      for (const q of questions ?? []) {
        counts.set(q.quiz_id, (counts.get(q.quiz_id) ?? 0) + 1);
      }
    }

    return {
      quizzes: (quizzes ?? []).map((q) => ({
        ...q,
        question_count: counts.get(q.id) ?? 0,
      })),
      configError: null,
    };
  } catch (err) {
    return {
      quizzes: [],
      configError:
        err instanceof Error ? err.message : "Database is not configured.",
    };
  }
}

export default async function HomePage() {
  const { quizzes, configError } = await getOpenQuizzes();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-slate-900 text-lg"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white text-sm font-bold">
              CBT
            </span>
            <span>Exam Portal</span>
          </Link>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors"
          >
            <ShieldCheck className="h-4 w-4" />
            Admin
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Available Tests
          </h1>
          <p className="mt-1.5 text-slate-600">
            Select an open test below to begin, or open a direct test link
            shared by your instructor.
          </p>
        </div>

        {configError ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
            <p className="font-semibold">Setup required</p>
            <p className="mt-1 text-sm">{configError}</p>
          </div>
        ) : quizzes.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <FileText className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-slate-800">
              No tests are open right now
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Please wait for your instructor to open the test, then refresh
              this page.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {quizzes.map((quiz) => (
              <Link
                key={quiz.id}
                href={`/t/${quiz.slug}`}
                className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                      Open
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {quiz.duration_minutes} min
                    </span>
                  </div>
                  <h2 className="mt-3 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
                    {quiz.title}
                  </h2>
                  {quiz.instructions && (
                    <p className="mt-2 text-sm text-slate-600 line-clamp-2">
                      {quiz.instructions}
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-sm">
                  <span className="text-slate-500">
                    {quiz.question_count}{" "}
                    {quiz.question_count === 1 ? "question" : "questions"}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                    Start Test
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
