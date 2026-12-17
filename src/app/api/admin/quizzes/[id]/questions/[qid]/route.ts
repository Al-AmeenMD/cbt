import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string; qid: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id: quizId, qid } = await context.params;
  const body = await request.json();

  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const points = Number(body?.points ?? 1);
  const type = body?.type === "code" ? "code" : "mcq";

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

  let validatedOptions: {
    id?: string;
    text: string;
    is_correct: boolean;
    sort_order: number;
  }[] = [];

  if (type === "mcq") {
    const rawOptions = Array.isArray(body?.options) ? body.options : [];
    validatedOptions = rawOptions
      .map(
        (
          opt: { id?: unknown; text?: unknown; is_correct?: unknown },
          index: number
        ) => ({
          id: typeof opt?.id === "string" && opt.id ? opt.id : undefined,
          text: typeof opt?.text === "string" ? opt.text.trim() : "",
          is_correct: Boolean(opt?.is_correct),
          sort_order: index,
        })
      )
      .filter((opt: { text: string }) => opt.text.length > 0);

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
  const { data: question, error: qErr } = await supabase
    .from("questions")
    .update({ prompt, points, type })
    .eq("id", qid)
    .eq("quiz_id", quizId)
    .select("*")
    .single();

  if (qErr || !question) {
    return NextResponse.json(
      { error: qErr?.message ?? "Question not found." },
      { status: 404 }
    );
  }

  if (type === "code") {
    await supabase.from("options").delete().eq("question_id", qid);
    return NextResponse.json({ question: { ...question, options: [] } });
  }

  // Update existing options in place, insert new ones, delete removed ones
  const { data: existingOpts } = await supabase
    .from("options")
    .select("id")
    .eq("question_id", qid);

  const existingIds = new Set((existingOpts ?? []).map((o) => o.id));
  const keptIds = new Set<string>();

  for (const opt of validatedOptions) {
    if (opt.id && existingIds.has(opt.id)) {
      keptIds.add(opt.id);
      await supabase
        .from("options")
        .update({
          text: opt.text,
          is_correct: opt.is_correct,
          sort_order: opt.sort_order,
        })
        .eq("id", opt.id)
        .eq("question_id", qid);
    } else {
      await supabase.from("options").insert({
        question_id: qid,
        text: opt.text,
        is_correct: opt.is_correct,
        sort_order: opt.sort_order,
      });
    }
  }

  const toDelete = [...existingIds].filter((id) => !keptIds.has(id));
  if (toDelete.length > 0) {
    await supabase.from("options").delete().in("id", toDelete);
  }

  const { data: updatedOptions } = await supabase
    .from("options")
    .select("*")
    .eq("question_id", qid)
    .order("sort_order", { ascending: true });

  return NextResponse.json({
    question: { ...question, options: updatedOptions ?? [] },
  });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id: quizId, qid } = await context.params;
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("questions")
    .delete()
    .eq("id", qid)
    .eq("quiz_id", quizId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
