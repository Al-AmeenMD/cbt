import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string }> };

interface ImportQuestionInput {
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct: string;
}

export async function POST(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id: quizId } = await context.params;
  const body = await request.json();
  const rows: ImportQuestionInput[] = Array.isArray(body?.rows)
    ? body.rows
    : [];

  if (rows.length === 0) {
    return NextResponse.json(
      { error: "No questions provided for import." },
      { status: 400 }
    );
  }

  // Server-side validation of every row
  const validated: ImportQuestionInput[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const question = String(r?.question ?? "").trim();
    const option_a = String(r?.option_a ?? "").trim();
    const option_b = String(r?.option_b ?? "").trim();
    const option_c = String(r?.option_c ?? "").trim();
    const option_d = String(r?.option_d ?? "").trim();
    const correct = String(r?.correct ?? "").trim().toUpperCase();

    if (
      !question ||
      !option_a ||
      !option_b ||
      !option_c ||
      !option_d ||
      !["A", "B", "C", "D"].includes(correct)
    ) {
      return NextResponse.json(
        { error: `Invalid data at row ${i + 1}. Fix all errors before importing.` },
        { status: 400 }
      );
    }

    validated.push({
      question,
      option_a,
      option_b,
      option_c,
      option_d,
      correct,
    });
  }

  const supabase = getSupabaseAdmin();

  const { data: quiz } = await supabase
    .from("quizzes")
    .select("id")
    .eq("id", quizId)
    .single();

  if (!quiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  const { count } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId);

  const startOrder = count ?? 0;

  const questionInserts = validated.map((r, idx) => ({
    quiz_id: quizId,
    type: "mcq",
    prompt: r.question,
    points: 1,
    sort_order: startOrder + idx,
  }));

  const { data: insertedQuestions, error: qErr } = await supabase
    .from("questions")
    .insert(questionInserts)
    .select("id, sort_order")
    .order("sort_order", { ascending: true });

  if (qErr || !insertedQuestions) {
    return NextResponse.json(
      { error: qErr?.message ?? "Failed to insert questions." },
      { status: 500 }
    );
  }

  const optionInserts: {
    question_id: string;
    text: string;
    is_correct: boolean;
    sort_order: number;
  }[] = [];

  for (let i = 0; i < insertedQuestions.length; i++) {
    const q = insertedQuestions[i];
    const row = validated[i];
    const letters = [
      { key: "A", text: row.option_a },
      { key: "B", text: row.option_b },
      { key: "C", text: row.option_c },
      { key: "D", text: row.option_d },
    ];
    letters.forEach((opt, optIdx) => {
      optionInserts.push({
        question_id: q.id,
        text: opt.text,
        is_correct: row.correct === opt.key,
        sort_order: optIdx,
      });
    });
  }

  const { error: optErr } = await supabase.from("options").insert(optionInserts);
  if (optErr) {
    return NextResponse.json({ error: optErr.message }, { status: 500 });
  }

  return NextResponse.json(
    { importedCount: insertedQuestions.length },
    { status: 201 }
  );
}
