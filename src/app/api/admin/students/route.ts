import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeStudentId } from "@/lib/shuffle";

export async function GET() {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("students")
    .select("*")
    .order("student_id", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ students: data ?? [] });
}

export async function POST(request: Request) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const body = await request.json();
  const supabase = getSupabaseAdmin();

  // Bulk insert/upsert mode: { students: [{ student_id, full_name, cohort? }] }
  if (Array.isArray(body?.students)) {
    const deduped = new Map<
      string,
      { student_id: string; full_name: string; cohort: string }
    >();
    for (const item of body.students) {
      const studentId = normalizeStudentId(
        typeof item?.student_id === "string" ? item.student_id : ""
      );
      const fullName =
        typeof item?.full_name === "string" ? item.full_name.trim() : "";
      const cohort =
        typeof item?.cohort === "string" ? item.cohort.trim() : "";
      if (studentId && fullName) {
        deduped.set(studentId, {
          student_id: studentId,
          full_name: fullName,
          cohort,
        });
      }
    }

    const rows = [...deduped.values()];
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No valid students provided (each row needs Student ID and Full Name)." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("students")
      .upsert(rows, { onConflict: "student_id" })
      .select("*");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { importedCount: (data ?? []).length, students: data ?? [] },
      { status: 201 }
    );
  }

  // Single student mode
  const fullName =
    typeof body?.full_name === "string" ? body.full_name.trim() : "";
  const studentId = normalizeStudentId(
    typeof body?.student_id === "string" ? body.student_id : ""
  );
  const cohort = typeof body?.cohort === "string" ? body.cohort.trim() : "";

  if (!fullName) {
    return NextResponse.json(
      { error: "Student full name is required." },
      { status: 400 }
    );
  }
  if (!studentId) {
    return NextResponse.json(
      { error: "Student ID is required." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("students")
    .insert({
      student_id: studentId,
      full_name: fullName,
      cohort,
    })
    .select("*")
    .single();

  if (error) {
    const isDup = error.code === "23505";
    return NextResponse.json(
      {
        error: isDup
          ? `Student ID "${studentId}" is already in the directory.`
          : error.message,
      },
      { status: isDup ? 409 : 500 }
    );
  }

  return NextResponse.json({ student: data }, { status: 201 });
}
