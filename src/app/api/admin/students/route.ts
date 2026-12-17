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

  const fullName =
    typeof body?.full_name === "string" ? body.full_name.trim() : "";
  const studentId = normalizeStudentId(
    typeof body?.student_id === "string" ? body.student_id : ""
  );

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
