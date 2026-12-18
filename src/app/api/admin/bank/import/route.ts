import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

interface BankImportRow {
  course?: string;
  topic?: string;
  difficulty?: string;
  type?: string;
  points?: number;
  question: string;
  option_a?: string;
  option_b?: string;
  option_c?: string;
  option_d?: string;
  correct?: string;
}

export async function POST(request: Request) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const body = await request.json();
  const rows: BankImportRow[] = Array.isArray(body?.rows) ? body.rows : [];
  const defaultCourse =
    typeof body?.defaultCourse === "string" && body.defaultCourse.trim()
      ? body.defaultCourse.trim()
      : "General";
  if (rows.length === 0) {
    return NextResponse.json(
      { error: "No questions provided for import." },
      { status: 400 }
    );
  }

  const validated: {
    course: string;
    topic: string;
    difficulty: "easy" | "medium" | "hard";
    type: "mcq" | "code";
    points: number;
    question: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct: string;
  }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const type =
      String(r?.type ?? "mcq").trim().toLowerCase() === "code" ? "code" : "mcq";
    const course = String(r?.course ?? "").trim() || defaultCourse;
    const topic = String(r?.topic ?? "").trim() || "General";
    const rawDiff = String(r?.difficulty ?? "medium").trim().toLowerCase();
    const difficulty =
      rawDiff === "easy" || rawDiff === "hard" ? rawDiff : "medium";
    const points = Number(r?.points ?? 1);
    const question = String(r?.question ?? "").trim();
    const option_a = String(r?.option_a ?? "").trim();
    const option_b = String(r?.option_b ?? "").trim();
    const option_c = String(r?.option_c ?? "").trim();
    const option_d = String(r?.option_d ?? "").trim();
    const correct = String(r?.correct ?? "").trim().toUpperCase();

    if (!question || !Number.isInteger(points) || points <= 0) {
      return NextResponse.json(
        { error: `Invalid question or points at row ${i + 1}.` },
        { status: 400 }
      );
    }

    if (
      type === "mcq" &&
      (!option_a ||
        !option_b ||
        !option_c ||
        !option_d ||
        !["A", "B", "C", "D"].includes(correct))
    ) {
      return NextResponse.json(
        { error: `Invalid MCQ row at row ${i + 1}.` },
        { status: 400 }
      );
    }

    validated.push({
      course,
      topic,
      difficulty,
      type,
      points,
      question,
      option_a,
      option_b,
      option_c,
      option_d,
      correct,
    });
  }

  const supabase = getSupabaseAdmin();
  let importedCount = 0;

  for (const row of validated) {
    const { data: q, error: qErr } = await supabase
      .from("bank_questions")
      .insert({
        course: row.course,
        topic: row.topic,
        difficulty: row.difficulty,
        type: row.type,
        prompt: row.question,
        points: row.points,
      })
      .select("id")
      .single();

    if (qErr || !q) continue;
    importedCount++;

    if (row.type === "mcq") {
      const letters = [
        { key: "A", text: row.option_a },
        { key: "B", text: row.option_b },
        { key: "C", text: row.option_c },
        { key: "D", text: row.option_d },
      ];
      await supabase.from("bank_options").insert(
        letters.map((opt, idx) => ({
          bank_question_id: q.id,
          text: opt.text,
          is_correct: row.correct === opt.key,
          sort_order: idx,
        }))
      );
    }
  }

  return NextResponse.json({ importedCount }, { status: 201 });
}
