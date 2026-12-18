"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Copy,
  Check,
  Plus,
  Trash2,
  Edit3,
  Upload,
  Download,
  Save,
  Code2,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Clock,
  XCircle,
  RefreshCw,
  Search,
  Printer,
  Calculator,
  BookCopy,
  Library,
} from "lucide-react";
import type {
  Quiz,
  Question,
  ExcelImportRow,
  QuestionType,
  StudentRecord,
  BankQuestion,
} from "@/lib/types";
import { parseQuestionsExcel } from "@/lib/excel";
import FormattedPrompt from "@/components/FormattedPrompt";

function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface QuestionAnalytic {
  questionId: string;
  prompt: string;
  correctCount: number;
  totalSubmitted: number;
  accuracyPercent: number;
}

interface CodeQuestionMeta {
  id: string;
  prompt: string;
  points: number;
}

interface McqOptionMeta {
  id: string;
  text: string;
  is_correct: boolean;
}

interface McqQuestionMeta {
  id: string;
  prompt: string;
  points: number;
  options: McqOptionMeta[];
}

interface ResultAnswer {
  id: string;
  question_id: string;
  selected_option_id: string | null;
  code_answer: string | null;
  is_correct: boolean | null;
  manual_score: number | null;
}

interface ResultAttempt {
  id: string;
  student_name: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  status: "in_progress" | "submitted";
  mcq_score: number;
  manual_score: number;
  total_score: number;
  max_score: number;
  tab_switches: number;
  extra_minutes: number;
  answered_count: number;
  answers: ResultAnswer[];
}

interface OptionDraft {
  id?: string;
  text: string;
  is_correct: boolean;
}

export default function TestDetailClient({
  quizId,
  initialTab,
}: {
  quizId: string;
  initialTab: "questions" | "results" | "settings";
}) {
  const [tab, setTab] = useState<"questions" | "results" | "settings">(
    initialTab
  );
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Settings form
  const [sTitle, setSTitle] = useState("");
  const [sSlug, setSSlug] = useState("");
  const [sDuration, setSDuration] = useState(30);
  const [sPassword, setSPassword] = useState("");
  const [directoryStudents, setDirectoryStudents] = useState<StudentRecord[]>(
    []
  );
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [sInstructions, setSInstructions] = useState("");
  const [sStatus, setSStatus] = useState<"open" | "closed">("closed");
  const [sShowResults, setSShowResults] = useState(false);
  const [sShowReview, setSShowReview] = useState(false);
  const [sOpensAt, setSOpensAt] = useState("");
  const [sClosesAt, setSClosesAt] = useState("");
  const [sQuestionLimit, setSQuestionLimit] = useState("");
  const [sPassPercentage, setSPassPercentage] = useState("");
  const [sNotice, setSNotice] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState("");

  // Question modal (add / edit)
  const [showQForm, setShowQForm] = useState(false);
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [qType, setQType] = useState<QuestionType>("mcq");
  const [qPrompt, setQPrompt] = useState("");
  const [qPoints, setQPoints] = useState(1);
  const [qOptions, setQOptions] = useState<OptionDraft[]>([
    { text: "", is_correct: true },
    { text: "", is_correct: false },
    { text: "", is_correct: false },
    { text: "", is_correct: false },
  ]);
  const [qFormError, setQFormError] = useState("");
  const [savingQ, setSavingQ] = useState(false);

  // Excel import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importRows, setImportRows] = useState<ExcelImportRow[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState("");

  // Copy questions from another test modal
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [otherQuizzes, setOtherQuizzes] = useState<
    { id: string; title: string; question_count: number }[]
  >([]);
  const [copySourceQuizId, setCopySourceQuizId] = useState("");
  const [copySourceQuestions, setCopySourceQuestions] = useState<Question[]>(
    []
  );
  const [selectedCopyQIds, setSelectedCopyQIds] = useState<string[]>([]);
  const [loadingCopySource, setLoadingCopySource] = useState(false);
  const [copyingQuestions, setCopyingQuestions] = useState(false);

  // Pull from Question Bank modal
  const [showBankModal, setShowBankModal] = useState(false);
  const [bankMode, setBankMode] = useState<"auto" | "manual">("auto");
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [bankCourses, setBankCourses] = useState<string[]>([]);
  const [bankCourseFilter, setBankCourseFilter] = useState("ALL");
  const [bankTopicFilter, setBankTopicFilter] = useState("ALL");
  const [bankDiffFilter, setBankDiffFilter] = useState("all");
  const [bankTypeFilter, setBankTypeFilter] = useState("all");
  const [bankPullCount, setBankPullCount] = useState(5);
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [pullingFromBank, setPullingFromBank] = useState(false);
  const [bankModalError, setBankModalError] = useState("");

  // Results state
  const [results, setResults] = useState<ResultAttempt[]>([]);
  const [mcqQuestions, setMcqQuestions] = useState<McqQuestionMeta[]>([]);
  const [codeQuestions, setCodeQuestions] = useState<CodeQuestionMeta[]>([]);
  const [questionAnalytics, setQuestionAnalytics] = useState<QuestionAnalytic[]>(
    []
  );
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [resultsServerNow, setResultsServerNow] = useState<string>("");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [expandedAttemptIds, setExpandedAttemptIds] = useState<string[]>([]);
  const [showAccuracy, setShowAccuracy] = useState(false);
  const [resultsSearch, setResultsSearch] = useState("");
  const [resultsFilter, setResultsFilter] = useState<
    "all" | "submitted" | "in_progress" | "ungraded_code"
  >("all");
  const [regrading, setRegrading] = useState(false);
  const [regradeMsg, setRegradeMsg] = useState("");
  const [resetTarget, setResetTarget] = useState<ResultAttempt | null>(null);
  const [resetting, setResetting] = useState(false);
  const [grantingTimeId, setGrantingTimeId] = useState<string | null>(null);
  const [loadingResults, setLoadingResults] = useState(false);
  const [markDrafts, setMarkDrafts] = useState<Record<string, string>>({});
  const [savingMarksId, setSavingMarksId] = useState<string | null>(null);
  const [savedMarksId, setSavedMarksId] = useState<string | null>(null);

  const loadTest = useCallback(async () => {
    try {
      const [res, stuRes] = await Promise.all([
        fetch(`/api/admin/quizzes/${quizId}`, { cache: "no-store" }),
        fetch("/api/admin/students", { cache: "no-store" }),
      ]);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load test.");
      setError("");
      setQuiz(data.quiz);
      setQuestions(data.questions ?? []);
      setSTitle(data.quiz.title);
      setSSlug(data.quiz.slug);
      setSDuration(data.quiz.duration_minutes);
      setSPassword(data.quiz.access_password ?? "");
      setSelectedStudentIds(
        Array.isArray(data.assignedStudentIds) ? data.assignedStudentIds : []
      );
      setSInstructions(data.quiz.instructions);
      setSStatus(data.quiz.status);
      setSShowResults(data.quiz.show_results);
      setSShowReview(Boolean(data.quiz.show_review));
      setSOpensAt(toDateTimeLocalValue(data.quiz.opens_at));
      setSClosesAt(toDateTimeLocalValue(data.quiz.closes_at));
      setSQuestionLimit(
        data.quiz.question_limit ? String(data.quiz.question_limit) : ""
      );
      setSPassPercentage(
        typeof data.quiz.pass_percentage === "number"
          ? String(data.quiz.pass_percentage)
          : ""
      );
      setSNotice(data.quiz.notice ?? "");
      if (stuRes.ok) {
        const stuData = await stuRes.json();
        setDirectoryStudents(stuData.students ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load test.");
    } finally {
      setLoading(false);
    }
  }, [quizId]);

  const loadResults = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/quizzes/${quizId}/results`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) {
        setResults(data.results ?? []);
        setMcqQuestions(data.mcqQuestions ?? []);
        setCodeQuestions(data.codeQuestions ?? []);
        setQuestionAnalytics(data.questionAnalytics ?? []);
        setTotalQuestions(Number(data.totalQuestions ?? 0));
        setResultsServerNow(data.serverNow ?? new Date().toISOString());
        const drafts: Record<string, string> = {};
        for (const att of (data.results ?? []) as ResultAttempt[]) {
          for (const ans of att.answers) {
            if (ans.manual_score !== null && ans.manual_score !== undefined) {
              drafts[`${att.id}:${ans.question_id}`] = String(ans.manual_score);
            }
          }
        }
        setMarkDrafts(drafts);
      }
    } finally {
      setLoadingResults(false);
    }
  }, [quizId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadTest();
    }, 0);
    return () => clearTimeout(id);
  }, [loadTest]);

  useEffect(() => {
    if (tab === "results") {
      const id = setTimeout(() => {
        void loadResults();
      }, 0);
      return () => clearTimeout(id);
    }
  }, [tab, loadResults]);

  useEffect(() => {
    if (tab !== "results" || !autoRefresh) return;
    const interval = setInterval(() => {
      void loadResults();
    }, 10_000);
    return () => clearInterval(interval);
  }, [tab, autoRefresh, loadResults]);

  async function handleConfirmResetAttempt() {
    if (!resetTarget) return;
    setResetting(true);
    const res = await fetch(`/api/admin/attempts/${resetTarget.id}`, {
      method: "DELETE",
    });
    setResetting(false);
    if (res.ok) {
      setResults((prev) => prev.filter((r) => r.id !== resetTarget.id));
      setResetTarget(null);
    } else {
      const data = await res.json();
      alert(data.error || "Failed to reset attempt.");
    }
  }

  function toggleBreakdown(attemptId: string) {
    setExpandedAttemptIds((prev) =>
      prev.includes(attemptId)
        ? prev.filter((id) => id !== attemptId)
        : [...prev, attemptId]
    );
  }

  async function openPullFromBankModal() {
    setShowBankModal(true);
    setBankMode("auto");
    setBankCourseFilter("ALL");
    setBankTopicFilter("ALL");
    setBankDiffFilter("all");
    setBankTypeFilter("all");
    setBankPullCount(5);
    setSelectedBankIds([]);
    setBankModalError("");
    const res = await fetch("/api/admin/bank", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setBankQuestions(data.questions ?? []);
      setBankCourses(data.courses ?? []);
    }
  }

  async function handleConfirmPullFromBank() {
    setBankModalError("");
    setPullingFromBank(true);
    const payload =
      bankMode === "manual"
        ? { bankQuestionIds: selectedBankIds }
        : {
            course: bankCourseFilter,
            topic: bankTopicFilter,
            difficulty: bankDiffFilter,
            type: bankTypeFilter,
            count: Number(bankPullCount),
          };
    const res = await fetch(`/api/admin/quizzes/${quizId}/pull-from-bank`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setPullingFromBank(false);
    if (!res.ok) {
      setBankModalError(data.error || "Failed to pull from Question Bank.");
      return;
    }
    setShowBankModal(false);
    await loadTest();
  }

  async function openCopyFromTestModal() {
    setShowCopyModal(true);
    setCopySourceQuizId("");
    setCopySourceQuestions([]);
    setSelectedCopyQIds([]);
    const res = await fetch("/api/admin/quizzes", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const others = (data.quizzes ?? []).filter(
        (q: { id: string; question_count: number }) =>
          q.id !== quizId && q.question_count > 0
      );
      setOtherQuizzes(others);
    }
  }

  async function handleSelectCopySource(sourceId: string) {
    setCopySourceQuizId(sourceId);
    setSelectedCopyQIds([]);
    if (!sourceId) {
      setCopySourceQuestions([]);
      return;
    }
    setLoadingCopySource(true);
    const res = await fetch(`/api/admin/quizzes/${sourceId}`, {
      cache: "no-store",
    });
    setLoadingCopySource(false);
    if (res.ok) {
      const data = await res.json();
      setCopySourceQuestions(data.questions ?? []);
    }
  }

  async function handleConfirmCopyQuestions() {
    if (selectedCopyQIds.length === 0) return;
    setCopyingQuestions(true);
    const res = await fetch(`/api/admin/quizzes/${quizId}/copy-questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionIds: selectedCopyQIds }),
    });
    setCopyingQuestions(false);
    if (res.ok) {
      setShowCopyModal(false);
      await loadTest();
    } else {
      const data = await res.json();
      alert(data.error || "Failed to copy questions.");
    }
  }

  async function handleRecalculateScores() {
    if (
      !confirm(
        "Recalculate MCQ and total scores for all submitted attempts using the current answer keys?"
      )
    ) {
      return;
    }
    setRegrading(true);
    setRegradeMsg("");
    const res = await fetch(`/api/admin/quizzes/${quizId}/regrade`, {
      method: "POST",
    });
    const data = await res.json();
    setRegrading(false);
    if (!res.ok) {
      setRegradeMsg(`Error: ${data.error || "Recalculation failed."}`);
      return;
    }
    setRegradeMsg(
      `Recalculated scores for ${data.regradedCount} submitted ${data.regradedCount === 1 ? "attempt" : "attempts"}.`
    );
    await loadResults();
    setTimeout(() => setRegradeMsg(""), 4000);
  }

  async function handleGrantExtraTime(attemptId: string, addMinutes = 5) {
    setGrantingTimeId(attemptId);
    const res = await fetch(`/api/admin/attempts/${attemptId}/extra-time`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addMinutes }),
    });
    setGrantingTimeId(null);
    if (res.ok) {
      await loadResults();
    } else {
      const data = await res.json();
      alert(data.error || "Could not grant extra time.");
    }
  }

  function formatRemainingForAttempt(
    startedAt: string,
    durationMin: number,
    extraMin: number = 0
  ) {
    if (!resultsServerNow) return "--";
    const nowMs = new Date(resultsServerNow).getTime();
    const endMs =
      new Date(startedAt).getTime() + (durationMin + extraMin) * 60_000;
    const leftSec = Math.max(0, Math.floor((endMs - nowMs) / 1000));
    if (leftSec === 0) return "Time expired";
    const mins = Math.floor(leftSec / 60);
    const secs = leftSec % 60;
    return `${mins}m ${String(secs).padStart(2, "0")}s left`;
  }

  async function handleToggleOpen() {
    if (!quiz) return;
    const nextStatus = quiz.status === "open" ? "closed" : "open";
    const res = await fetch(`/api/admin/quizzes/${quiz.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      const data = await res.json();
      setQuiz(data.quiz);
      setSStatus(data.quiz.status);
    }
  }

  function handleCopyLink() {
    if (!quiz) return;
    navigator.clipboard.writeText(`${window.location.origin}/t/${quiz.slug}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg("");
    const res = await fetch(`/api/admin/quizzes/${quizId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: sTitle,
        slug: sSlug,
        duration_minutes: Number(sDuration),
        access_password: sPassword,
        assigned_student_ids: selectedStudentIds,
        instructions: sInstructions,
        status: sStatus,
        show_results: sShowResults,
        show_review: sShowReview,
        opens_at: sOpensAt ? new Date(sOpensAt).toISOString() : null,
        closes_at: sClosesAt ? new Date(sClosesAt).toISOString() : null,
        question_limit: sQuestionLimit ? Number(sQuestionLimit) : null,
        pass_percentage:
          sPassPercentage !== "" ? Number(sPassPercentage) : null,
        notice: sNotice,
      }),
    });
    const data = await res.json();
    setSavingSettings(false);
    if (!res.ok) {
      setSettingsMsg(`Error: ${data.error || "Failed to save."}`);
      return;
    }
    setQuiz(data.quiz);
    if (Array.isArray(data.assignedStudentIds)) {
      setSelectedStudentIds(data.assignedStudentIds);
    }
    setSettingsMsg("Settings saved.");
    setTimeout(() => setSettingsMsg(""), 3000);
  }

  function openAddQuestion(type: QuestionType) {
    setEditingQId(null);
    setQType(type);
    setQPrompt("");
    setQPoints(type === "code" ? 2 : 1);
    setQOptions([
      { text: "", is_correct: true },
      { text: "", is_correct: false },
      { text: "", is_correct: false },
      { text: "", is_correct: false },
    ]);
    setQFormError("");
    setShowQForm(true);
  }

  function openEditQuestion(q: Question) {
    setEditingQId(q.id);
    setQType(q.type);
    setQPrompt(q.prompt);
    setQPoints(q.points);
    setQOptions(
      q.type === "mcq" && q.options && q.options.length > 0
        ? q.options.map((o) => ({
            id: o.id,
            text: o.text,
            is_correct: o.is_correct,
          }))
        : [
            { text: "", is_correct: true },
            { text: "", is_correct: false },
            { text: "", is_correct: false },
            { text: "", is_correct: false },
          ]
    );
    setQFormError("");
    setShowQForm(true);
  }

  async function handleSaveQuestion(e: React.FormEvent) {
    e.preventDefault();
    setQFormError("");
    setSavingQ(true);

    const payload = {
      type: qType,
      prompt: qPrompt,
      points: Number(qPoints),
      options: qType === "mcq" ? qOptions : [],
    };

    const url = editingQId
      ? `/api/admin/quizzes/${quizId}/questions/${editingQId}`
      : `/api/admin/quizzes/${quizId}/questions`;
    const method = editingQId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSavingQ(false);

    if (!res.ok) {
      setQFormError(data.error || "Failed to save question.");
      return;
    }

    setShowQForm(false);
    await loadTest();
  }

  async function handleDeleteQuestion(qid: string) {
    if (!confirm("Delete this question?")) return;
    const res = await fetch(`/api/admin/quizzes/${quizId}/questions/${qid}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setQuestions((prev) => prev.filter((q) => q.id !== qid));
    }
  }

  async function handleExcelFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setImportMsg("");
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseQuestionsExcel(buf);
      if (parsed.length === 0) {
        setImportMsg("Error: No rows found in the uploaded Excel sheet.");
        setImportRows(null);
      } else {
        setImportRows(parsed);
      }
    } catch {
      setImportMsg(
        "Error: Could not read this file. Please upload a valid .xlsx file."
      );
      setImportRows(null);
    }
  }

  async function handleConfirmImport() {
    if (!importRows) return;
    const invalidCount = importRows.filter((r) => r.errors.length > 0).length;
    if (invalidCount > 0) return;

    setImporting(true);
    setImportMsg("");
    const res = await fetch(`/api/admin/quizzes/${quizId}/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows: importRows }),
    });
    const data = await res.json();
    setImporting(false);

    if (!res.ok) {
      setImportMsg(`Error: ${data.error || "Import failed."}`);
      return;
    }

    setImportRows(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setImportMsg(`Imported ${data.importedCount} questions.`);
    await loadTest();
  }

  async function handleSaveMarks(attemptId: string) {
    const marks: { questionId: string; score: number }[] = [];
    for (const cq of codeQuestions) {
      const val = markDrafts[`${attemptId}:${cq.id}`];
      if (val !== undefined && val !== "") {
        marks.push({ questionId: cq.id, score: Number(val) });
      }
    }
    if (marks.length === 0) return;

    setSavingMarksId(attemptId);
    const res = await fetch(`/api/admin/attempts/${attemptId}/grade`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ marks }),
    });
    setSavingMarksId(null);

    if (res.ok) {
      setSavedMarksId(attemptId);
      setTimeout(() => setSavedMarksId(null), 2000);
      await loadResults();
    } else {
      const data = await res.json();
      alert(data.error || "Failed to save marks.");
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex items-center justify-center text-[#5E5B55] text-sm">
        Loading assessment...
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex flex-col items-center justify-center p-6">
        <p className="text-[#B42318] font-medium">
          {error || "Assessment not found."}
        </p>
        <Link
          href="/admin"
          className="mt-4 text-sm text-[#143D30] font-semibold underline"
        >
          Back to Assessments
        </Link>
      </div>
    );
  }

  const invalidImportRows =
    importRows?.filter((r) => r.errors.length > 0).length ?? 0;

  const directoryCohorts = Array.from(
    new Set(
      directoryStudents.map((s) => (s.cohort ?? "").trim()).filter(Boolean)
    )
  ).sort();

  const filteredResults = results.filter((att) => {
    if (resultsFilter === "submitted" && att.status !== "submitted")
      return false;
    if (resultsFilter === "in_progress" && att.status !== "in_progress")
      return false;
    if (resultsFilter === "ungraded_code") {
      if (codeQuestions.length === 0) return false;
      const ansByQ = new Map(att.answers.map((a) => [a.question_id, a]));
      const hasUngraded = codeQuestions.some((cq) => {
        const a = ansByQ.get(cq.id);
        return a?.manual_score === null || a?.manual_score === undefined;
      });
      if (!hasUngraded) return false;
    }
    const q = resultsSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      att.student_name.toLowerCase().includes(q) ||
      att.student_id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF]">
      <header className="bg-white border-b border-[#E4DFD6] sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#5E5B55] hover:text-[#161614] shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Assessments
            </Link>
            <span className="text-[#D8D2C7]">/</span>
            <h1 className="font-serif text-xl font-medium text-[#161614] truncate">
              {quiz.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-1.5 text-xs font-mono text-[#161614] hover:border-[#161614] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#1F6E4A]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#5E5B55]" />
                  /t/{quiz.slug}
                </>
              )}
            </button>

            <button
              onClick={handleToggleOpen}
              className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer transition-colors ${
                quiz.status === "open"
                  ? "border-[#C6E4D2] bg-[#EBF5EF] text-[#1F6E4A] hover:bg-[#D9EFE2]"
                  : "border-[#D8D2C7] bg-[#F4F2EC] text-[#5E5B55] hover:border-[#161614]"
              }`}
            >
              {quiz.status === "open" ? "Open · Click to Close" : "Closed · Click to Open"}
            </button>
          </div>
        </div>

        {/* Underline Tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-6 border-t border-[#EFECE6]">
          {(
            [
              { id: "questions", label: `Questions (${questions.length})` },
              { id: "results", label: "Results & Grading" },
              { id: "settings", label: "Settings" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`py-3 text-xs font-semibold uppercase tracking-[0.1em] border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? "border-[#143D30] text-[#143D30]"
                  : "border-transparent text-[#5E5B55] hover:text-[#161614]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {/* QUESTIONS TAB */}
        {tab === "questions" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => openAddQuestion("mcq")}
                className="inline-flex items-center gap-1.5 bg-[#143D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D2B22] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add MCQ
              </button>
              <button
                onClick={() => openAddQuestion("code")}
                className="inline-flex items-center gap-1.5 border border-[#143D30] bg-white px-4 py-2 text-sm font-semibold text-[#143D30] hover:bg-[#EBF5EF] cursor-pointer"
              >
                <Code2 className="h-4 w-4" />
                Add Python Code Question
              </button>
              <button
                onClick={openPullFromBankModal}
                className="inline-flex items-center gap-1.5 border border-[#143D30] bg-[#EBF5EF] px-4 py-2 text-sm font-semibold text-[#143D30] hover:bg-[#D9EFE2] cursor-pointer"
              >
                <Library className="h-4 w-4" />
                Pull from Question Bank
              </button>
              <button
                onClick={openCopyFromTestModal}
                className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-4 py-2 text-sm font-semibold text-[#161614] hover:border-[#161614] cursor-pointer"
              >
                <BookCopy className="h-4 w-4 text-[#143D30]" />
                Import from Another Test
              </button>
            </div>

            {/* Excel Bulk Import */}
            <div className="bg-white border border-[#E4DFD6] p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
                    Bulk Import from Excel (.xlsx)
                  </h2>
                  <p className="text-xs text-[#5E5B55] mt-1">
                    Columns:{" "}
                    <code className="font-mono bg-[#F4F2EC] px-1">
                      question, option_a, option_b, option_c, option_d, correct
                    </code>{" "}
                    plus optional{" "}
                    <code className="font-mono bg-[#F4F2EC] px-1">
                      type (mcq/code), points
                    </code>
                    .
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/api/admin/template"
                    download="cbt-questions-template.xlsx"
                    className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Template
                  </a>
                  <label className="inline-flex items-center gap-1.5 bg-[#143D30] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D2B22] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    Upload .xlsx
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={handleExcelFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {importMsg && (
                <div
                  className={`mt-3 border-l-2 px-3 py-2 text-xs font-medium ${
                    importMsg.startsWith("Error:")
                      ? "border-[#B42318] bg-[#FEF0EE] text-[#912018]"
                      : "border-[#1F6E4A] bg-[#EBF5EF] text-[#1F6E4A]"
                  }`}
                >
                  {importMsg}
                </div>
              )}

              {importRows && (
                <div className="mt-4 border-t border-[#EFECE6] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="text-xs font-medium text-[#161614]">
                      Preview: {importRows.length} rows parsed{" "}
                      {invalidImportRows > 0 ? (
                        <span className="text-[#B42318]">
                          ({invalidImportRows} with errors)
                        </span>
                      ) : (
                        <span className="text-[#1F6E4A]">(All valid)</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setImportRows(null);
                          if (fileInputRef.current)
                            fileInputRef.current.value = "";
                        }}
                        className="border border-[#D8D2C7] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={invalidImportRows > 0 || importing}
                        onClick={handleConfirmImport}
                        className="bg-[#143D30] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
                      >
                        {importing
                          ? "Importing..."
                          : `Save ${importRows.length} Questions`}
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-[#E4DFD6]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF9F6] text-[#5E5B55] border-b border-[#E4DFD6]">
                        <tr>
                          <th className="px-3 py-2">Row</th>
                          <th className="px-3 py-2">Type / Pts</th>
                          <th className="px-3 py-2">Question</th>
                          <th className="px-3 py-2">Options</th>
                          <th className="px-3 py-2">Correct</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE6]">
                        {importRows.map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={
                              row.errors.length > 0 ? "bg-[#FEF0EE]/60" : ""
                            }
                          >
                            <td className="px-3 py-2 font-mono">
                              {row.rowNumber}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              <span className="bg-[#F4F2EC] border border-[#E4DFD6] px-1.5 py-0.5 text-[11px] font-semibold">
                                {row.type.toUpperCase()} · {row.points}pt
                              </span>
                            </td>
                            <td className="px-3 py-2 max-w-xs truncate">
                              {row.question || (
                                <span className="text-[#B42318] italic">
                                  empty
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-[#5E5B55]">
                              {row.type === "code" ? (
                                <span className="italic">Manual code</span>
                              ) : (
                                <>
                                  <strong>A:</strong> {row.option_a} |{" "}
                                  <strong>B:</strong> {row.option_b} |{" "}
                                  <strong>C:</strong> {row.option_c} |{" "}
                                  <strong>D:</strong> {row.option_d}
                                </>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold">
                              {row.type === "code" ? "—" : row.correct || "-"}
                            </td>
                            <td className="px-3 py-2">
                              {row.errors.length > 0 ? (
                                <span className="inline-flex items-center gap-1 text-[#B42318] font-medium">
                                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                  {row.errors.join("; ")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[#1F6E4A] font-medium">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Valid
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Question List */}
            {questions.length === 0 ? (
              <div className="bg-white border border-[#E4DFD6] p-10 text-center text-sm text-[#5E5B55]">
                No questions yet. Add questions manually or upload an Excel
                file above.
              </div>
            ) : (
              <div className="bg-white border border-[#E4DFD6] divide-y divide-[#E4DFD6]">
                {questions.map((q, index) => (
                  <div key={q.id} className="p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2.5 text-xs mb-2">
                          <span className="font-mono font-bold text-[#143D30]">
                            Q{index + 1}
                          </span>
                          <span className="uppercase tracking-[0.08em] text-[11px] font-semibold px-2 py-0.5 border border-[#E4DFD6] bg-[#FAF9F6] text-[#5E5B55]">
                            {q.type === "code" ? "Code · Manual" : "MCQ"}
                          </span>
                          <span className="font-mono text-[#5E5B55]">
                            {q.points} {q.points === 1 ? "pt" : "pts"}
                          </span>
                        </div>
                        <div className="font-serif text-lg text-[#161614]">
                          <FormattedPrompt text={q.prompt} />
                        </div>

                        {q.type === "mcq" && q.options && (
                          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oi) => (
                              <div
                                key={opt.id}
                                className={`border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                                  opt.is_correct
                                    ? "border-[#B6DCC5] bg-[#EBF5EF] text-[#143D30] font-semibold"
                                    : "border-[#E4DFD6] bg-[#FAF9F6] text-[#3A3834]"
                                }`}
                              >
                                <span>
                                  <span className="font-mono font-bold mr-1.5">
                                    {String.fromCharCode(65 + oi)}.
                                  </span>
                                  {opt.text}
                                </span>
                                {opt.is_correct && (
                                  <Check className="h-3.5 w-3.5 text-[#1F6E4A] shrink-0" />
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => openEditQuestion(q)}
                          className="border border-[#D8D2C7] p-2 text-[#5E5B55] hover:text-[#161614] hover:border-[#161614] cursor-pointer"
                          title="Edit question"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="border border-[#F0CBC6] p-2 text-[#B42318] hover:bg-[#FEF0EE] cursor-pointer"
                          title="Delete question"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* RESULTS TAB */}
        {tab === "results" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-medium text-[#161614]">
                  Candidate Submissions ({results.length})
                </h2>
                <p className="text-xs text-[#5E5B55]">
                  MCQ answers are marked automatically. Enter manual marks for
                  code questions below.
                  {typeof quiz.pass_percentage === "number" &&
                    (() => {
                      const subs = results.filter(
                        (r) => r.status === "submitted"
                      );
                      if (subs.length === 0) return null;
                      const passed = subs.filter((r) => {
                        const pct =
                          r.max_score > 0
                            ? Math.round((r.total_score / r.max_score) * 100)
                            : 0;
                        return pct >= quiz.pass_percentage!;
                      }).length;
                      const passRate = Math.round((passed / subs.length) * 100);
                      return (
                        <span className="ml-2 inline-flex items-center font-mono font-semibold text-[#143D30] bg-[#EBF5EF] border border-[#C6E4D2] px-2 py-0.5">
                          Pass rate: {passed}/{subs.length} ({passRate}% · pass ≥{" "}
                          {quiz.pass_percentage}%)
                        </span>
                      );
                    })()}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-2 text-xs font-semibold text-[#161614] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#143D30]"
                  />
                  Live (10s)
                </label>
                <button
                  onClick={loadResults}
                  className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
                <button
                  onClick={handleRecalculateScores}
                  disabled={regrading}
                  className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-50 cursor-pointer"
                  title="Re-mark all submitted attempts if you edited an answer key"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  {regrading ? "Recalculating..." : "Recalculate"}
                </button>
                <a
                  href={`/api/admin/quizzes/${quizId}/results/export`}
                  className="inline-flex items-center gap-1.5 bg-[#143D30] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D2B22]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Excel
                </a>
              </div>
            </div>

            {regradeMsg && (
              <div
                className={`border-l-2 px-3 py-2 text-xs font-medium ${
                  regradeMsg.startsWith("Error:")
                    ? "border-[#B42318] bg-[#FEF0EE] text-[#912018]"
                    : "border-[#1F6E4A] bg-[#EBF5EF] text-[#1F6E4A]"
                }`}
              >
                {regradeMsg}
              </div>
            )}

            {/* Search & Filter Bar */}
            {results.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="h-4 w-4 text-[#8C877E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={resultsSearch}
                    onChange={(e) => setResultsSearch(e.target.value)}
                    placeholder="Search student name or ID..."
                    className="w-full border border-[#D8D2C7] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#143D30] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: `All (${results.length})` },
                      {
                        id: "submitted",
                        label: `Submitted (${results.filter((r) => r.status === "submitted").length})`,
                      },
                      {
                        id: "in_progress",
                        label: `In Progress (${results.filter((r) => r.status === "in_progress").length})`,
                      },
                      ...(codeQuestions.length > 0
                        ? [{ id: "ungraded_code", label: "Ungraded Code" }]
                        : []),
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        setResultsFilter(
                          f.id as
                            | "all"
                            | "submitted"
                            | "in_progress"
                            | "ungraded_code"
                        )
                      }
                      className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                        resultsFilter === f.id
                          ? "bg-[#143D30] text-white border-[#143D30]"
                          : "bg-white text-[#5E5B55] border-[#D8D2C7] hover:border-[#161614]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loadingResults ? (
              <div className="bg-white border border-[#E4DFD6] p-10 text-center text-sm text-[#5E5B55]">
                Loading results...
              </div>
            ) : results.length === 0 ? (
              <div className="bg-white border border-[#E4DFD6] p-10 text-center text-sm text-[#5E5B55]">
                No candidates have started or submitted this assessment yet.
              </div>
            ) : filteredResults.length === 0 ? (
              <div className="bg-white border border-[#E4DFD6] p-8 text-center text-sm text-[#5E5B55]">
                No submissions match your search or filter.
              </div>
            ) : (
              <div className="bg-white border border-[#E4DFD6] divide-y divide-[#E4DFD6]">
                {filteredResults.map((attempt) => {
                  const ansByQ = new Map(
                    attempt.answers.map((a) => [a.question_id, a])
                  );
                  return (
                    <div key={attempt.id} className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="font-serif text-lg font-medium text-[#161614]">
                              {attempt.student_name}
                            </h3>
                            <span className="font-mono text-xs bg-[#F4F2EC] border border-[#E4DFD6] text-[#143D30] px-2 py-0.5 font-semibold">
                              {attempt.student_id}
                            </span>
                            <span
                              className={`text-[11px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 border ${
                                attempt.status === "submitted"
                                  ? "bg-[#EBF5EF] text-[#1F6E4A] border-[#C6E4D2]"
                                  : "bg-[#FEF6E6] text-[#A15C07] border-[#F0D59E]"
                              }`}
                            >
                              {attempt.status === "submitted"
                                ? "Submitted"
                                : "In Progress"}
                            </span>
                            <span
                              className={`font-mono text-[11px] px-2 py-0.5 border ${
                                attempt.tab_switches >= 3
                                  ? "bg-[#FEF0EE] text-[#B42318] border-[#F4C2BA] font-semibold"
                                  : attempt.tab_switches > 0
                                    ? "bg-[#FEF6E6] text-[#A15C07] border-[#F0D59E]"
                                    : "bg-[#FAF9F6] text-[#5E5B55] border-[#E4DFD6]"
                              }`}
                              title="Times student left the exam tab"
                            >
                              {attempt.tab_switches}{" "}
                              {attempt.tab_switches === 1
                                ? "tab switch"
                                : "tab switches"}
                            </span>
                            {attempt.extra_minutes > 0 && (
                              <span className="font-mono text-[11px] px-2 py-0.5 border border-[#C6E4D2] bg-[#EBF5EF] text-[#143D30]">
                                +{attempt.extra_minutes}m extra
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#5E5B55] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span>
                              Started:{" "}
                              {new Date(attempt.started_at).toLocaleString()}
                            </span>
                            {attempt.submitted_at ? (
                              <span>
                                &middot; Submitted:{" "}
                                {new Date(
                                  attempt.submitted_at
                                ).toLocaleString()}
                              </span>
                            ) : (
                              <>
                                <span>
                                  &middot;{" "}
                                  <span className="font-mono font-semibold text-[#161614]">
                                    {attempt.answered_count}/{totalQuestions}{" "}
                                    answered
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono text-[#A15C07] bg-[#FEF6E6] border border-[#F0D59E] px-1.5 py-0.5">
                                  <Clock className="h-3 w-3" />
                                  {formatRemainingForAttempt(
                                    attempt.started_at,
                                    quiz.duration_minutes,
                                    attempt.extra_minutes
                                  )}
                                </span>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-right">
                          <div>
                            <div className="text-[11px] uppercase tracking-[0.08em] text-[#5E5B55]">
                              MCQ
                            </div>
                            <div className="font-mono font-semibold text-[#161614]">
                              {attempt.mcq_score}
                            </div>
                          </div>
                          {codeQuestions.length > 0 && (
                            <div>
                              <div className="text-[11px] uppercase tracking-[0.08em] text-[#5E5B55]">
                                Code
                              </div>
                              <div className="font-mono font-semibold text-[#161614]">
                                {attempt.manual_score}
                              </div>
                            </div>
                          )}
                          <div className="pl-3 border-l border-[#E4DFD6]">
                            <div className="text-[11px] uppercase tracking-[0.08em] text-[#5E5B55]">
                              Total
                            </div>
                            <div className="flex items-center gap-2 justify-end">
                              <span className="font-serif text-xl font-semibold text-[#143D30] tabular-nums">
                                {attempt.total_score} / {attempt.max_score}
                              </span>
                              {typeof quiz.pass_percentage === "number" &&
                                attempt.status === "submitted" &&
                                (() => {
                                  const pct =
                                    attempt.max_score > 0
                                      ? Math.round(
                                          (attempt.total_score /
                                            attempt.max_score) *
                                            100
                                        )
                                      : 0;
                                  const ok = pct >= quiz.pass_percentage!;
                                  return (
                                    <span
                                      className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase border ${
                                        ok
                                          ? "bg-[#EBF5EF] text-[#1F6E4A] border-[#C6E4D2]"
                                          : "bg-[#FEF0EE] text-[#B42318] border-[#F4C2BA]"
                                      }`}
                                    >
                                      {ok ? "Pass" : "Fail"}
                                    </span>
                                  );
                                })()}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 pl-2 border-l border-[#E4DFD6]">
                            {attempt.status === "in_progress" && (
                              <button
                                type="button"
                                disabled={grantingTimeId === attempt.id}
                                onClick={() =>
                                  handleGrantExtraTime(attempt.id, 5)
                                }
                                className="inline-flex items-center gap-1 border border-[#C6E4D2] bg-[#EBF5EF] px-2.5 py-1.5 text-xs font-mono font-semibold text-[#143D30] hover:bg-[#D9EFE2] disabled:opacity-50 cursor-pointer"
                                title="Grant 5 extra minutes to this student"
                              >
                                <Clock className="h-3.5 w-3.5" />
                                +5m
                              </button>
                            )}
                            {mcqQuestions.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleBreakdown(attempt.id)}
                                className="inline-flex items-center gap-1 border border-[#D8D2C7] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] cursor-pointer"
                              >
                                {expandedAttemptIds.includes(attempt.id) ? (
                                  <>
                                    <ChevronUp className="h-3.5 w-3.5" />
                                    Hide
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="h-3.5 w-3.5" />
                                    Answers
                                  </>
                                )}
                              </button>
                            )}
                            <Link
                              href={`/admin/attempts/${attempt.id}/print`}
                              target="_blank"
                              className="inline-flex items-center gap-1 border border-[#D8D2C7] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                              title="Open printable result slip"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print
                            </Link>
                            <button
                              type="button"
                              onClick={() => setResetTarget(attempt)}
                              className="inline-flex items-center gap-1 border border-[#F0CBC6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#B42318] hover:bg-[#FEF0EE] cursor-pointer"
                              title="Reset student's attempt"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Expandable MCQ Breakdown */}
                      {expandedAttemptIds.includes(attempt.id) &&
                        mcqQuestions.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-[#EFECE6] space-y-2">
                            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                              MCQ Answer Breakdown
                            </div>
                            {mcqQuestions.map((mq, idx) => {
                              const ans = ansByQ.get(mq.id);
                              const picked = mq.options.find(
                                (o) => o.id === ans?.selected_option_id
                              );
                              const correct = mq.options.find(
                                (o) => o.is_correct
                              );
                              const isRight = Boolean(picked?.is_correct);
                              return (
                                <div
                                  key={mq.id}
                                  className={`border p-3 text-xs ${
                                    !picked
                                      ? "border-[#E4DFD6] bg-[#FAF9F6]"
                                      : isRight
                                        ? "border-[#C6E4D2] bg-[#EBF5EF]/60"
                                        : "border-[#F4C2BA] bg-[#FEF0EE]/60"
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="font-medium text-[#161614]">
                                      Q{idx + 1}. {mq.prompt}
                                    </p>
                                    {!picked ? (
                                      <span className="text-[#5E5B55] shrink-0">
                                        Unanswered
                                      </span>
                                    ) : isRight ? (
                                      <span className="inline-flex items-center gap-1 text-[#1F6E4A] font-semibold shrink-0">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        +{mq.points}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[#B42318] font-semibold shrink-0">
                                        <XCircle className="h-3.5 w-3.5" />0
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[#5E5B55]">
                                    <span>
                                      Picked:{" "}
                                      <span className="font-semibold text-[#161614]">
                                        {picked ? picked.text : "—"}
                                      </span>
                                    </span>
                                    {!isRight && correct && (
                                      <span>
                                        Correct:{" "}
                                        <span className="font-semibold text-[#1F6E4A]">
                                          {correct.text}
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {/* Manual Code Marking */}
                      {codeQuestions.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-[#EFECE6] space-y-3">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                            Code Answers (Manual Marking)
                          </div>
                          {codeQuestions.map((cq, idx) => {
                            const ans = ansByQ.get(cq.id);
                            const key = `${attempt.id}:${cq.id}`;
                            return (
                              <div
                                key={cq.id}
                                className="bg-[#FAF9F6] border border-[#E4DFD6] p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                              >
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-medium text-[#161614]">
                                    Code Q{idx + 1}: {cq.prompt}
                                  </p>
                                  <pre className="mt-2 bg-[#141716] text-[#F2F4F3] p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                                    {ans?.code_answer?.trim()
                                      ? ans.code_answer
                                      : "(No answer submitted)"}
                                  </pre>
                                </div>
                                <div className="shrink-0 flex items-center gap-2">
                                  <label className="text-xs text-[#5E5B55]">
                                    Mark (0–{cq.points}):
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={cq.points}
                                    step="0.5"
                                    value={markDrafts[key] ?? ""}
                                    onChange={(e) =>
                                      setMarkDrafts((prev) => ({
                                        ...prev,
                                        [key]: e.target.value,
                                      }))
                                    }
                                    className="w-20 border border-[#D8D2C7] bg-white px-2.5 py-1.5 text-xs font-mono"
                                  />
                                </div>
                              </div>
                            );
                          })}
                          <div className="flex justify-end">
                            <button
                              onClick={() => handleSaveMarks(attempt.id)}
                              disabled={savingMarksId === attempt.id}
                              className="inline-flex items-center gap-1.5 bg-[#143D30] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {savingMarksId === attempt.id
                                ? "Saving..."
                                : savedMarksId === attempt.id
                                  ? "Marks Saved"
                                  : "Save Code Marks"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Collapsible Per-Question MCQ Accuracy Analytics (below individual results) */}
            {questionAnalytics.length > 0 &&
              questionAnalytics[0].totalSubmitted > 0 && (
                <div className="bg-white border border-[#E4DFD6]">
                  <button
                    type="button"
                    onClick={() => setShowAccuracy((prev) => !prev)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                  >
                    <div>
                      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
                        Question Accuracy ({questionAnalytics.length} MCQs ·{" "}
                        {questionAnalytics[0].totalSubmitted} submitted)
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E5B55]">
                      {showAccuracy ? (
                        <>
                          Hide
                          <ChevronUp className="h-4 w-4" />
                        </>
                      ) : (
                        <>
                          Show
                          <ChevronDown className="h-4 w-4" />
                        </>
                      )}
                    </span>
                  </button>

                  {showAccuracy && (
                    <div className="px-5 pb-5 pt-4 border-t border-[#EFECE6] grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                      {questionAnalytics.map((qa, idx) => {
                        const barColor =
                          qa.accuracyPercent >= 70
                            ? "bg-[#1F6E4A]"
                            : qa.accuracyPercent >= 40
                              ? "bg-[#C67A08]"
                              : "bg-[#B42318]";
                        return (
                          <div key={qa.questionId} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate text-[#161614]">
                                <span className="font-mono font-bold text-[#5E5B55] mr-1.5">
                                  Q{idx + 1}
                                </span>
                                {qa.prompt}
                              </span>
                              <span className="font-mono font-semibold text-[#161614] shrink-0">
                                {qa.accuracyPercent}% ({qa.correctCount}/
                                {qa.totalSubmitted})
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-[#EFECE6] overflow-hidden">
                              <div
                                className={`h-full ${barColor}`}
                                style={{ width: `${qa.accuracyPercent}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
          </div>
        )}

        {/* SETTINGS TAB */}
        {tab === "settings" && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-2xl bg-white border border-[#E4DFD6] p-6 sm:p-8 space-y-5"
          >
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              Assessment Settings
            </h2>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                Title
              </label>
              <input
                type="text"
                required
                value={sTitle}
                onChange={(e) => setSTitle(e.target.value)}
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  URL Slug
                </label>
                <input
                  type="text"
                  required
                  value={sSlug}
                  onChange={(e) => setSSlug(e.target.value)}
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Duration (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={480}
                  required
                  value={sDuration}
                  onChange={(e) => setSDuration(Number(e.target.value))}
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                Test Password
              </label>
              <input
                type="text"
                required
                value={sPassword}
                onChange={(e) => setSPassword(e.target.value)}
                placeholder="PY2026"
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                  Assigned Students ({selectedStudentIds.length})
                </label>
                <div className="flex items-center gap-3 text-xs">
                  {directoryStudents.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStudentIds(
                            directoryStudents.map((s) => s.student_id)
                          )
                        }
                        className="text-[#143D30] font-semibold hover:underline cursor-pointer"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedStudentIds([])}
                        className="text-[#5E5B55] hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </>
                  )}
                  <Link
                    href="/admin/students"
                    className="font-semibold text-[#143D30] hover:underline"
                  >
                    Manage Directory →
                  </Link>
                </div>
              </div>

              {directoryCohorts.length > 0 && (
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#5E5B55]">
                    Select cohort:
                  </span>
                  {directoryCohorts.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        const ids = directoryStudents
                          .filter((s) => (s.cohort ?? "").trim() === c)
                          .map((s) => s.student_id);
                        setSelectedStudentIds((prev) =>
                          Array.from(new Set([...prev, ...ids]))
                        );
                      }}
                      className="border border-[#C6E4D2] bg-[#EBF5EF] px-2 py-0.5 text-[11px] font-semibold text-[#143D30] hover:bg-[#D9EFE2] cursor-pointer"
                    >
                      + {c}
                    </button>
                  ))}
                </div>
              )}

              {directoryStudents.length === 0 ? (
                <div className="border border-dashed border-[#D8D2C7] bg-[#FAF9F6] p-4 text-xs text-[#5E5B55]">
                  No students in your directory yet.{" "}
                  <Link
                    href="/admin/students"
                    className="font-semibold text-[#143D30] underline"
                  >
                    Add students in Student Directory
                  </Link>
                  .
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto border border-[#D8D2C7] divide-y divide-[#EFECE6]">
                  {directoryStudents.map((stu) => {
                    const checked = selectedStudentIds.includes(stu.student_id);
                    return (
                      <label
                        key={stu.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-sm hover:bg-[#FAF9F6] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedStudentIds((prev) => [
                                  ...prev,
                                  stu.student_id,
                                ]);
                              } else {
                                setSelectedStudentIds((prev) =>
                                  prev.filter((id) => id !== stu.student_id)
                                );
                              }
                            }}
                            className="h-4 w-4 accent-[#143D30]"
                          />
                          <span className="font-medium text-[#161614]">
                            {stu.full_name}
                          </span>
                        </span>
                        <span className="font-mono text-xs text-[#5E5B55]">
                          {stu.student_id}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Random Question Subset (optional)
                </label>
                <input
                  type="number"
                  min={1}
                  value={sQuestionLimit}
                  onChange={(e) => setSQuestionLimit(e.target.value)}
                  placeholder="Blank = serve all questions"
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#5E5B55]">
                  Each student receives a random subset of this many questions.
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Pass Mark % (optional)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={sPassPercentage}
                  onChange={(e) => setSPassPercentage(e.target.value)}
                  placeholder="e.g. 50 or 60"
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#5E5B55]">
                  Shows Pass/Fail badges on Results, Slips, and Excel Export.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                Test-Day Notice Banner (optional)
              </label>
              <input
                type="text"
                value={sNotice}
                onChange={(e) => setSNotice(e.target.value)}
                placeholder="e.g. Correction on Q12: assume list is non-empty"
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#5E5B55]">
                Shown at the top of the student&apos;s exam screen live.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                Instructions
              </label>
              <textarea
                rows={4}
                value={sInstructions}
                onChange={(e) => setSInstructions(e.target.value)}
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Opens At (optional)
                </label>
                <input
                  type="datetime-local"
                  value={sOpensAt}
                  onChange={(e) => setSOpensAt(e.target.value)}
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-xs font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Closes At (optional)
                </label>
                <input
                  type="datetime-local"
                  value={sClosesAt}
                  onChange={(e) => setSClosesAt(e.target.value)}
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-xs font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2.5 text-sm text-[#161614] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sStatus === "open"}
                  onChange={(e) =>
                    setSStatus(e.target.checked ? "open" : "closed")
                  }
                  className="h-4 w-4 accent-[#143D30]"
                />
                Assessment is Open (honors optional schedule window above)
              </label>

              <label className="flex items-center gap-2.5 text-sm text-[#161614] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sShowResults}
                  onChange={(e) => setSShowResults(e.target.checked)}
                  className="h-4 w-4 accent-[#143D30]"
                />
                Show score to students after submitting
              </label>

              <label className="flex items-center gap-2.5 text-sm text-[#161614] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sShowReview}
                  onChange={(e) => setSShowReview(e.target.checked)}
                  className="h-4 w-4 accent-[#143D30]"
                />
                Allow students to review their MCQ answers after submitting
              </label>
            </div>

            {settingsMsg && (
              <p
                className={`text-xs border-l-2 px-3 py-2 ${
                  settingsMsg.startsWith("Error:")
                    ? "border-[#B42318] bg-[#FEF0EE] text-[#912018]"
                    : "border-[#1F6E4A] bg-[#EBF5EF] text-[#1F6E4A]"
                }`}
              >
                {settingsMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 bg-[#143D30] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? "Saving..." : "Save Settings"}
            </button>
          </form>
        )}
      </main>

      {/* Pull from Question Bank Modal */}
      {showBankModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6 my-8 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-medium text-[#161614]">
                Pull from Question Bank
              </h2>
              <Link
                href="/admin/bank"
                className="text-xs font-semibold text-[#143D30] hover:underline"
              >
                Open Bank →
              </Link>
            </div>

            {bankQuestions.length === 0 ? (
              <div className="border border-dashed border-[#D8D2C7] bg-[#FAF9F6] p-6 text-center text-sm text-[#5E5B55]">
                Your Question Bank is empty.{" "}
                <Link
                  href="/admin/bank"
                  className="font-semibold text-[#143D30] underline"
                >
                  Add questions to the Question Bank
                </Link>{" "}
                first.
              </div>
            ) : (
              <>
                <div className="flex gap-2 border-b border-[#EFECE6] pb-3">
                  <button
                    type="button"
                    onClick={() => setBankMode("auto")}
                    className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                      bankMode === "auto"
                        ? "bg-[#143D30] text-white border-[#143D30]"
                        : "bg-white text-[#5E5B55] border-[#D8D2C7]"
                    }`}
                  >
                    Auto-Pull by Topic &amp; Difficulty
                  </button>
                  <button
                    type="button"
                    onClick={() => setBankMode("manual")}
                    className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                      bankMode === "manual"
                        ? "bg-[#143D30] text-white border-[#143D30]"
                        : "bg-white text-[#5E5B55] border-[#D8D2C7]"
                    }`}
                  >
                    Pick Manually ({bankQuestions.length})
                  </button>
                </div>

                {/* Shared Filter Controls */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                      Course
                    </label>
                    <select
                      value={bankCourseFilter}
                      onChange={(e) => {
                        setBankCourseFilter(e.target.value);
                        setBankTopicFilter("ALL");
                      }}
                      className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-2.5 py-2 text-xs"
                    >
                      <option value="ALL">All Courses</option>
                      {bankCourses.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                      Topic
                    </label>
                    <select
                      value={bankTopicFilter}
                      onChange={(e) => setBankTopicFilter(e.target.value)}
                      className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-2.5 py-2 text-xs"
                    >
                      <option value="ALL">All Topics</option>
                      {Array.from(
                        new Set(
                          bankQuestions
                            .filter(
                              (q) =>
                                bankCourseFilter === "ALL" ||
                                q.course === bankCourseFilter
                            )
                            .map((q) => q.topic)
                        )
                      )
                        .sort()
                        .map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                      Difficulty
                    </label>
                    <select
                      value={bankDiffFilter}
                      onChange={(e) => setBankDiffFilter(e.target.value)}
                      className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-2.5 py-2 text-xs"
                    >
                      <option value="all">All Difficulties</option>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                      Type
                    </label>
                    <select
                      value={bankTypeFilter}
                      onChange={(e) => setBankTypeFilter(e.target.value)}
                      className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-2.5 py-2 text-xs"
                    >
                      <option value="all">MCQ &amp; Code</option>
                      <option value="mcq">MCQ only</option>
                      <option value="code">Code only</option>
                    </select>
                  </div>
                </div>

                {(() => {
                  const matching = bankQuestions.filter((bq) => {
                    if (
                      bankCourseFilter !== "ALL" &&
                      bq.course !== bankCourseFilter
                    )
                      return false;
                    if (
                      bankTopicFilter !== "ALL" &&
                      bq.topic !== bankTopicFilter
                    )
                      return false;
                    if (
                      bankDiffFilter !== "all" &&
                      bq.difficulty !== bankDiffFilter
                    )
                      return false;
                    if (bankTypeFilter !== "all" && bq.type !== bankTypeFilter)
                      return false;
                    return true;
                  });

                  if (bankMode === "auto") {
                    return (
                      <div className="bg-[#FAF9F6] border border-[#E4DFD6] p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs text-[#5E5B55]">
                          <span>Matching questions in bank:</span>
                          <span className="font-mono font-bold text-[#143D30]">
                            {matching.length} available
                          </span>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                            How many random questions to pull?
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={Math.max(1, matching.length)}
                            value={bankPullCount}
                            onChange={(e) =>
                              setBankPullCount(Number(e.target.value))
                            }
                            className="w-32 border border-[#D8D2C7] bg-white px-3 py-2 text-sm font-mono"
                          />
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div>
                      <div className="flex items-center justify-between mb-2 text-xs">
                        <span className="font-semibold text-[#161614]">
                          {selectedBankIds.length} selected ({matching.length}{" "}
                          shown)
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedBankIds(matching.map((q) => q.id))
                            }
                            className="text-[#143D30] font-semibold hover:underline cursor-pointer"
                          >
                            Select shown
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBankIds([])}
                            className="text-[#5E5B55] hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="max-h-64 overflow-y-auto border border-[#D8D2C7] divide-y divide-[#EFECE6]">
                        {matching.map((bq) => {
                          const checked = selectedBankIds.includes(bq.id);
                          return (
                            <label
                              key={bq.id}
                              className="flex items-start gap-3 px-3.5 py-2.5 text-xs hover:bg-[#FAF9F6] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedBankIds((prev) => [
                                      ...prev,
                                      bq.id,
                                    ]);
                                  } else {
                                    setSelectedBankIds((prev) =>
                                      prev.filter((id) => id !== bq.id)
                                    );
                                  }
                                }}
                                className="mt-0.5 h-4 w-4 accent-[#143D30]"
                              />
                              <div className="min-w-0 flex-1">
                                <span className="font-semibold text-[#143D30] mr-1.5">
                                  [{bq.course} / {bq.topic} · {bq.difficulty}]
                                </span>
                                <span className="text-[#161614] line-clamp-2">
                                  {bq.prompt}
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {bankModalError && (
              <p className="border-l-2 border-[#B42318] bg-[#FEF0EE] px-3 py-2 text-xs text-[#912018]">
                {bankModalError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBankModal(false)}
                className="border border-[#D8D2C7] px-4 py-2 text-sm font-medium text-[#161614] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  pullingFromBank ||
                  bankQuestions.length === 0 ||
                  (bankMode === "manual" && selectedBankIds.length === 0)
                }
                onClick={handleConfirmPullFromBank}
                className="bg-[#143D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
              >
                {pullingFromBank
                  ? "Pulling..."
                  : bankMode === "auto"
                    ? `Pull ${bankPullCount} Random Questions`
                    : `Import ${selectedBankIds.length || ""} Selected`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Questions from Another Test Modal */}
      {showCopyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6 my-8 space-y-4">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              Import Questions from Another Test
            </h2>

            {otherQuizzes.length === 0 ? (
              <p className="text-sm text-[#5E5B55]">
                No other tests with questions were found.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Source Assessment
                  </label>
                  <select
                    value={copySourceQuizId}
                    onChange={(e) => handleSelectCopySource(e.target.value)}
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm"
                  >
                    <option value="">Select a test...</option>
                    {otherQuizzes.map((oq) => (
                      <option key={oq.id} value={oq.id}>
                        {oq.title} ({oq.question_count} questions)
                      </option>
                    ))}
                  </select>
                </div>

                {loadingCopySource ? (
                  <p className="text-xs text-[#5E5B55]">Loading questions...</p>
                ) : copySourceQuestions.length > 0 ? (
                  <div>
                    <div className="flex items-center justify-between mb-2 text-xs">
                      <span className="font-semibold text-[#161614]">
                        {selectedCopyQIds.length} of{" "}
                        {copySourceQuestions.length} selected
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCopyQIds(
                              copySourceQuestions.map((q) => q.id)
                            )
                          }
                          className="text-[#143D30] font-semibold hover:underline cursor-pointer"
                        >
                          Select all
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedCopyQIds([])}
                          className="text-[#5E5B55] hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="max-h-72 overflow-y-auto border border-[#D8D2C7] divide-y divide-[#EFECE6]">
                      {copySourceQuestions.map((sq, idx) => {
                        const checked = selectedCopyQIds.includes(sq.id);
                        return (
                          <label
                            key={sq.id}
                            className="flex items-start gap-3 px-3.5 py-2.5 text-xs hover:bg-[#FAF9F6] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedCopyQIds((prev) => [
                                    ...prev,
                                    sq.id,
                                  ]);
                                } else {
                                  setSelectedCopyQIds((prev) =>
                                    prev.filter((id) => id !== sq.id)
                                  );
                                }
                              }}
                              className="mt-0.5 h-4 w-4 accent-[#143D30]"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="font-mono font-bold text-[#5E5B55] mr-1.5">
                                Q{idx + 1} · {sq.type.toUpperCase()} ({sq.points}
                                pt)
                              </span>
                              <span className="text-[#161614] line-clamp-2">
                                {sq.prompt}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="border border-[#D8D2C7] px-4 py-2 text-sm font-medium text-[#161614] hover:border-[#161614] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedCopyQIds.length === 0 || copyingQuestions}
                onClick={handleConfirmCopyQuestions}
                className="bg-[#143D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
              >
                {copyingQuestions
                  ? "Copying..."
                  : `Copy ${selectedCopyQIds.length || ""} Questions`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Attempt Confirmation Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/50 p-4">
          <div className="w-full max-w-md bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#B42318] p-6">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              Reset Student Attempt?
            </h2>
            <p className="mt-2 text-sm text-[#5E5B55] leading-relaxed">
              This permanently deletes the current answers and score for{" "}
              <span className="font-semibold text-[#161614]">
                {resetTarget.student_name}
              </span>{" "}
              (<span className="font-mono">{resetTarget.student_id}</span>) so
              they can start fresh.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="border border-[#D8D2C7] px-4 py-2 text-sm font-medium text-[#161614] hover:border-[#161614] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmResetAttempt}
                className="bg-[#B42318] px-4 py-2 text-sm font-semibold text-white hover:bg-[#912018] disabled:opacity-50 cursor-pointer"
              >
                {resetting ? "Resetting..." : "Yes, Reset Attempt"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Question Modal */}
      {showQForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6 my-8">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              {editingQId ? "Edit Question" : "Add Question"}
            </h2>
            <form onSubmit={handleSaveQuestion} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Type
                  </label>
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value as QuestionType)}
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm"
                  >
                    <option value="mcq">Multiple Choice (MCQ)</option>
                    <option value="code">Code (Python - Manual Mark)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Points
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={qPoints}
                    onChange={(e) => setQPoints(Number(e.target.value))}
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Prompt
                </label>
                <textarea
                  rows={3}
                  required
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder={
                    qType === "code"
                      ? "Write a Python one-liner to print the sum of numbers from 1 to 10."
                      : "What is the output of print(2 ** 3)?"
                  }
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
              </div>

              {qType === "mcq" && (
                <div className="space-y-2.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                    Options (select correct answer)
                  </label>
                  {qOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="correct-option"
                        checked={opt.is_correct}
                        onChange={() =>
                          setQOptions((prev) =>
                            prev.map((o, i) => ({
                              ...o,
                              is_correct: i === idx,
                            }))
                          )
                        }
                        className="h-4 w-4 accent-[#143D30] cursor-pointer"
                      />
                      <span className="font-mono text-xs font-bold text-[#5E5B55] w-4">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <input
                        type="text"
                        required
                        value={opt.text}
                        onChange={(e) =>
                          setQOptions((prev) =>
                            prev.map((o, i) =>
                              i === idx ? { ...o, text: e.target.value } : o
                            )
                          )
                        }
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        className="flex-1 border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-1.5 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}

              {qFormError && (
                <p className="border-l-2 border-[#B42318] bg-[#FEF0EE] px-3 py-2 text-xs text-[#912018]">
                  {qFormError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQForm(false)}
                  className="border border-[#D8D2C7] px-4 py-2 text-sm font-medium text-[#161614] hover:border-[#161614] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQ}
                  className="bg-[#143D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
                >
                  {savingQ ? "Saving..." : "Save Question"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
