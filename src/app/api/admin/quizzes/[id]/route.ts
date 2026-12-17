import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { parseStudentIdList, slugify } from "@/lib/shuffle";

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

  const [{ data: questions, error: qError }, { data: assignments }] =
    await Promise.all([
      supabase
        .from("questions")
        .select("*, options(*)")
        .eq("quiz_id", id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("quiz_students")
        .select("student_id")
        .eq("quiz_id", id)
        .order("student_id", { ascending: true }),
    ]);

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

  const assignedStudentIds = (assignments ?? []).map((a) => a.student_id);

  return NextResponse.json({
    quiz,
    questions: normalizedQuestions,
    assignedStudentIds,
  });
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

  if (typeof body.access_password === "string") {
    const cleanPass = body.access_password.trim();
    if (!cleanPass) {
      return NextResponse.json(
        { error: "Test password cannot be empty." },
        { status: 400 }
      );
    }
    updates.access_password = cleanPass;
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

  if (typeof body.show_review === "boolean") {
    updates.show_review = body.show_review;
  }

  if (body.opens_at !== undefined) {
    updates.opens_at =
      typeof body.opens_at === "string" && body.opens_at.trim()
        ? new Date(body.opens_at).toISOString()
        : null;
  }

  if (body.closes_at !== undefined) {
    updates.closes_at =
      typeof body.closes_at === "string" && body.closes_at.trim()
        ? new Date(body.closes_at).toISOString()
        : null;
  }

  if (body.question_limit !== undefined) {
    if (body.question_limit === null || body.question_limit === "") {
      updates.question_limit = null;
    } else {
      const ql = Number(body.question_limit);
      if (!Number.isInteger(ql) || ql <= 0) {
        return NextResponse.json(
          { error: "Question limit must be a positive whole number or blank." },
          { status: 400 }
        );
      }
      updates.question_limit = ql;
    }
  }

  if (body.pass_percentage !== undefined) {
    if (body.pass_percentage === null || body.pass_percentage === "") {
      updates.pass_percentage = null;
    } else {
      const pp = Number(body.pass_percentage);
      if (!Number.isInteger(pp) || pp < 0 || pp > 100) {
        return NextResponse.json(
          { error: "Pass mark must be a whole number between 0 and 100." },
          { status: 400 }
        );
      }
      updates.pass_percentage = pp;
    }
  }

  if (typeof body.notice === "string") {
    updates.notice = body.notice.trim();
  }

  if (
    updates.opens_at &&
    updates.closes_at &&
    new Date(updates.closes_at as string) <= new Date(updates.opens_at as string)
  ) {
    return NextResponse.json(
      { error: "Close time must be after open time." },
      { status: 400 }
    );
  }

  const hasStudentUpdate = body.assigned_student_ids !== undefined;

  if (Object.keys(updates).length === 0 && !hasStudentUpdate) {
    return NextResponse.json(
      { error: "No valid fields to update." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  let updatedQuiz = null;

  if (Object.keys(updates).length > 0) {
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
    updatedQuiz = data;
  } else {
    const { data } = await supabase
      .from("quizzes")
      .select("*")
      .eq("id", id)
      .single();
    updatedQuiz = data;
  }

  let assignedStudentIds: string[] | undefined;
  if (hasStudentUpdate) {
    assignedStudentIds = parseStudentIdList(body.assigned_student_ids);
    await supabase.from("quiz_students").delete().eq("quiz_id", id);
    if (assignedStudentIds.length > 0) {
      const { error: assignErr } = await supabase.from("quiz_students").insert(
        assignedStudentIds.map((student_id) => ({
          quiz_id: id,
          student_id,
        }))
      );
      if (assignErr) {
        return NextResponse.json({ error: assignErr.message }, { status: 500 });
      }
    }
  }

  return NextResponse.json({
    quiz: updatedQuiz,
    ...(assignedStudentIds !== undefined ? { assignedStudentIds } : {}),
  });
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
