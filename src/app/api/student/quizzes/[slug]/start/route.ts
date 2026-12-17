import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeStudentId, shuffleArray } from "@/lib/shuffle";
import { getEffectiveQuizState } from "@/lib/schedule";
import type {
  PublicQuestion,
  ShuffledQuestionEntry,
  StudentReviewItem,
} from "@/lib/types";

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
      "id, title, slug, instructions, duration_minutes, status, opens_at, closes_at, show_results, show_review, question_limit, notice, access_password"
    )
    .eq("slug", slug)
    .single();

  if (quizErr || !quiz) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }

  if ((quiz.access_password ?? "").trim() !== testPassword) {
    return NextResponse.json(
      { error: "Incorrect test password." },
      { status: 401 }
    );
  }

  // Fetch questions and options WITHOUT is_correct for active exam flow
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

    const effectiveState = getEffectiveQuizState({
      status: quiz.status as "open" | "closed",
      opens_at: quiz.opens_at,
      closes_at: quiz.closes_at,
    });

    if (effectiveState === "scheduled") {
      return NextResponse.json(
        {
          error: `This test is scheduled to open at ${new Date(
            quiz.opens_at
          ).toLocaleString()}.`,
        },
        { status: 403 }
      );
    }
    if (effectiveState === "expired") {
      return NextResponse.json(
        { error: "This test window has closed." },
        { status: 403 }
      );
    }
    if (effectiveState !== "open") {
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

    const shuffledAll = shuffleArray(questionList);
    const limit =
      typeof quiz.question_limit === "number" &&
      quiz.question_limit > 0 &&
      quiz.question_limit < shuffledAll.length
        ? quiz.question_limit
        : shuffledAll.length;
    const servedQuestions = shuffledAll.slice(0, limit);

    const shuffledOrder: ShuffledQuestionEntry[] = servedQuestions.map(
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

    const maxScore = servedQuestions.reduce(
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

  // If already submitted, return submitted summary (+ optional review ONLY if show_review = true)
  if (attempt.status === "submitted") {
    let review: StudentReviewItem[] | null = null;
    if (quiz.show_review) {
      const [{ data: fullQuestions }, { data: ansList }] = await Promise.all([
        supabase
          .from("questions")
          .select("id, type, prompt, points, options(id, text, is_correct)")
          .eq("quiz_id", quiz.id),
        supabase
          .from("answers")
          .select("question_id, selected_option_id, code_answer, is_correct")
          .eq("attempt_id", attempt.id),
      ]);

      const ansByQ = new Map(
        (ansList ?? []).map((a) => [a.question_id, a])
      );
      const qById = new Map((fullQuestions ?? []).map((q) => [q.id, q]));
      const storedOrder: ShuffledQuestionEntry[] = Array.isArray(
        attempt.shuffled_order
      )
        ? attempt.shuffled_order
        : [];

      review = [];
      for (const entry of storedOrder) {
        const q = qById.get(entry.questionId);
        if (!q) continue;
        const ans = ansByQ.get(q.id);
        const opts: { id: string; text: string; is_correct: boolean }[] =
          Array.isArray(q.options) ? q.options : [];
        const picked = opts.find((o) => o.id === ans?.selected_option_id);
        const correct = opts.find((o) => o.is_correct);
        review.push({
          questionId: q.id,
          type: q.type as "mcq" | "code",
          prompt: q.prompt,
          points: Number(q.points) || 1,
          selectedOptionText: picked ? picked.text : null,
          correctOptionText: correct ? correct.text : null,
          isCorrect: q.type === "mcq" ? Boolean(picked?.is_correct) : null,
          codeAnswer: ans?.code_answer ?? null,
        });
      }
    }

    return NextResponse.json({
      status: "submitted",
      attemptId: attempt.id,
      studentName: attempt.student_name,
      studentId: attempt.student_id,
      submittedAt: attempt.submitted_at,
      showResults: quiz.show_results,
      showReview: Boolean(quiz.show_review),
      score: quiz.show_results
        ? {
            mcqScore: Number(attempt.mcq_score ?? 0),
            manualScore: Number(attempt.manual_score ?? 0),
            totalScore: Number(attempt.total_score ?? 0),
            maxScore: Number(attempt.max_score ?? 0),
            hasCodeQuestions,
          }
        : null,
      review,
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

  const effectiveDurationMinutes =
    Number(quiz.duration_minutes) + Number(attempt.extra_minutes ?? 0);

  return NextResponse.json({
    status: "in_progress",
    attemptId: attempt.id,
    studentName: attempt.student_name,
    studentId: attempt.student_id,
    startedAt: attempt.started_at,
    durationMinutes: effectiveDurationMinutes,
    extraMinutes: Number(attempt.extra_minutes ?? 0),
    notice: quiz.notice ?? "",
    serverNow: new Date().toISOString(),
    questions: orderedQuestions,
    answers: answersMap,
  });
}
