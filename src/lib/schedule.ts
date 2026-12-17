export interface SchedulableQuiz {
  status: "open" | "closed";
  opens_at?: string | null;
  closes_at?: string | null;
}

export type EffectiveQuizState = "open" | "closed" | "scheduled" | "expired";

/**
 * Computes whether a quiz is currently open for students, taking into account
 * both the manual Open/Close switch and any optional opens_at / closes_at window.
 */
export function getEffectiveQuizState(
  quiz: SchedulableQuiz,
  nowMs: number = Date.now()
): EffectiveQuizState {
  if (quiz.status !== "open") return "closed";

  if (quiz.opens_at) {
    const openMs = new Date(quiz.opens_at).getTime();
    if (Number.isFinite(openMs) && nowMs < openMs) {
      return "scheduled";
    }
  }

  if (quiz.closes_at) {
    const closeMs = new Date(quiz.closes_at).getTime();
    if (Number.isFinite(closeMs) && nowMs > closeMs) {
      return "expired";
    }
  }

  return "open";
}

export function isQuizCurrentlyOpen(
  quiz: SchedulableQuiz,
  nowMs: number = Date.now()
): boolean {
  return getEffectiveQuizState(quiz, nowMs) === "open";
}
