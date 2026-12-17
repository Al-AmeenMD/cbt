import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

type RouteContext = { params: Promise<{ attemptId: string }> };

/**
 * Reset (delete) a student's attempt so they can retake the test.
 * Cascades to all saved answers for that attempt.
 */
export async function DELETE(_request: Request, context: RouteContext) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { attemptId } = await context.params;
  const supabase = getSupabaseAdmin();

  const { error } = await supabase
    .from("attempts")
    .delete()
    .eq("id", attemptId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
