import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET() {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("bank_questions")
    .select("*, bank_options(*)")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const questions = (data ?? []).map((q) => ({
    id: q.id,
    type: q.type,
    course: q.course || "General",
    topic: q.topic,
    difficulty: q.difficulty,
    prompt: q.prompt,
    points: Number(q.points) || 1,
    created_at: q.created_at,
    options: [...(Array.isArray(q.bank_options) ? q.bank_options : [])].sort(
      (a: { sort_order: number }, b: { sort_order: number }) =>
        a.sort_order - b.sort_order
    ),
  }));

  const courses = Array.from(
    new Set(questions.map((q) => q.course).filter(Boolean))
  ).sort();
  const topics = Array.from(
    new Set(questions.map((q) => q.topic).filter(Boolean))
  ).sort();

  return NextResponse.json({ questions, courses, topics });
}

export async function POST(request: Request) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const body = await request.json();
  const type = body?.type === "code" ? "code" : "mcq";
  const course =
    typeof body?.course === "string" && body.course.trim()
      ? body.course.trim()
      : "General";
  const topic =
    typeof body?.topic === "string" && body.topic.trim()
      ? body.topic.trim()
      : "General";
  const difficulty =
    body?.difficulty === "easy" || body?.difficulty === "hard"
      ? body.difficulty
      : "medium";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const points = Number(body?.points ?? 1);

  if (!prompt) {
    return NextResponse.json(
      { error: "Question prompt is required." },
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
    text: string;
    is_correct: boolean;
    sort_order: number;
  }[] = [];

  if (type === "mcq") {
    const rawOptions = Array.isArray(body?.options) ? body.options : [];
    validatedOptions = rawOptions
      .map((opt: { text?: unknown; is_correct?: unknown }, idx: number) => ({
        text: typeof opt?.text === "string" ? opt.text.trim() : "",
        is_correct: Boolean(opt?.is_correct),
        sort_order: idx,
      }))
      .filter((o: { text: string }) => o.text.length > 0);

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
  const { data: created, error: qErr } = await supabase
    .from("bank_questions")
    .insert({ type, course, topic, difficulty, prompt, points })
    .select("*")
    .single();

  if (qErr || !created) {
    return NextResponse.json(
      { error: qErr?.message ?? "Failed to create bank question." },
      { status: 500 }
    );
  }

  let options: unknown[] = [];
  if (type === "mcq") {
    const { data: insertedOpts, error: optErr } = await supabase
      .from("bank_options")
      .insert(
        validatedOptions.map((o) => ({
          bank_question_id: created.id,
          text: o.text,
          is_correct: o.is_correct,
          sort_order: o.sort_order,
        }))
      )
      .select("*");
    if (optErr) {
      return NextResponse.json({ error: optErr.message }, { status: 500 });
    }
    options = insertedOpts ?? [];
  }

  return NextResponse.json(
    { question: { ...created, options } },
    { status: 201 }
  );
}
