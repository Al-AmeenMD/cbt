import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Copies selected questions (and their options) from any other test into this test.
 */
export async function POST(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id: targetQuizId } = await context.params;
  const body = await request.json();
  const questionIds: string[] = Array.isArray(body?.questionIds)
    ? body.questionIds.filter(
        (id: unknown): id is string => typeof id === "string" && id.length > 0
      )
    : [];

  if (questionIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one question to import." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: targetQuiz } = await supabase
    .from("quizzes")
    .select("id")
    .eq("id", targetQuizId)
    .single();

  if (!targetQuiz) {
    return NextResponse.json({ error: "Target test not found." }, { status: 404 });
  }

  const { data: sourceQuestions, error: srcErr } = await supabase
    .from("questions")
    .select("id, type, prompt, points, options(text, is_correct, sort_order)")
    .in("id", questionIds);

  if (srcErr || !sourceQuestions || sourceQuestions.length === 0) {
    return NextResponse.json(
      { error: srcErr?.message ?? "No matching source questions found." },
      { status: 404 }
    );
  }

  const { count } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", targetQuizId);

  let nextOrder = count ?? 0;
  let copiedCount = 0;

  for (const src of sourceQuestions) {
    const { data: createdQ, error: qErr } = await supabase
      .from("questions")
      .insert({
        quiz_id: targetQuizId,
        type: src.type,
        prompt: src.prompt,
        points: src.points,
        sort_order: nextOrder++,
      })
      .select("id")
      .single();

    if (qErr || !createdQ) continue;
    copiedCount++;

    const opts = Array.isArray(src.options) ? src.options : [];
    if (src.type === "mcq" && opts.length > 0) {
      await supabase.from("options").insert(
        opts.map((o: { text: string; is_correct: boolean; sort_order: number }) => ({
          question_id: createdQ.id,
          text: o.text,
          is_correct: o.is_correct,
          sort_order: o.sort_order,
        }))
      );
    }
  }

  return NextResponse.json({ copiedCount }, { status: 201 });
}
