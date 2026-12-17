export const DEADLINE_GRACE_MS = 10_000; // 10 seconds grace period

export function getDeadlineMs(
  startedAt: string,
  durationMinutes: number,
  extraMinutes: number = 0
): number {
  return (
    new Date(startedAt).getTime() +
    (durationMinutes + (Number(extraMinutes) || 0)) * 60_000
  );
}

export function isPastDeadlineWithGrace(
  startedAt: string,
  durationMinutes: number,
  nowMs: number = Date.now(),
  extraMinutes: number = 0
): boolean {
  const deadlineMs = getDeadlineMs(startedAt, durationMinutes, extraMinutes);
  return nowMs > deadlineMs + DEADLINE_GRACE_MS;
}

export interface GradeableQuestion {
  id: string;
  type: "mcq" | "code";
  points: number;
  correctOptionId: string | null;
}

export interface GradeableAnswer {
  question_id: string;
  selected_option_id: string | null;
  manual_score: number | null;
}

export interface ComputedScores {
  mcqScore: number;
  manualScore: number;
  totalScore: number;
  maxScore: number;
  perQuestionCorrect: Record<string, boolean | null>;
}

/**
 * Pure server-side grading logic.
 * MCQ marking is strictly by option ID (never by letter position).
 */
export function computeAttemptScores(
  questions: GradeableQuestion[],
  answers: GradeableAnswer[]
): ComputedScores {
  const answerByQ = new Map<string, GradeableAnswer>();
  for (const ans of answers) {
    answerByQ.set(ans.question_id, ans);
  }

  let mcqScore = 0;
  let manualScore = 0;
  let maxScore = 0;
  const perQuestionCorrect: Record<string, boolean | null> = {};

  for (const q of questions) {
    maxScore += Number(q.points) || 1;
    const ans = answerByQ.get(q.id);

    if (q.type === "mcq") {
      const isCorrect =
        Boolean(q.correctOptionId) &&
        Boolean(ans?.selected_option_id) &&
        ans?.selected_option_id === q.correctOptionId;
      perQuestionCorrect[q.id] = isCorrect;
      if (isCorrect) {
        mcqScore += Number(q.points) || 1;
      }
    } else {
      perQuestionCorrect[q.id] = null;
      if (ans?.manual_score !== null && ans?.manual_score !== undefined) {
        manualScore += Number(ans.manual_score) || 0;
      }
    }
  }

  const totalScore = Number((mcqScore + manualScore).toFixed(2));
  return {
    mcqScore: Number(mcqScore.toFixed(2)),
    manualScore: Number(manualScore.toFixed(2)),
    totalScore,
    maxScore: Number(maxScore.toFixed(2)),
    perQuestionCorrect,
  };
}
