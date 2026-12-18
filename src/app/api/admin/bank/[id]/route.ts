import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const body = await request.json();

  const type = body?.type === "code" ? "code" : "mcq";
  const course =
    typeof body?.course === "string" && body.course.trim()
      ? body.course.trim()
      : "General";
  const topic =
    typeof body?.topic === "string" && body.topic.trim()
      ? body.topic.trim()
      : "General";
  const difficulty =
    body?.difficulty === "easy" || body?.difficulty === "hard"
      ? body.difficulty
      : "medium";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const points = Number(body?.points ?? 1);

  if (!prompt) {
    return NextResponse.json(
      { error: "Question prompt is required." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(points) || points <= 0) {
    return NextResponse.json(
      { error: "Points must be a positive whole number." },
      { status: 400 }
    );
  }

  let validatedOptions: {
    text: string;
    is_correct: boolean;
    sort_order: number;
  }[] = [];

  if (type === "mcq") {
    const rawOptions = Array.isArray(body?.options) ? body.options : [];
    validatedOptions = rawOptions
      .map((opt: { text?: unknown; is_correct?: unknown }, idx: number) => ({
        text: typeof opt?.text === "string" ? opt.text.trim() : "",
        is_correct: Boolean(opt?.is_correct),
        sort_order: idx,
      }))
      .filter((o: { text: string }) => o.text.length > 0);

    if (validatedOptions.length < 2) {
      return NextResponse.json(
        { error: "MCQ questions must have at least 2 options." },
        { status: 400 }
      );
    }
    if (validatedOptions.filter((o) => o.is_correct).length !== 1) {
      return NextResponse.json(
        { error: "Select exactly one correct option." },
        { status: 400 }
      );
    }
  }

  const supabase = getSupabaseAdmin();
  const { data: updated, error: qErr } = await supabase
    .from("bank_questions")
    .update({ type, course, topic, difficulty, prompt, points })
    .eq("id", id)
    .select("*")
    .single();

  if (qErr || !updated) {
    return NextResponse.json(
      { error: qErr?.message ?? "Bank question not found." },
      { status: 404 }
    );
  }

  // Replace bank options cleanly (bank options are templates, not linked to attempts)
  await supabase.from("bank_options").delete().eq("bank_question_id", id);

  let options: unknown[] = [];
  if (type === "mcq") {
    const { data: insertedOpts, error: optErr } = await supabase
      .from("bank_options")
      .insert(
        validatedOptions.map((o) => ({
          bank_question_id: id,
          text: o.text,
          is_correct: o.is_correct,
          sort_order: o.sort_order,
        }))
      )
      .select("*");
    if (optErr) {
      return NextResponse.json({ error: optErr.message }, { status: 500 });
    }
    options = insertedOpts ?? [];
  }

  return NextResponse.json({ question: { ...updated, options } });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("bank_questions").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
