import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeStudentId, shuffleArray } from "@/lib/shuffle";
import type { PublicQuestion, ShuffledQuestionEntry } from "@/lib/types";

type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const body = await request.json();

  const rawStudentName =
    typeof body?.studentName === "string" ? body.studentName.trim() : "";
  const rawStudentId =
    typeof body?.studentId === "string" ? body.studentId : "";
  const studentId = normalizeStudentId(rawStudentId);
  const testPassword =
    typeof body?.testPassword === "string" ? body.testPassword.trim() : "";

  if (!studentId) {
    return NextResponse.json(
      { error: "Please enter your student ID." },
      { status: 400 }
    );
  }
  if (!testPassword) {
    return NextResponse.json(
      { error: "Please enter the test password." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  // Resolve official student name from directory if present
  const { data: directoryStudent } = await supabase
    .from("students")
    .select("full_name")
    .eq("student_id", studentId)
    .maybeSingle();

  const studentName = directoryStudent?.full_name?.trim() || rawStudentName;

  if (!studentName) {
    return NextResponse.json(
      { error: "Please enter your full name." },
      { status: 400 }
    );
  }

  const { data: quiz, error: quizErr } = await supabase
    .from("quizzes")
    .select(
      "id, title, slug, instructions, duration_minutes, status, show_results, access_password"
    )
    .eq("slug", slug)
    .single();

  if (quizErr || !quiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  // Verify test password on the server (never leaked to client)
  if ((quiz.access_password ?? "").trim() !== testPassword) {
    return NextResponse.json(
      { error: "Incorrect test password." },
      { status: 401 }
    );
  }

  // Fetch questions and options WITHOUT is_correct — never send correct answers to browser
  const { data: rawQuestions, error: qErr } = await supabase
    .from("questions")
    .select("id, type, prompt, points, options(id, text)")
    .eq("quiz_id", quiz.id);

  if (qErr) {
    return NextResponse.json({ error: qErr.message }, { status: 500 });
  }

  const questionList = rawQuestions ?? [];
  const hasCodeQuestions = questionList.some((q) => q.type === "code");

  // Check for existing attempt for (quiz_id, student_id)
  let { data: attempt } = await supabase
    .from("attempts")
    .select("*")
    .eq("quiz_id", quiz.id)
    .eq("student_id", studentId)
    .maybeSingle();

  if (!attempt) {
    // Verify student ID is assigned to this test
    const { data: assignment } = await supabase
      .from("quiz_students")
      .select("id")
      .eq("quiz_id", quiz.id)
      .eq("student_id", studentId)
      .maybeSingle();

    if (!assignment) {
      return NextResponse.json(
        { error: "Your Student ID is not assigned to this test." },
        { status: 403 }
      );
    }

    if (quiz.status !== "open") {
      return NextResponse.json(
        { error: "This test is currently closed and cannot be started." },
        { status: 403 }
      );
    }

    if (questionList.length === 0) {
      return NextResponse.json(
        { error: "This test has no questions yet." },
        { status: 400 }
      );
    }

    const shuffledQuestions = shuffleArray(questionList);
    const shuffledOrder: ShuffledQuestionEntry[] = shuffledQuestions.map(
      (q) => ({
        questionId: q.id,
        optionIds:
          q.type === "mcq"
            ? shuffleArray(
                (Array.isArray(q.options) ? q.options : []).map(
                  (o: { id: string }) => o.id
                )
              )
            : [],
      })
    );

    const maxScore = questionList.reduce(
      (sum, q) => sum + (Number(q.points) || 1),
      0
    );

    const { data: created, error: createErr } = await supabase
      .from("attempts")
      .insert({
        quiz_id: quiz.id,
        student_name: studentName,
        student_id: studentId,
        status: "in_progress",
        shuffled_order: shuffledOrder,
        max_score: maxScore,
      })
      .select("*")
      .single();

    if (createErr) {
      // Handle race condition where duplicate insert happened concurrently
      if (createErr.code === "23505") {
        const { data: existing } = await supabase
          .from("attempts")
          .select("*")
          .eq("quiz_id", quiz.id)
          .eq("student_id", studentId)
          .single();
        attempt = existing;
      } else {
        return NextResponse.json({ error: createErr.message }, { status: 500 });
      }
    } else {
      attempt = created;
    }
  }

  if (!attempt) {
    return NextResponse.json(
      { error: "Could not start or resume attempt." },
      { status: 500 }
    );
  }

  // If already submitted, return submitted summary immediately
  if (attempt.status === "submitted") {
    return NextResponse.json({
      status: "submitted",
      attemptId: attempt.id,
      studentName: attempt.student_name,
      studentId: attempt.student_id,
      submittedAt: attempt.submitted_at,
      showResults: quiz.show_results,
      score: quiz.show_results
        ? {
            mcqScore: Number(attempt.mcq_score ?? 0),
            manualScore: Number(attempt.manual_score ?? 0),
            totalScore: Number(attempt.total_score ?? 0),
            maxScore: Number(attempt.max_score ?? 0),
            hasCodeQuestions,
          }
        : null,
    });
  }

  // Build ordered questions + options matching attempt.shuffled_order
  const questionById = new Map(questionList.map((q) => [q.id, q]));
  const storedOrder: ShuffledQuestionEntry[] = Array.isArray(
    attempt.shuffled_order
  )
    ? attempt.shuffled_order
    : [];

  const orderedQuestions: PublicQuestion[] = [];
  for (const entry of storedOrder) {
    const q = questionById.get(entry.questionId);
    if (!q) continue;

    const rawOpts: { id: string; text: string }[] = Array.isArray(q.options)
      ? q.options
      : [];
    const optById = new Map(rawOpts.map((o) => [o.id, o]));
    const orderedOpts =
      q.type === "mcq"
        ? entry.optionIds
            .map((oid) => optById.get(oid))
            .filter((o): o is { id: string; text: string } => Boolean(o))
        : [];

    orderedQuestions.push({
      id: q.id,
      type: q.type as "mcq" | "code",
      prompt: q.prompt,
      points: Number(q.points) || 1,
      options: orderedOpts,
    });
  }

  // Load any previously autosaved answers
  const { data: savedAnswers } = await supabase
    .from("answers")
    .select("question_id, selected_option_id, code_answer")
    .eq("attempt_id", attempt.id);

  const answersMap: Record<
    string,
    { selectedOptionId: string | null; codeAnswer: string | null }
  > = {};
  for (const ans of savedAnswers ?? []) {
    answersMap[ans.question_id] = {
      selectedOptionId: ans.selected_option_id ?? null,
      codeAnswer: ans.code_answer ?? null,
    };
  }

  return NextResponse.json({
    status: "in_progress",
    attemptId: attempt.id,
    studentName: attempt.student_name,
    studentId: attempt.student_id,
    startedAt: attempt.started_at,
    durationMinutes: quiz.duration_minutes,
    serverNow: new Date().toISOString(),
    questions: orderedQuestions,
    answers: answersMap,
  });
}
