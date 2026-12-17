"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Send,
  CloudCheck,
  Loader2,
  ArrowLeft,
  Code2,
  Flag,
} from "lucide-react";
import type { PublicQuestion } from "@/lib/types";

interface QuizMeta {
  id: string;
  title: string;
  slug: string;
  instructions: string;
  duration_minutes: number;
  status: "open" | "closed";
  question_count: number;
}

interface ScoreSummary {
  mcqScore: number;
  manualScore: number;
  totalScore: number;
  maxScore: number;
  hasCodeQuestions: boolean;
}

interface SavedAnswerState {
  selectedOptionId: string | null;
  codeAnswer: string | null;
}

function formatCountdown(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function StudentTestClient({ quiz }: { quiz: QuizMeta }) {
  const storageKey = `cbt_student_${quiz.slug}`;

  // Phase: "entry" | "active" | "submitted"
  const [phase, setPhase] = useState<"entry" | "active" | "submitted">("entry");

  // Entry form
  const [studentName, setStudentName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [testPassword, setTestPassword] = useState("");
  const [fromPortalLogin, setFromPortalLogin] = useState(false);
  const [starting, setStarting] = useState(false);
  const [entryError, setEntryError] = useState("");

  // Active exam state
  const [attemptId, setAttemptId] = useState("");
  const [activeStudentName, setActiveStudentName] = useState("");
  const [activeStudentId, setActiveStudentId] = useState("");
  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, SavedAnswerState>>({});
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [examError, setExamError] = useState("");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Submitted state
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [score, setScore] = useState<ScoreSummary | null>(null);

  // Refs for timer & autosave
  const deadlineMsRef = useRef<number>(0);
  const clockOffsetRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);
  const codeDebounceRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const startOrResume = useCallback(
    async (name: string, id: string, password: string, isAutoResume = false) => {
      if (!isAutoResume) {
        setStarting(true);
        setEntryError("");
      }
      try {
        const res = await fetch(`/api/student/quizzes/${quiz.slug}/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentName: name,
            studentId: id,
            testPassword: password,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (!isAutoResume) {
            setEntryError(data.error || "Could not start test.");
          }
          setStarting(false);
          return;
        }

        try {
          sessionStorage.setItem(
            storageKey,
            JSON.stringify({
              studentName: data.studentName || name,
              studentId: data.studentId || id,
              testPassword: password.trim(),
            })
          );
        } catch {
          // ignore storage errors
        }

        setStudentName(data.studentName || name);
        setStudentId(data.studentId || id);
        setTestPassword(password.trim());
        setAttemptId(data.attemptId);
        setActiveStudentName(data.studentName || name);
        setActiveStudentId(data.studentId || id);

        if (data.status === "submitted") {
          setSubmittedAt(data.submittedAt);
          setShowResults(Boolean(data.showResults));
          setScore(data.score ?? null);
          setPhase("submitted");
          setStarting(false);
          return;
        }

        const serverNowMs = new Date(data.serverNow).getTime();
        const startedAtMs = new Date(data.startedAt).getTime();
        clockOffsetRef.current = serverNowMs - Date.now();
        deadlineMsRef.current =
          startedAtMs + Number(data.durationMinutes) * 60_000;

        setQuestions(data.questions ?? []);
        setAnswers(data.answers ?? {});
        setCurrentIdx(0);
        autoSubmittedRef.current = false;
        setRemainingMs(
          Math.max(0, deadlineMsRef.current - (Date.now() + clockOffsetRef.current))
        );
        setPhase("active");
        setStarting(false);
      } catch {
        if (!isAutoResume) {
          setEntryError("Network error. Please check your connection.");
        }
        setStarting(false);
      }
    },
    [quiz.slug, storageKey]
  );

  // Auto-resume on refresh if student already started in this browser session,
  // or pre-fill Student ID & Test Password if coming from the portal login
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.studentName && parsed?.studentId && parsed?.testPassword) {
            void startOrResume(
              parsed.studentName,
              parsed.studentId,
              parsed.testPassword,
              true
            );
            return;
          }
        }
        const portalRaw = sessionStorage.getItem("cbt_portal_auth");
        if (portalRaw) {
          const portal = JSON.parse(portalRaw);
          if (portal?.studentName) setStudentName(portal.studentName);
          if (portal?.studentId) setStudentId(portal.studentId);
          if (portal?.testPassword) setTestPassword(portal.testPassword);
          if (portal?.studentId && portal?.testPassword) {
            setFromPortalLogin(true);
          }
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => clearTimeout(id);
  }, [storageKey, startOrResume]);

  const submitAttempt = useCallback(
    async (isAuto = false) => {
      if (!attemptId || !activeStudentId || submitting) return;
      setSubmitting(true);
      setExamError("");
      setShowConfirmModal(false);

      // Flush any pending debounced code saves first
      for (const timer of Object.values(codeDebounceRef.current)) {
        clearTimeout(timer);
      }
      codeDebounceRef.current = {};

      try {
        const res = await fetch(`/api/student/attempts/${attemptId}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studentId: activeStudentId }),
        });
        const data = await res.json();
        if (!res.ok) {
          setExamError(
            data.error ||
              (isAuto
                ? "Auto-submit failed. Please alert your instructor."
                : "Submission failed.")
          );
          setSubmitting(false);
          return;
        }

        setSubmittedAt(data.submittedAt);
        setShowResults(Boolean(data.showResults));
        setScore(data.score ?? null);
        setPhase("submitted");
        setSubmitting(false);
      } catch {
        setExamError("Network error while submitting. Please try again.");
        setSubmitting(false);
      }
    },
    [attemptId, activeStudentId, submitting]
  );

  // Server-synced countdown timer
  useEffect(() => {
    if (phase !== "active") return;

    const tick = () => {
      const serverEstimatedNow = Date.now() + clockOffsetRef.current;
      const left = deadlineMsRef.current - serverEstimatedNow;
      setRemainingMs(Math.max(0, left));

      if (left <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        submitAttempt(true);
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [phase, submitAttempt]);

  async function saveAnswerToServer(
    questionId: string,
    payload: { selectedOptionId?: string | null; codeAnswer?: string | null }
  ) {
    if (!attemptId || !activeStudentId) return;
    setSaveState("saving");
    try {
      const res = await fetch(`/api/student/attempts/${attemptId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: activeStudentId,
          questionId,
          ...payload,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        setSaveState("error");
        if (data?.expired) {
          setExamError(data.error);
        }
        return;
      }
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  function handleSelectOption(questionId: string, optionId: string) {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: { selectedOptionId: optionId, codeAnswer: null },
    }));
    saveAnswerToServer(questionId, { selectedOptionId: optionId });
  }

  function handleCodeChange(questionId: string, code: string) {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: { selectedOptionId: null, codeAnswer: code },
    }));
    setSaveState("saving");

    if (codeDebounceRef.current[questionId]) {
      clearTimeout(codeDebounceRef.current[questionId]);
    }
    codeDebounceRef.current[questionId] = setTimeout(() => {
      saveAnswerToServer(questionId, { codeAnswer: code });
      delete codeDebounceRef.current[questionId];
    }, 500);
  }

  function handleCodeBlur(questionId: string) {
    if (codeDebounceRef.current[questionId]) {
      clearTimeout(codeDebounceRef.current[questionId]);
      delete codeDebounceRef.current[questionId];
      const code = answers[questionId]?.codeAnswer ?? "";
      saveAnswerToServer(questionId, { codeAnswer: code });
    }
  }

  function toggleFlag(questionId: string) {
    setFlaggedIds((prev) => {
      const next = prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId];
      try {
        sessionStorage.setItem(`${storageKey}_flags`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  // Restore flagged questions on mount
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(`${storageKey}_flags`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setFlaggedIds(parsed);
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => clearTimeout(id);
  }, [storageKey]);

  const answeredCount = questions.filter((q) => {
    const a = answers[q.id];
    if (!a) return false;
    return q.type === "mcq"
      ? Boolean(a.selectedOptionId)
      : Boolean(a.codeAnswer && a.codeAnswer.trim().length > 0);
  }).length;

  // 1. ENTRY & INSTRUCTIONS SCREEN
  if (phase === "entry") {
    return (
      <div className="min-h-screen bg-slate-50 py-8 px-4">
        <div className="max-w-lg mx-auto">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 mb-5"
          >
            <ArrowLeft className="h-4 w-4" />
            All Tests
          </Link>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                  quiz.status === "open"
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                    : "bg-slate-100 text-slate-600 ring-slate-500/20"
                }`}
              >
                {quiz.status === "open" ? "Open" : "Closed"}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {quiz.duration_minutes} minutes &middot; {quiz.question_count}{" "}
                questions
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-bold text-slate-900">
              {quiz.title}
            </h1>

            {quiz.instructions && (
              <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 p-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Instructions
                </h2>
                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {quiz.instructions}
                </p>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                startOrResume(studentName, studentId, testPassword, false);
              }}
              className="mt-6 space-y-4"
            >
              {fromPortalLogin ? (
                <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Student Details
                  </div>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-600">Full Name</span>
                    <span className="font-semibold text-slate-900">
                      {studentName || "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-600">Student ID</span>
                    <span className="font-mono font-semibold text-indigo-800 bg-white px-2.5 py-0.5 rounded border border-indigo-200">
                      {studentId}
                    </span>
                  </div>
                  <p className="pt-1 text-xs text-slate-500">
                    One attempt per Student ID. If you refresh or disconnect,
                    you will resume right where you left off.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="student-id"
                      className="block text-sm font-medium text-slate-700 mb-1"
                    >
                      Student ID
                    </label>
                    <input
                      id="student-id"
                      type="text"
                      required
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="e.g. PY2026-01"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      One attempt per Student ID. If you refresh or disconnect,
                      enter the same ID to resume where you left off.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="test-password"
                      className="block text-sm font-medium text-slate-700 mb-1"
                    >
                      Test Password
                    </label>
                    <input
                      id="test-password"
                      type="password"
                      required
                      value={testPassword}
                      onChange={(e) => setTestPassword(e.target.value)}
                      placeholder="Enter test password"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </>
              )}

              {entryError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {entryError}
                </div>
              )}

              <button
                type="submit"
                disabled={starting}
                className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {starting ? "Starting..." : "Start Test"}
              </button>

              {fromPortalLogin && (
                <div className="text-center">
                  <Link
                    href="/"
                    onClick={() => {
                      try {
                        sessionStorage.removeItem("cbt_portal_auth");
                      } catch {
                        // ignore
                      }
                    }}
                    className="text-xs text-slate-500 hover:text-indigo-600 underline underline-offset-4"
                  >
                    Not {studentName || studentId}? Sign in with a different ID
                  </Link>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    );
  }

  // 3. SUBMITTED SCREEN
  if (phase === "submitted") {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto h-14 w-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Test Submitted
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Thank you, <span className="font-semibold">{activeStudentName}</span>{" "}
            (<span className="font-mono">{activeStudentId}</span>). Your answers
            for <span className="font-medium">{quiz.title}</span> have been
            recorded.
          </p>

          {submittedAt && (
            <p className="mt-2 text-xs text-slate-400">
              Submitted at {new Date(submittedAt).toLocaleString()}
            </p>
          )}

          {showResults && score && (
            <div className="mt-6 rounded-xl bg-indigo-50 border border-indigo-200 p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Your Score
              </div>
              <div className="mt-1 text-3xl font-bold text-indigo-900">
                {score.totalScore} / {score.maxScore}
              </div>
              {score.hasCodeQuestions && (
                <p className="mt-2 text-xs text-indigo-700">
                  Includes {score.mcqScore} auto-marked MCQ points. Code
                  questions are marked manually by your instructor.
                </p>
              )}
            </div>
          )}

          <div className="mt-6">
            <Link
              href="/"
              onClick={() => {
                try {
                  sessionStorage.removeItem(storageKey);
                } catch {
                  // ignore
                }
              }}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Return to Test Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 2. ACTIVE EXAM SCREEN
  const currentQ = questions[currentIdx];
  const currentAns = currentQ ? answers[currentQ.id] : undefined;
  const isLowTime = remainingMs !== null && remainingMs <= 120_000;
  const isWarnTime =
    remainingMs !== null && remainingMs > 120_000 && remainingMs <= 300_000;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Sticky Exam Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3">
          <div className="min-w-0">
            <h1 className="font-bold text-slate-900 text-sm sm:text-base truncate">
              {quiz.title}
            </h1>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="truncate">{activeStudentName}</span>
              <span>&middot;</span>
              <span className="font-mono shrink-0">{activeStudentId}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 text-xs text-slate-500">
              {saveState === "saving" && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                  <span className="hidden sm:inline">Saving...</span>
                </>
              )}
              {saveState === "saved" && (
                <>
                  <CloudCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Saved</span>
                </>
              )}
              {saveState === "error" && (
                <span className="text-red-600">Error</span>
              )}
            </div>

            <div
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 font-mono text-sm sm:text-base font-bold border ${
                isLowTime
                  ? "bg-red-50 text-red-700 border-red-300 animate-pulse"
                  : isWarnTime
                    ? "bg-amber-50 text-amber-800 border-amber-300"
                    : "bg-slate-100 text-slate-900 border-slate-200"
              }`}
              aria-label="Time remaining"
            >
              <Clock className="h-4 w-4" />
              {remainingMs !== null ? formatCountdown(remainingMs) : "--:--"}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-5">
        {examError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{examError}</span>
          </div>
        )}

        {/* Active Question Card */}
        {currentQ && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-7 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleFlag(currentQ.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                    flaggedIds.includes(currentQ.id)
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {flaggedIds.includes(currentQ.id) ? "Flagged" : "Flag"}
                </button>
                <span className="text-xs text-slate-500">
                  {currentQ.points} {currentQ.points === 1 ? "mark" : "marks"}
                </span>
              </div>
            </div>

            <p className="text-base sm:text-lg font-medium text-slate-900 whitespace-pre-wrap leading-relaxed">
              {currentQ.prompt}
            </p>

            {currentQ.type === "mcq" ? (
              <div className="mt-4 sm:mt-5 space-y-2.5">
                {currentQ.options.map((opt, oi) => {
                  const selected = currentAns?.selectedOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(currentQ.id, opt.id)}
                      className={`w-full text-left rounded-xl border p-3.5 sm:p-4 min-h-[52px] transition-all flex items-start gap-3 cursor-pointer active:scale-[0.99] ${
                        selected
                          ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          selected
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {String.fromCharCode(65 + oi)}
                      </span>
                      <span className="text-sm sm:text-base text-slate-800 leading-snug">
                        {opt.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 sm:mt-5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-2">
                  <Code2 className="h-4 w-4 text-purple-600" />
                  Type your Python code below (saved automatically):
                </label>
                <textarea
                  rows={4}
                  value={currentAns?.codeAnswer ?? ""}
                  onChange={(e) =>
                    handleCodeChange(currentQ.id, e.target.value)
                  }
                  onBlur={() => handleCodeBlur(currentQ.id)}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  placeholder="# Write your Python code here..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-900 text-slate-100 p-3.5 sm:p-4 font-mono text-base sm:text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
            )}
          </div>
        )}

        {/* Navigation & Submit Controls */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-4 py-3 min-h-[44px] text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>

          <div className="flex items-center gap-2">
            {currentIdx < questions.length - 1 ? (
              <button
                type="button"
                onClick={() =>
                  setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
                }
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-5 py-3 min-h-[44px] text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowConfirmModal(true)}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-3 min-h-[44px] text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                Submit Test
              </button>
            )}
          </div>
        </div>

        {/* Question Jump Bar (below question so options stay visible on phones & laptops) */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-2.5">
            <span className="font-medium text-slate-700">
              {answeredCount} / {questions.length} answered
            </span>
            <div className="flex items-center gap-3">
              {flaggedIds.length > 0 && (
                <span className="text-amber-700 font-medium">
                  {flaggedIds.length} flagged
                </span>
              )}
              {currentIdx < questions.length - 1 && (
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  disabled={submitting}
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Submit Test
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {questions.map((q, idx) => {
              const a = answers[q.id];
              const isAnswered =
                q.type === "mcq"
                  ? Boolean(a?.selectedOptionId)
                  : Boolean(a?.codeAnswer && a.codeAnswer.trim().length > 0);
              const isCurrent = idx === currentIdx;
              const isFlagged = flaggedIds.includes(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`relative h-9 w-9 sm:h-8 sm:w-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-indigo-600 text-white ring-2 ring-indigo-600/30"
                      : isFlagged
                        ? "bg-amber-100 text-amber-900 border border-amber-400"
                        : isAnswered
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                  title={isFlagged ? "Flagged for review" : undefined}
                >
                  {idx + 1}
                  {isFlagged && (
                    <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Submit Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Submit Your Test?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              You have answered{" "}
              <span className="font-semibold text-slate-900">
                {answeredCount} of {questions.length}
              </span>{" "}
              questions. Once submitted, you cannot change your answers.
            </p>
            {answeredCount < questions.length && (
              <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                You still have {questions.length - answeredCount} unanswered{" "}
                {questions.length - answeredCount === 1
                  ? "question"
                  : "questions"}
                .
              </div>
            )}
            {flaggedIds.length > 0 && (
              <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                You have {flaggedIds.length} flagged{" "}
                {flaggedIds.length === 1 ? "question" : "questions"} marked for
                review.
              </div>
            )}
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitAttempt(false)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Submitting..." : "Yes, Submit Now"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
