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
  Flag,
  XCircle,
  WifiOff,
} from "lucide-react";
import type { PublicQuestion, StudentReviewItem } from "@/lib/types";
import FormattedPrompt from "@/components/FormattedPrompt";

interface QuizMeta {
  id: string;
  title: string;
  slug: string;
  instructions: string;
  duration_minutes: number;
  status: "open" | "closed" | "scheduled" | "expired";
  opens_at?: string | null;
  closes_at?: string | null;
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
  const [notice, setNotice] = useState("");
  const [answers, setAnswers] = useState<Record<string, SavedAnswerState>>({});
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "offline" | "error"
  >("idle");
  const [pendingCount, setPendingCount] = useState(0);
  const [examError, setExamError] = useState("");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Submitted state
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [score, setScore] = useState<ScoreSummary | null>(null);
  const [review, setReview] = useState<StudentReviewItem[] | null>(null);

  const startedAtMsRef = useRef<number>(0);
  const deadlineMsRef = useRef<number>(0);
  const clockOffsetRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);
  const lastTabSwitchRef = useRef<number>(0);
  const codeDebounceRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingQueueRef = useRef<
    Record<string, { selectedOptionId?: string | null; codeAnswer?: string | null }>
  >({});

  const persistPendingQueue = useCallback((attId: string) => {
    const queue = pendingQueueRef.current;
    const count = Object.keys(queue).length;
    setPendingCount(count);
    try {
      if (count > 0) {
        localStorage.setItem(`cbt_pending_${attId}`, JSON.stringify(queue));
      } else {
        localStorage.removeItem(`cbt_pending_${attId}`);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const flushPendingQueue = useCallback(async () => {
    if (!attemptId || !activeStudentId) return;
    const entries = Object.entries(pendingQueueRef.current);
    if (entries.length === 0) return;

    setSaveState("saving");
    let anyFailed = false;

    for (const [questionId, payload] of entries) {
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
        const data = await res.json();
        if (res.ok) {
          delete pendingQueueRef.current[questionId];
          if (
            typeof data?.durationMinutes === "number" &&
            startedAtMsRef.current > 0
          ) {
            deadlineMsRef.current =
              startedAtMsRef.current + data.durationMinutes * 60_000;
          }
          if (typeof data?.notice === "string") {
            setNotice(data.notice);
          }
        } else if (data?.expired) {
          delete pendingQueueRef.current[questionId];
          setExamError(data.error);
        } else {
          anyFailed = true;
        }
      } catch {
        anyFailed = true;
      }
    }

    persistPendingQueue(attemptId);
    setSaveState(anyFailed ? "offline" : "saved");
  }, [attemptId, activeStudentId, persistPendingQueue]);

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
          // ignore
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
          setReview(Array.isArray(data.review) ? data.review : null);
          setPhase("submitted");
          setStarting(false);
          return;
        }

        const serverNowMs = new Date(data.serverNow).getTime();
        const startedAtMs = new Date(data.startedAt).getTime();
        startedAtMsRef.current = startedAtMs;
        clockOffsetRef.current = serverNowMs - Date.now();
        deadlineMsRef.current =
          startedAtMs + Number(data.durationMinutes) * 60_000;

        setQuestions(data.questions ?? []);
        setNotice(typeof data.notice === "string" ? data.notice : "");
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

      for (const timer of Object.values(codeDebounceRef.current)) {
        clearTimeout(timer);
      }
      codeDebounceRef.current = {};

      // Flush any offline-queued answers before submitting
      if (Object.keys(pendingQueueRef.current).length > 0) {
        await flushPendingQueue();
      }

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
        setReview(Array.isArray(data.review) ? data.review : null);
        setPhase("submitted");
        setSubmitting(false);
      } catch {
        setExamError("Network error while submitting. Please try again.");
        setSubmitting(false);
      }
    },
    [attemptId, activeStudentId, submitting, flushPendingQueue]
  );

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

  // Quietly record tab switches / window blur during active exam
  useEffect(() => {
    if (phase !== "active" || !attemptId || !activeStudentId) return;

    const recordSwitch = () => {
      const now = Date.now();
      if (now - lastTabSwitchRef.current < 1500) return;
      lastTabSwitchRef.current = now;
      void fetch(`/api/student/attempts/${attemptId}/tab-switch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: activeStudentId }),
        keepalive: true,
      }).catch(() => {});
    };

    const handleVisibility = () => {
      if (document.hidden) recordSwitch();
    };
    const handleBlur = () => {
      recordSwitch();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
    };
  }, [phase, attemptId, activeStudentId]);

  // Restore and auto-sync offline pending answers on reconnect or every 5s
  useEffect(() => {
    if (phase !== "active" || !attemptId) return;

    try {
      const raw = localStorage.getItem(`cbt_pending_${attemptId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          pendingQueueRef.current = { ...parsed, ...pendingQueueRef.current };
          const count = Object.keys(pendingQueueRef.current).length;
          if (count > 0) {
            setTimeout(() => {
              setPendingCount(count);
              void flushPendingQueue();
            }, 0);
          }
        }
      }
    } catch {
      // ignore
    }

    const handleOnline = () => {
      void flushPendingQueue();
    };
    const handleOffline = () => {
      setSaveState("offline");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    const retryInterval = setInterval(() => {
      if (Object.keys(pendingQueueRef.current).length > 0) {
        void flushPendingQueue();
      }
    }, 5000);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      clearInterval(retryInterval);
    };
  }, [phase, attemptId, flushPendingQueue]);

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
      const data = await res.json();
      if (!res.ok) {
        if (data?.expired) {
          setSaveState("error");
          setExamError(data.error);
          return;
        }
        pendingQueueRef.current[questionId] = payload;
        persistPendingQueue(attemptId);
        setSaveState("offline");
        return;
      }
      if (pendingQueueRef.current[questionId]) {
        delete pendingQueueRef.current[questionId];
        persistPendingQueue(attemptId);
      }
      if (
        typeof data?.durationMinutes === "number" &&
        startedAtMsRef.current > 0
      ) {
        deadlineMsRef.current =
          startedAtMsRef.current + data.durationMinutes * 60_000;
      }
      if (typeof data?.notice === "string") {
        setNotice(data.notice);
      }
      setSaveState(
        Object.keys(pendingQueueRef.current).length > 0 ? "offline" : "saved"
      );
    } catch {
      pendingQueueRef.current[questionId] = payload;
      persistPendingQueue(attemptId);
      setSaveState("offline");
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

  // Keyboard shortcuts during active exam (disabled inside textarea/input & modal)
  useEffect(() => {
    if (phase !== "active" || showConfirmModal) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "textarea" || tag === "input" || target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const q = questions[currentIdx];
      if (!q) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFlag(q.id);
      } else if (q.type === "mcq") {
        const map: Record<string, number> = {
          a: 0,
          b: 1,
          c: 2,
          d: 3,
          "1": 0,
          "2": 1,
          "3": 2,
          "4": 3,
        };
        const optIndex = map[e.key.toLowerCase()];
        if (optIndex !== undefined && q.options[optIndex]) {
          e.preventDefault();
          handleSelectOption(q.id, q.options[optIndex].id);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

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
      <div className="min-h-screen bg-[#F6F4EF] py-8 px-4">
        <div className="max-w-xl mx-auto">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#5E5B55] hover:text-[#161614] mb-6"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ExamDesk
          </Link>

          <div className="bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E5B55] pb-4 border-b border-[#E4DFD6]">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  quiz.status === "open" ? "text-[#1F6E4A]" : "text-[#5E5B55]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    quiz.status === "open" ? "bg-[#1F6E4A]" : "bg-[#A39E93]"
                  }`}
                />
                {quiz.status === "open"
                  ? "Open for Entry"
                  : quiz.status === "scheduled"
                    ? "Scheduled"
                    : quiz.status === "expired"
                      ? "Window Closed"
                      : "Closed"}
              </span>
              <span className="font-mono">
                {quiz.duration_minutes} min &middot; {quiz.question_count}{" "}
                questions
              </span>
            </div>

            <h1 className="mt-5 font-serif text-3xl font-medium text-[#161614]">
              {quiz.title}
            </h1>

            {quiz.instructions && (
              <div className="mt-5 bg-[#FAF9F6] border border-[#E4DFD6] p-4">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5E5B55] mb-1.5">
                  Examination Instructions
                </h2>
                <p className="text-sm text-[#3A3834] whitespace-pre-wrap leading-relaxed">
                  {quiz.instructions}
                </p>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                startOrResume(studentName, studentId, testPassword, false);
              }}
              className="mt-6 space-y-5"
            >
              {fromPortalLogin ? (
                <div className="border border-[#E4DFD6] border-l-[3px] border-l-[#143D30] bg-[#FAF9F6] p-4 space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
                    Candidate Details
                  </div>
                  <div className="flex items-center justify-between gap-2 text-sm border-b border-[#EAE5DC] pb-2">
                    <span className="text-[#5E5B55]">Full Name</span>
                    <span className="font-semibold text-[#161614]">
                      {studentName || "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-[#5E5B55]">Student ID</span>
                    <span className="font-mono font-semibold text-[#143D30] bg-[#EBF5EF] border border-[#C6E4D2] px-2 py-0.5 text-xs">
                      {studentId}
                    </span>
                  </div>
                  <p className="pt-1 text-xs text-[#5E5B55]">
                    One attempt per Student ID. Refreshing or reconnecting
                    resumes your exact timer and saved answers.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="student-id"
                      className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1.5"
                    >
                      Student ID
                    </label>
                    <input
                      id="student-id"
                      type="text"
                      required
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="PY2026-01"
                      className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3.5 py-2.5 text-base sm:text-sm font-mono uppercase text-[#161614] focus:bg-white focus:border-[#143D30] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="test-password"
                      className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1.5"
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
                      className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3.5 py-2.5 text-base sm:text-sm text-[#161614] focus:bg-white focus:border-[#143D30] focus:outline-none"
                    />
                  </div>
                </>
              )}

              {entryError && (
                <div className="border-l-2 border-[#B42318] bg-[#FEF0EE] px-3.5 py-2.5 text-sm text-[#912018]">
                  {entryError}
                </div>
              )}

              <button
                type="submit"
                disabled={starting}
                className="w-full bg-[#143D30] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {starting ? "Starting..." : "Begin Examination"}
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
                    className="text-xs text-[#5E5B55] hover:text-[#161614] underline underline-offset-4"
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
      <div className="min-h-screen bg-[#F6F4EF] py-10 px-4">
        <div className="w-full max-w-xl mx-auto space-y-6">
          <div className="bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#1F6E4A] p-8 text-center">
            <CheckCircle2 className="h-10 w-10 text-[#1F6E4A] mx-auto" />
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1F6E4A]">
              Submission Confirmed
            </p>
            <h1 className="mt-1 font-serif text-3xl font-medium text-[#161614]">
              Test Submitted
            </h1>
            <p className="mt-2.5 text-sm text-[#5E5B55] leading-relaxed">
              <span className="font-semibold text-[#161614]">
                {activeStudentName}
              </span>{" "}
              (<span className="font-mono">{activeStudentId}</span>), your
              answers for{" "}
              <span className="font-medium text-[#161614]">{quiz.title}</span>{" "}
              have been recorded.
            </p>

            {submittedAt && (
              <p className="mt-2 font-mono text-xs text-[#8C877E]">
                {new Date(submittedAt).toLocaleString()}
              </p>
            )}

            {showResults && score && (
              <div className="mt-6 bg-[#FAF9F6] border border-[#E4DFD6] p-5">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5E5B55]">
                  Recorded Score
                </div>
                <div className="mt-1 font-serif text-4xl font-semibold text-[#143D30] tabular-nums">
                  {score.totalScore}{" "}
                  <span className="text-xl text-[#8C877E] font-normal">
                    / {score.maxScore}
                  </span>
                </div>
                {score.hasCodeQuestions && (
                  <p className="mt-2 text-xs text-[#5E5B55]">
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
                className="inline-flex items-center justify-center border border-[#D8D2C7] px-5 py-2.5 text-sm font-semibold text-[#161614] hover:border-[#161614] transition-colors"
              >
                Return to ExamDesk
              </Link>
            </div>
          </div>

          {review && review.length > 0 && (
            <div className="bg-white border border-[#E4DFD6] p-6 space-y-4">
              <div className="pb-3 border-b border-[#EFECE6]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
                  Answer Review
                </p>
              </div>
              <div className="space-y-3">
                {review.map((item, idx) => (
                  <div
                    key={item.questionId}
                    className={`border p-4 text-sm ${
                      item.type === "code"
                        ? "border-[#E4DFD6] bg-[#FAF9F6]"
                        : item.isCorrect
                          ? "border-[#C6E4D2] bg-[#EBF5EF]/50"
                          : "border-[#F4C2BA] bg-[#FEF0EE]/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-mono text-xs font-bold text-[#5E5B55]">
                        Q{idx + 1}
                      </span>
                      {item.type === "code" ? (
                        <span className="text-xs font-mono text-[#5E5B55]">
                          Manual mark ({item.points} pts)
                        </span>
                      ) : item.isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F6E4A]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Correct (+{item.points})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B42318]">
                          <XCircle className="h-3.5 w-3.5" />
                          Incorrect (0)
                        </span>
                      )}
                    </div>

                    <div className="mt-2 font-serif text-base text-[#161614]">
                      <FormattedPrompt text={item.prompt} />
                    </div>

                    {item.type === "mcq" ? (
                      <div className="mt-3 text-xs space-y-1 text-[#5E5B55]">
                        <div>
                          Your answer:{" "}
                          <span className="font-semibold text-[#161614]">
                            {item.selectedOptionText || "Unanswered"}
                          </span>
                        </div>
                        {!item.isCorrect && item.correctOptionText && (
                          <div>
                            Correct answer:{" "}
                            <span className="font-semibold text-[#1F6E4A]">
                              {item.correctOptionText}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <pre className="mt-3 bg-[#141716] text-[#F2F4F3] p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                        {item.codeAnswer?.trim()
                          ? item.codeAnswer
                          : "(No answer submitted)"}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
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
    <div className="min-h-screen flex flex-col bg-[#F6F4EF]">
      {/* Sticky Exam Bar */}
      <header className="bg-white border-b border-[#E4DFD6] sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
          <div className="min-w-0">
            <h1 className="font-serif font-semibold text-[#161614] text-base sm:text-lg truncate">
              {quiz.title}
            </h1>
            <div className="flex items-center gap-1.5 text-xs text-[#5E5B55]">
              <span className="truncate">{activeStudentName}</span>
              <span className="text-[#D8D2C7]">/</span>
              <span className="font-mono shrink-0">{activeStudentId}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1 text-xs text-[#5E5B55]">
              {saveState === "saving" && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#143D30]" />
                  <span className="hidden sm:inline">Saving</span>
                </>
              )}
              {saveState === "saved" && (
                <>
                  <CloudCheck className="h-3.5 w-3.5 text-[#1F6E4A]" />
                  <span className="hidden sm:inline">Saved</span>
                </>
              )}
              {saveState === "offline" && (
                <span className="inline-flex items-center gap-1 text-[#A15C07] font-semibold">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    Offline{pendingCount > 0 ? ` (${pendingCount} queued)` : ""}
                  </span>
                </span>
              )}
              {saveState === "error" && (
                <span className="text-[#B42318]">Error</span>
              )}
            </div>

            <div
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 font-mono text-sm sm:text-base font-bold tabular-nums border ${
                isLowTime
                  ? "bg-[#FEF0EE] text-[#B42318] border-[#F4C2BA] animate-pulse"
                  : isWarnTime
                    ? "bg-[#FEF6E6] text-[#A15C07] border-[#F0D59E]"
                    : "bg-[#FAF9F6] text-[#161614] border-[#D8D2C7]"
              }`}
              aria-label="Time remaining"
            >
              <Clock className="h-4 w-4" />
              {remainingMs !== null ? formatCountdown(remainingMs) : "--:--"}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-5">
        {notice && (
          <div className="border-l-[3px] border-[#C67A08] bg-[#FEF6E6] border border-[#F0D59E] px-4 py-3 text-sm text-[#7A4404]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] block mb-0.5 text-[#A15C07]">
              Instructor Notice
            </span>
            {notice}
          </div>
        )}

        {examError && (
          <div className="border-l-2 border-[#B42318] bg-[#FEF0EE] p-4 text-sm text-[#912018] flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{examError}</span>
          </div>
        )}

        {/* Active Question Paper Card */}
        {currentQ && (
          <div className="bg-white border border-[#E4DFD6] p-5 sm:p-8">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#EFECE6]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleFlag(currentQ.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                    flaggedIds.includes(currentQ.id)
                      ? "border-[#E3B868] bg-[#FEF6E6] text-[#A15C07]"
                      : "border-[#E4DFD6] bg-white text-[#5E5B55] hover:border-[#161614] hover:text-[#161614]"
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {flaggedIds.includes(currentQ.id) ? "Flagged" : "Flag"}
                </button>
                <span className="font-mono text-xs text-[#5E5B55]">
                  {currentQ.points} {currentQ.points === 1 ? "pt" : "pts"}
                </span>
              </div>
            </div>

            <div className="mt-5 font-serif text-lg sm:text-[22px] text-[#161614]">
              <FormattedPrompt text={currentQ.prompt} />
            </div>

            {currentQ.type === "mcq" ? (
              <div className="mt-6 space-y-2.5">
                {currentQ.options.map((opt, oi) => {
                  const selected = currentAns?.selectedOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(currentQ.id, opt.id)}
                      className={`w-full text-left border p-3.5 sm:p-4 min-h-[52px] transition-colors flex items-start gap-3.5 cursor-pointer ${
                        selected
                          ? "border-[#143D30] bg-[#EBF5EF]/70"
                          : "border-[#E4DFD6] bg-white hover:bg-[#FAF9F6] hover:border-[#BDB6A9]"
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center font-mono text-xs font-bold border ${
                          selected
                            ? "bg-[#143D30] text-white border-[#143D30]"
                            : "bg-[#FAF9F6] text-[#5E5B55] border-[#D8D2C7]"
                        }`}
                      >
                        {String.fromCharCode(65 + oi)}
                      </span>
                      <span className="text-sm sm:text-base text-[#161614] leading-snug">
                        {opt.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-6 border border-[#2A2E2C] bg-[#141716]">
                <div className="px-3.5 py-2 border-b border-[#2A2E2C] flex items-center justify-between text-[11px] font-mono text-[#9BA39E]">
                  <span>answer.py</span>
                  <span>Autosaved</span>
                </div>
                <textarea
                  rows={5}
                  value={currentAns?.codeAnswer ?? ""}
                  onChange={(e) =>
                    handleCodeChange(currentQ.id, e.target.value)
                  }
                  onBlur={() => handleCodeBlur(currentQ.id)}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  placeholder="# Write your Python code here..."
                  className="w-full bg-transparent text-[#F2F4F3] p-4 font-mono text-base sm:text-sm focus:outline-none placeholder:text-[#5B635E]"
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
            className="inline-flex items-center justify-center gap-1 border border-[#D8D2C7] bg-white px-4 py-3 min-h-[44px] text-sm font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-40 cursor-pointer transition-colors"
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
                className="inline-flex items-center justify-center gap-1 bg-[#143D30] px-5 py-3 min-h-[44px] text-sm font-semibold text-white hover:bg-[#0D2B22] cursor-pointer transition-colors"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowConfirmModal(true)}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 bg-[#143D30] px-5 py-3 min-h-[44px] text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer transition-colors"
              >
                <Send className="h-4 w-4" />
                Submit Test
              </button>
            )}
          </div>
        </div>

        {/* Question Navigator (below question) */}
        <div className="bg-white border border-[#E4DFD6] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E5B55] mb-3 pb-2.5 border-b border-[#EFECE6]">
            <span className="font-mono font-semibold text-[#161614]">
              {answeredCount} / {questions.length} answered
            </span>
            <div className="flex items-center gap-3">
              {flaggedIds.length > 0 && (
                <span className="text-[#A15C07] font-semibold">
                  {flaggedIds.length} flagged
                </span>
              )}
              {currentIdx < questions.length - 1 && (
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  disabled={submitting}
                  className="font-semibold text-[#143D30] hover:underline underline-offset-4 cursor-pointer"
                >
                  Finish & Submit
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
                  className={`relative h-9 w-9 sm:h-8 sm:w-8 font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-[#143D30] text-white border-[#143D30]"
                      : isFlagged
                        ? "bg-[#FEF6E6] text-[#A15C07] border-[#E3B868]"
                        : isAnswered
                          ? "bg-[#EBF5EF] text-[#1F6E4A] border-[#B6DCC5]"
                          : "bg-[#FAF9F6] text-[#5E5B55] border-[#E4DFD6] hover:border-[#161614]"
                  }`}
                  title={isFlagged ? "Flagged for review" : undefined}
                >
                  {idx + 1}
                  {isFlagged && (
                    <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-[#C67A08] ring-2 ring-white" />
                  )}
                </button>
              );
            })}
          </div>
          <p className="hidden sm:block mt-3 pt-2.5 border-t border-[#EFECE6] text-[11px] font-mono text-[#8C877E]">
            Shortcuts: A–D select &middot; ← → navigate &middot; F flag
          </p>
        </div>
      </main>

      {/* Submit Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/50 p-4">
          <div className="w-full max-w-md bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              Submit Your Test?
            </h2>
            <p className="mt-2 text-sm text-[#5E5B55] leading-relaxed">
              You have answered{" "}
              <span className="font-mono font-semibold text-[#161614]">
                {answeredCount} of {questions.length}
              </span>{" "}
              questions. Once submitted, your answers cannot be edited.
            </p>
            {answeredCount < questions.length && (
              <div className="mt-3 border-l-2 border-[#C67A08] bg-[#FEF6E6] px-3 py-2 text-xs text-[#A15C07]">
                {questions.length - answeredCount} unanswered{" "}
                {questions.length - answeredCount === 1
                  ? "question"
                  : "questions"}{" "}
                remaining.
              </div>
            )}
            {flaggedIds.length > 0 && (
              <div className="mt-2 border-l-2 border-[#C67A08] bg-[#FEF6E6] px-3 py-2 text-xs text-[#A15C07]">
                {flaggedIds.length} flagged{" "}
                {flaggedIds.length === 1 ? "question" : "questions"} marked for
                review.
              </div>
            )}
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="border border-[#D8D2C7] px-4 py-2 text-sm font-medium text-[#161614] hover:border-[#161614] cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitAttempt(false)}
                className="bg-[#143D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Submitting..." : "Confirm Submission"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
