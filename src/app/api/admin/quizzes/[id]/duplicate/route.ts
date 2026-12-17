import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const supabase = getSupabaseAdmin();

  const { data: sourceQuiz, error: quizErr } = await supabase
    .from("quizzes")
    .select("*")
    .eq("id", id)
    .single();

  if (quizErr || !sourceQuiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  const { data: sourceQuestions, error: qErr } = await supabase
    .from("questions")
    .select("*, options(*)")
    .eq("quiz_id", id)
    .order("sort_order", { ascending: true });

  if (qErr) {
    return NextResponse.json({ error: qErr.message }, { status: 500 });
  }

  const suffix = Math.random().toString(36).slice(2, 6);
  const newSlug = `${sourceQuiz.slug}-copy-${suffix}`.slice(0, 80);

  const { data: newQuiz, error: insertQuizErr } = await supabase
    .from("quizzes")
    .insert({
      title: `${sourceQuiz.title} (Copy)`,
      slug: newSlug,
      instructions: sourceQuiz.instructions,
      duration_minutes: sourceQuiz.duration_minutes,
      status: "closed",
      show_results: sourceQuiz.show_results,
      show_review: Boolean(sourceQuiz.show_review),
      opens_at: sourceQuiz.opens_at ?? null,
      closes_at: sourceQuiz.closes_at ?? null,
      question_limit: sourceQuiz.question_limit ?? null,
      pass_percentage: sourceQuiz.pass_percentage ?? null,
      notice: sourceQuiz.notice ?? "",
      access_password: sourceQuiz.access_password || "",
    })
    .select("*")
    .single();

  if (insertQuizErr || !newQuiz) {
    return NextResponse.json(
      { error: insertQuizErr?.message ?? "Failed to duplicate test." },
      { status: 500 }
    );
  }

  // Copy assigned students
  const { data: sourceStudents } = await supabase
    .from("quiz_students")
    .select("student_id")
    .eq("quiz_id", id);

  if (sourceStudents && sourceStudents.length > 0) {
    await supabase.from("quiz_students").insert(
      sourceStudents.map((s) => ({
        quiz_id: newQuiz.id,
        student_id: s.student_id,
      }))
    );
  }

  for (const q of sourceQuestions ?? []) {
    const { data: newQ, error: newQErr } = await supabase
      .from("questions")
      .insert({
        quiz_id: newQuiz.id,
        type: q.type,
        prompt: q.prompt,
        points: q.points,
        sort_order: q.sort_order,
      })
      .select("id")
      .single();

    if (newQErr || !newQ) continue;

    if (q.type === "mcq" && Array.isArray(q.options) && q.options.length > 0) {
      const optionRows = q.options.map(
        (opt: { text: string; is_correct: boolean; sort_order: number }) => ({
          question_id: newQ.id,
          text: opt.text,
          is_correct: opt.is_correct,
          sort_order: opt.sort_order,
        })
      );
      await supabase.from("options").insert(optionRows);
    }
  }

  return NextResponse.json({ quiz: newQuiz }, { status: 201 });
}
