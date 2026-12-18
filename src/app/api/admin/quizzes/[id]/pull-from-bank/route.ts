import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { shuffleArray } from "@/lib/shuffle";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Pull questions from the Question Bank into a test.
 * Supports two modes:
 * 1. Manual: { bankQuestionIds: string[] }
 * 2. Auto-pull: { topic?: string, difficulty?: 'easy'|'medium'|'hard'|'all', type?: 'mcq'|'code'|'all', count: number }
 */
export async function POST(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id: quizId } = await context.params;
  const body = await request.json();
  const supabase = getSupabaseAdmin();

  const { data: quiz } = await supabase
    .from("quizzes")
    .select("id")
    .eq("id", quizId)
    .single();

  if (!quiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  let selectedBankQuestions: {
    id: string;
    type: string;
    prompt: string;
    points: number;
    bank_options: { text: string; is_correct: boolean; sort_order: number }[] | unknown;
  }[] = [];

  if (Array.isArray(body?.bankQuestionIds) && body.bankQuestionIds.length > 0) {
    const ids = body.bankQuestionIds.filter(
      (id: unknown): id is string => typeof id === "string" && id.length > 0
    );
    const { data, error } = await supabase
      .from("bank_questions")
      .select("id, type, prompt, points, bank_options(text, is_correct, sort_order)")
      .in("id", ids);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    selectedBankQuestions = data ?? [];
  } else {
    const count = Number(body?.count ?? 0);
    if (!Number.isInteger(count) || count <= 0) {
      return NextResponse.json(
        { error: "Specify a positive number of questions to pull." },
        { status: 400 }
      );
    }

    let query = supabase
      .from("bank_questions")
      .select("id, type, prompt, points, bank_options(text, is_correct, sort_order)");

    const course = typeof body?.course === "string" ? body.course.trim() : "";
    if (course && course !== "ALL") {
      query = query.eq("course", course);
    }

    const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
    if (topic && topic !== "ALL") {
      query = query.eq("topic", topic);
    }

    const difficulty =
      typeof body?.difficulty === "string" ? body.difficulty.toLowerCase() : "";
    if (["easy", "medium", "hard"].includes(difficulty)) {
      query = query.eq("difficulty", difficulty);
    }

    const type = typeof body?.type === "string" ? body.type.toLowerCase() : "";
    if (type === "mcq" || type === "code") {
      query = query.eq("type", type);
    }

    const { data: candidates, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const pool = candidates ?? [];
    if (pool.length === 0) {
      return NextResponse.json(
        { error: "No bank questions matched those filters." },
        { status: 404 }
      );
    }

    // Prefer bank questions whose prompt isn't already in this test
    const { data: existingQuizQs } = await supabase
      .from("questions")
      .select("prompt")
      .eq("quiz_id", quizId);
    const existingPrompts = new Set(
      (existingQuizQs ?? []).map((q) => q.prompt.trim())
    );

    const fresh = pool.filter((q) => !existingPrompts.has(q.prompt.trim()));
    const sourcePool = fresh.length >= count ? fresh : pool;
    selectedBankQuestions = shuffleArray(sourcePool).slice(
      0,
      Math.min(count, sourcePool.length)
    );
  }

  if (selectedBankQuestions.length === 0) {
    return NextResponse.json(
      { error: "No questions selected to pull." },
      { status: 400 }
    );
  }

  const { count: existingCount } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId);

  let nextOrder = existingCount ?? 0;
  let pulledCount = 0;

  for (const bq of selectedBankQuestions) {
    const { data: createdQ, error: qErr } = await supabase
      .from("questions")
      .insert({
        quiz_id: quizId,
        type: bq.type,
        prompt: bq.prompt,
        points: bq.points,
        sort_order: nextOrder++,
      })
      .select("id")
      .single();

    if (qErr || !createdQ) continue;
    pulledCount++;

    const opts = Array.isArray(bq.bank_options) ? bq.bank_options : [];
    if (bq.type === "mcq" && opts.length > 0) {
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

  return NextResponse.json({ pulledCount }, { status: 201 });
}
