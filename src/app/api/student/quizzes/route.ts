import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET() {
  const supabase = getSupabaseAdmin();

  const { data: quizzes, error } = await supabase
    .from("quizzes")
    .select("id, title, slug, instructions, duration_minutes, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const quizIds = (quizzes ?? []).map((q) => q.id);
  const counts = new Map<string, number>();

  if (quizIds.length > 0) {
    const { data: questions } = await supabase
      .from("questions")
      .select("quiz_id")
      .in("quiz_id", quizIds);

    for (const q of questions ?? []) {
      counts.set(q.quiz_id, (counts.get(q.quiz_id) ?? 0) + 1);
    }
  }

  return NextResponse.json({
    quizzes: (quizzes ?? []).map((q) => ({
      ...q,
      question_count: counts.get(q.id) ?? 0,
    })),
  });
}
