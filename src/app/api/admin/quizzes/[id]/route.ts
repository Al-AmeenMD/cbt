import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { slugify } from "@/lib/shuffle";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const supabase = getSupabaseAdmin();

  const { data: quiz, error } = await supabase
    .from("quizzes")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !quiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  const { data: questions, error: qError } = await supabase
    .from("questions")
    .select("*, options(*)")
    .eq("quiz_id", id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (qError) {
    return NextResponse.json({ error: qError.message }, { status: 500 });
  }

  const normalizedQuestions = (questions ?? []).map((q) => ({
    ...q,
    options: [...(q.options ?? [])].sort(
      (a: { sort_order: number }, b: { sort_order: number }) =>
        a.sort_order - b.sort_order
    ),
  }));

  return NextResponse.json({ quiz, questions: normalizedQuestions });
}

export async function PATCH(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const body = await request.json();
  const updates: Record<string, unknown> = {};

  if (typeof body.title === "string") {
    const trimmed = body.title.trim();
    if (!trimmed) {
      return NextResponse.json(
        { error: "Title cannot be empty." },
        { status: 400 }
      );
    }
    updates.title = trimmed;
  }

  if (typeof body.slug === "string") {
    const cleanSlug = slugify(body.slug);
    if (!cleanSlug) {
      return NextResponse.json(
        { error: "Slug must contain letters or numbers." },
        { status: 400 }
      );
    }
    updates.slug = cleanSlug;
  }

  if (typeof body.instructions === "string") {
    updates.instructions = body.instructions;
  }

  if (body.duration_minutes !== undefined) {
    const dur = Number(body.duration_minutes);
    if (!Number.isInteger(dur) || dur <= 0) {
      return NextResponse.json(
        { error: "Duration must be a positive whole number of minutes." },
        { status: 400 }
      );
    }
    updates.duration_minutes = dur;
  }

  if (body.status === "open" || body.status === "closed") {
    updates.status = body.status;
  }

  if (typeof body.show_results === "boolean") {
    updates.show_results = body.show_results;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("quizzes")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    const isDuplicate = error.code === "23505";
    return NextResponse.json(
      {
        error: isDuplicate
          ? "Another test already uses that slug."
          : error.message,
      },
      { status: isDuplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ quiz: data });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("quizzes").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
