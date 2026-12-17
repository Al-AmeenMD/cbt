import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeStudentId } from "@/lib/shuffle";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const body = await request.json();

  const fullName =
    typeof body?.full_name === "string" ? body.full_name.trim() : "";
  const studentId = normalizeStudentId(
    typeof body?.student_id === "string" ? body.student_id : ""
  );
  const cohort = typeof body?.cohort === "string" ? body.cohort.trim() : "";

  if (!fullName || !studentId) {
    return NextResponse.json(
      { error: "Both full name and Student ID are required." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("students")
    .select("student_id")
    .eq("id", id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("students")
    .update({ full_name: fullName, student_id: studentId, cohort })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    const isDup = error.code === "23505";
    return NextResponse.json(
      {
        error: isDup
          ? `Another student already has ID "${studentId}".`
          : error.message,
      },
      { status: isDup ? 409 : 500 }
    );
  }

  // Keep quiz_students in sync if Student ID changed
  if (existing.student_id !== studentId) {
    await supabase
      .from("quiz_students")
      .update({ student_id: studentId })
      .eq("student_id", existing.student_id);
  }

  return NextResponse.json({ student: data });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await context.params;
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("students")
    .select("student_id")
    .eq("id", id)
    .single();

  if (existing) {
    await supabase
      .from("quiz_students")
      .delete()
      .eq("student_id", existing.student_id);
  }

  const { error } = await supabase.from("students").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
