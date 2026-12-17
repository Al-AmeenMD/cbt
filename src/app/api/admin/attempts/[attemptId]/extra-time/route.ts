import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ attemptId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { attemptId } = await context.params;
  const body = await request.json();
  const addMinutes = Number(body?.addMinutes ?? 5);

  if (!Number.isInteger(addMinutes) || addMinutes < 1 || addMinutes > 180) {
    return NextResponse.json(
      { error: "addMinutes must be a whole number between 1 and 180." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: attempt, error } = await supabase
    .from("attempts")
    .select("id, status, extra_minutes")
    .eq("id", attemptId)
    .single();

  if (error || !attempt) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  if (attempt.status !== "in_progress") {
    return NextResponse.json(
      { error: "Extra time can only be granted to an in-progress attempt." },
      { status: 409 }
    );
  }

  const nextExtra = Number(attempt.extra_minutes ?? 0) + addMinutes;
  const { data: updated, error: updErr } = await supabase
    .from("attempts")
    .update({ extra_minutes: nextExtra })
    .eq("id", attemptId)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  return NextResponse.json({ attempt: updated });
}
