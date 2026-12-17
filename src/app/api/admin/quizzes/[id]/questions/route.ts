import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id: quizId } = await context.params;
  const body = await request.json();

  const type = body?.type === "code" ? "code" : "mcq";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const points = Number(body?.points ?? 1);

  if (!prompt) {
    return NextResponse.json(
      { error: "Question text is required." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(points) || points <= 0) {
    return NextResponse.json(
      { error: "Points must be a positive whole number." },
      { status: 400 }
    );
  }

  let validatedOptions: { text: string; is_correct: boolean; sort_order: number }[] = [];
  if (type === "mcq") {
    const rawOptions = Array.isArray(body?.options) ? body.options : [];
    validatedOptions = rawOptions
      .map((opt: { text?: unknown; is_correct?: unknown }, index: number) => ({
        text: typeof opt?.text === "string" ? opt.text.trim() : "",
        is_correct: Boolean(opt?.is_correct),
        sort_order: index,
      }))
      .filter((opt: { text: string }) => opt.text.length > 0);

    if (validatedOptions.length < 2) {
      return NextResponse.json(
        { error: "MCQ questions must have at least 2 options." },
        { status: 400 }
      );
    }
    const correctCount = validatedOptions.filter((o) => o.is_correct).length;
    if (correctCount !== 1) {
      return NextResponse.json(
        { error: "Select exactly one correct option." },
        { status: 400 }
      );
    }
  }

  const supabase = getSupabaseAdmin();

  const { count } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId);

  const { data: question, error: qErr } = await supabase
    .from("questions")
    .insert({
      quiz_id: quizId,
      type,
      prompt,
      points,
      sort_order: count ?? 0,
    })
    .select("*")
    .single();

  if (qErr || !question) {
    return NextResponse.json(
      { error: qErr?.message ?? "Failed to create question." },
      { status: 500 }
    );
  }

  let options: unknown[] = [];
  if (type === "mcq") {
    const { data: insertedOptions, error: optErr } = await supabase
      .from("options")
      .insert(
        validatedOptions.map((o) => ({
          question_id: question.id,
          text: o.text,
          is_correct: o.is_correct,
          sort_order: o.sort_order,
        }))
      )
      .select("*");

    if (optErr) {
      return NextResponse.json({ error: optErr.message }, { status: 500 });
    }
    options = insertedOptions ?? [];
  }

  return NextResponse.json(
    { question: { ...question, options } },
    { status: 201 }
  );
}
