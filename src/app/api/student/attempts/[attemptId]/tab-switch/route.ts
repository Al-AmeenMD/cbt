import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeStudentId } from "@/lib/shuffle";

type RouteContext = { params: Promise<{ attemptId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { attemptId } = await context.params;
  let body: { studentId?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const studentId = normalizeStudentId(
    typeof body?.studentId === "string" ? body.studentId : ""
  );
  if (!studentId) {
    return NextResponse.json({ error: "Missing studentId." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: attempt, error } = await supabase
    .from("attempts")
    .select("id, student_id, status, tab_switches")
    .eq("id", attemptId)
    .single();

  if (error || !attempt || attempt.student_id !== studentId) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  if (attempt.status !== "in_progress") {
    return NextResponse.json({ tabSwitches: Number(attempt.tab_switches ?? 0) });
  }

  const nextCount = Number(attempt.tab_switches ?? 0) + 1;
  const { error: updErr } = await supabase
    .from("attempts")
    .update({ tab_switches: nextCount })
    .eq("id", attemptId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  return NextResponse.json({ tabSwitches: nextCount });
}
