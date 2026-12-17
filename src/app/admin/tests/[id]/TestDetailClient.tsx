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
  FileSpreadsheet,
  Save,
  Code2,
  ListChecks,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Clock,
  XCircle,
  RefreshCw,
} from "lucide-react";
import type {
  Quiz,
  Question,
  ExcelImportRow,
  QuestionType,
  StudentRecord,
} from "@/lib/types";
import { parseQuestionsExcel } from "@/lib/excel";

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
  const [directoryStudents, setDirectoryStudents] = useState<StudentRecord[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [sInstructions, setSInstructions] = useState("");
  const [sStatus, setSStatus] = useState<"open" | "closed">("closed");
  const [sShowResults, setSShowResults] = useState(false);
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

  // Results state
  const [results, setResults] = useState<ResultAttempt[]>([]);
  const [mcqQuestions, setMcqQuestions] = useState<McqQuestionMeta[]>([]);
  const [codeQuestions, setCodeQuestions] = useState<CodeQuestionMeta[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [resultsServerNow, setResultsServerNow] = useState<string>("");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [expandedAttemptIds, setExpandedAttemptIds] = useState<string[]>([]);
  const [resetTarget, setResetTarget] = useState<ResultAttempt | null>(null);
  const [resetting, setResetting] = useState(false);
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

  function formatRemainingForAttempt(startedAt: string, durationMin: number) {
    if (!resultsServerNow) return "--";
    const nowMs = new Date(resultsServerNow).getTime();
    const endMs = new Date(startedAt).getTime() + durationMin * 60_000;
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
      setImportMsg("Error: Could not read this file. Please upload a valid .xlsx file.");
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
    setImportMsg(`Successfully imported ${data.importedCount} questions.`);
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
      <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
        Loading test...
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <p className="text-red-600 font-medium">{error || "Test not found."}</p>
        <Link
          href="/admin"
          className="mt-4 text-sm text-indigo-600 hover:underline"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const invalidImportRows =
    importRows?.filter((r) => r.errors.length > 0).length ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900 shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              All Tests
            </Link>
            <span className="text-slate-300">/</span>
            <h1 className="font-bold text-slate-900 truncate">{quiz.title}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Link (/t/{quiz.slug})
                </>
              )}
            </button>

            <button
              onClick={handleToggleOpen}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                quiz.status === "open"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {quiz.status === "open"
                ? "Status: Open (Click to Close)"
                : "Status: Closed (Click to Open)"}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-6 border-t border-slate-100">
          {(
            [
              { id: "questions", label: `Questions (${questions.length})` },
              { id: "results", label: "Results & Grading" },
              { id: "settings", label: "Test Settings" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-600 hover:text-slate-900"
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
            {/* Action bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => openAddQuestion("mcq")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Add MCQ Question
                </button>
                <button
                  onClick={() => openAddQuestion("code")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                >
                  <Code2 className="h-4 w-4" />
                  Add Code Question
                </button>
              </div>
            </div>

            {/* Excel Bulk Import Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <FileSpreadsheet className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <h2 className="font-semibold text-slate-900 text-sm">
                      Bulk Import Questions from Excel (.xlsx)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Columns:{" "}
                      <code className="font-mono bg-slate-100 px-1 rounded">
                        question, option_a, option_b, option_c, option_d, correct
                      </code>{" "}
                      plus optional{" "}
                      <code className="font-mono bg-slate-100 px-1 rounded">
                        type (mcq/code), points
                      </code>
                      .
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/api/admin/template"
                    download="cbt-questions-template.xlsx"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Template
                  </a>
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    Choose .xlsx File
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
                  className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ${
                    importMsg.startsWith("Error:")
                      ? "bg-red-50 text-red-700 border border-red-200"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {importMsg}
                </div>
              )}

              {importRows && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="text-sm font-medium text-slate-800">
                      Preview: {importRows.length} rows parsed{" "}
                      {invalidImportRows > 0 ? (
                        <span className="text-red-600">
                          ({invalidImportRows} with errors — fix in Excel and
                          re-upload)
                        </span>
                      ) : (
                        <span className="text-emerald-600">
                          (All rows valid!)
                        </span>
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
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={invalidImportRows > 0 || importing}
                        onClick={handleConfirmImport}
                        className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                      >
                        {importing
                          ? "Importing..."
                          : `Save ${importRows.length} Questions`}
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">Row</th>
                          <th className="px-3 py-2">Type / Pts</th>
                          <th className="px-3 py-2">Question</th>
                          <th className="px-3 py-2">A / B / C / D</th>
                          <th className="px-3 py-2">Correct</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importRows.map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={
                              row.errors.length > 0 ? "bg-red-50/60" : ""
                            }
                          >
                            <td className="px-3 py-2 font-mono">
                              {row.rowNumber}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                  row.type === "code"
                                    ? "bg-purple-50 text-purple-700"
                                    : "bg-indigo-50 text-indigo-700"
                                }`}
                              >
                                {row.type.toUpperCase()} · {row.points}pt
                              </span>
                            </td>
                            <td className="px-3 py-2 max-w-xs truncate">
                              {row.question || (
                                <span className="text-red-500 italic">
                                  empty
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              {row.type === "code" ? (
                                <span className="italic text-slate-400">
                                  Manual code response
                                </span>
                              ) : (
                                <>
                                  <span className="font-semibold">A:</span>{" "}
                                  {row.option_a} |{" "}
                                  <span className="font-semibold">B:</span>{" "}
                                  {row.option_b} |{" "}
                                  <span className="font-semibold">C:</span>{" "}
                                  {row.option_c} |{" "}
                                  <span className="font-semibold">D:</span>{" "}
                                  {row.option_d}
                                </>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold">
                              {row.type === "code" ? "—" : row.correct || "-"}
                            </td>
                            <td className="px-3 py-2">
                              {row.errors.length > 0 ? (
                                <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                  {row.errors.join("; ")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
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
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No questions yet. Add questions manually or upload an Excel file
                above.
              </div>
            ) : (
              <div className="space-y-3">
                {questions.map((q, index) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="text-xs font-bold text-slate-400">
                            Q{index + 1}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              q.type === "code"
                                ? "bg-purple-50 text-purple-700"
                                : "bg-indigo-50 text-indigo-700"
                            }`}
                          >
                            {q.type === "code" ? (
                              <>
                                <Code2 className="h-3 w-3" />
                                Code (Manual Mark)
                              </>
                            ) : (
                              <>
                                <ListChecks className="h-3 w-3" />
                                MCQ
                              </>
                            )}
                          </span>
                          <span className="text-xs text-slate-500">
                            {q.points} {q.points === 1 ? "pt" : "pts"}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-900 whitespace-pre-wrap">
                          {q.prompt}
                        </p>

                        {q.type === "mcq" && q.options && (
                          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oi) => (
                              <div
                                key={opt.id}
                                className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                                  opt.is_correct
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-900 font-medium"
                                    : "border-slate-200 bg-slate-50 text-slate-700"
                                }`}
                              >
                                <span>
                                  <span className="font-mono font-bold mr-1.5">
                                    {String.fromCharCode(65 + oi)}.
                                  </span>
                                  {opt.text}
                                </span>
                                {opt.is_correct && (
                                  <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => openEditQuestion(q)}
                          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          title="Edit question"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Delete question"
                        >
                          <Trash2 className="h-4 w-4" />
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
                <h2 className="text-lg font-bold text-slate-900">
                  Student Submissions ({results.length})
                </h2>
                <p className="text-xs text-slate-500">
                  MCQ answers are marked automatically. Enter manual scores for
                  any code questions below.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  Live (10s)
                </label>
                <button
                  onClick={loadResults}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
                <a
                  href={`/api/admin/quizzes/${quizId}/results/export`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="h-4 w-4" />
                  Export to Excel
                </a>
              </div>
            </div>

            {loadingResults ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading results...
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No students have started or submitted this test yet.
              </div>
            ) : (
              <div className="space-y-4">
                {results.map((attempt) => {
                  const ansByQ = new Map(
                    attempt.answers.map((a) => [a.question_id, a])
                  );
                  return (
                    <div
                      key={attempt.id}
                      className="rounded-xl border border-slate-200 bg-white p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <h3 className="font-semibold text-slate-900">
                              {attempt.student_name}
                            </h3>
                            <span className="font-mono text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                              {attempt.student_id}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                attempt.status === "submitted"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              {attempt.status === "submitted"
                                ? "Submitted"
                                : "In Progress"}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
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
                                  <span className="font-semibold text-slate-700">
                                    {attempt.answered_count}/{totalQuestions}{" "}
                                    answered
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                  <Clock className="h-3 w-3" />
                                  {formatRemainingForAttempt(
                                    attempt.started_at,
                                    quiz.duration_minutes
                                  )}
                                </span>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-right">
                          <div>
                            <div className="text-xs text-slate-500">MCQ</div>
                            <div className="font-semibold text-slate-800">
                              {attempt.mcq_score}
                            </div>
                          </div>
                          {codeQuestions.length > 0 && (
                            <div>
                              <div className="text-xs text-slate-500">Code</div>
                              <div className="font-semibold text-slate-800">
                                {attempt.manual_score}
                              </div>
                            </div>
                          )}
                          <div className="pl-3 border-l border-slate-200">
                            <div className="text-xs text-slate-500">Total</div>
                            <div className="text-lg font-bold text-indigo-600">
                              {attempt.total_score} / {attempt.max_score}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                            {mcqQuestions.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleBreakdown(attempt.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                {expandedAttemptIds.includes(attempt.id) ? (
                                  <>
                                    <ChevronUp className="h-3.5 w-3.5" />
                                    Hide MCQs
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="h-3.5 w-3.5" />
                                    Answers
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setResetTarget(attempt)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Reset student's attempt"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Expandable MCQ Answer Breakdown */}
                      {expandedAttemptIds.includes(attempt.id) &&
                        mcqQuestions.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
                            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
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
                                  className={`rounded-lg border p-3 text-xs ${
                                    !picked
                                      ? "border-slate-200 bg-slate-50"
                                      : isRight
                                        ? "border-emerald-200 bg-emerald-50/50"
                                        : "border-red-200 bg-red-50/50"
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="font-medium text-slate-900">
                                      Q{idx + 1}. {mq.prompt}
                                    </p>
                                    {!picked ? (
                                      <span className="text-slate-500 shrink-0">
                                        Unanswered
                                      </span>
                                    ) : isRight ? (
                                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold shrink-0">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Correct (+{mq.points})
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-red-700 font-semibold shrink-0">
                                        <XCircle className="h-3.5 w-3.5" />
                                        Wrong (0)
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                                    <span>
                                      Picked:{" "}
                                      <span className="font-semibold text-slate-800">
                                        {picked ? picked.text : "—"}
                                      </span>
                                    </span>
                                    {!isRight && correct && (
                                      <span>
                                        Correct:{" "}
                                        <span className="font-semibold text-emerald-700">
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

                      {codeQuestions.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Code Answers (Manual Marking)
                          </div>
                          {codeQuestions.map((cq, idx) => {
                            const ans = ansByQ.get(cq.id);
                            const key = `${attempt.id}:${cq.id}`;
                            return (
                              <div
                                key={cq.id}
                                className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                              >
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-medium text-slate-700">
                                    Code Q{idx + 1}: {cq.prompt}
                                  </p>
                                  <pre className="mt-2 rounded bg-slate-900 text-slate-100 p-2.5 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                                    {ans?.code_answer?.trim()
                                      ? ans.code_answer
                                      : "(No answer submitted)"}
                                  </pre>
                                </div>
                                <div className="shrink-0 flex items-center gap-2">
                                  <label className="text-xs text-slate-600">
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
                                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                                  />
                                </div>
                              </div>
                            );
                          })}
                          <div className="flex justify-end">
                            <button
                              onClick={() => handleSaveMarks(attempt.id)}
                              disabled={savingMarksId === attempt.id}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {savingMarksId === attempt.id
                                ? "Saving..."
                                : savedMarksId === attempt.id
                                  ? "Marks Saved!"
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
          </div>
        )}

        {/* SETTINGS TAB */}
        {tab === "settings" && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <h2 className="text-lg font-bold text-slate-900">Test Settings</h2>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Test Title
              </label>
              <input
                type="text"
                required
                value={sTitle}
                onChange={(e) => setSTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  URL Slug
                </label>
                <input
                  type="text"
                  required
                  value={sSlug}
                  onChange={(e) => setSSlug(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Duration (minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={480}
                  required
                  value={sDuration}
                  onChange={(e) => setSDuration(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Test Password
              </label>
              <input
                type="text"
                required
                value={sPassword}
                onChange={(e) => setSPassword(e.target.value)}
                placeholder="e.g. PY2026"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              <p className="mt-1 text-xs text-slate-500">
                Students must enter this password along with their Student ID.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-slate-700">
                  Assigned Students ({selectedStudentIds.length} selected)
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
                        className="text-indigo-600 hover:underline cursor-pointer"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedStudentIds([])}
                        className="text-slate-500 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </>
                  )}
                  <Link
                    href="/admin/students"
                    className="font-medium text-indigo-600 hover:underline"
                  >
                    Manage Directory →
                  </Link>
                </div>
              </div>

              {directoryStudents.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
                  No students in your directory yet.{" "}
                  <Link
                    href="/admin/students"
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    Add students in the Student Directory
                  </Link>{" "}
                  first, then select them here.
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-300 divide-y divide-slate-100">
                  {directoryStudents.map((stu) => {
                    const checked = selectedStudentIds.includes(stu.student_id);
                    return (
                      <label
                        key={stu.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-sm hover:bg-slate-50 cursor-pointer"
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
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          <span className="font-medium text-slate-800">
                            {stu.full_name}
                          </span>
                        </span>
                        <span className="font-mono text-xs text-slate-500">
                          {stu.student_id}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              <p className="mt-1.5 text-xs text-slate-500">
                Only selected students will see and be allowed to start this test.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Instructions
              </label>
              <textarea
                rows={4}
                value={sInstructions}
                onChange={(e) => setSInstructions(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-3 pt-1">
              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sStatus === "open"}
                  onChange={(e) =>
                    setSStatus(e.target.checked ? "open" : "closed")
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Test is Open (students can see and start this test)
              </label>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sShowResults}
                  onChange={(e) => setSShowResults(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Show score to students after submitting
              </label>
            </div>

            {settingsMsg && (
              <p
                className={`text-sm rounded-lg px-3 py-2 ${
                  settingsMsg.startsWith("Error:")
                    ? "bg-red-50 text-red-700 border border-red-200"
                    : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                }`}
              >
                {settingsMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? "Saving..." : "Save Settings"}
            </button>
          </form>
        )}
      </main>

      {/* Reset Attempt Confirmation Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Reset Student Attempt?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to reset the attempt for{" "}
              <span className="font-semibold text-slate-900">
                {resetTarget.student_name}
              </span>{" "}
              (<span className="font-mono">{resetTarget.student_id}</span>)?
              This permanently deletes their current answers and score so they
              can start fresh.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmResetAttempt}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {resetting ? "Resetting..." : "Yes, Reset Attempt"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Question Modal */}
      {showQForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl my-8">
            <h2 className="text-lg font-bold text-slate-900">
              {editingQId ? "Edit Question" : "Add Question"}
            </h2>
            <form onSubmit={handleSaveQuestion} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Question Type
                  </label>
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value as QuestionType)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="mcq">Multiple Choice (MCQ)</option>
                    <option value="code">Code (Python - Manual Mark)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Points
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={qPoints}
                    onChange={(e) => setQPoints(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Question Prompt
                </label>
                <textarea
                  rows={3}
                  required
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder={
                    qType === "code"
                      ? "e.g. Write a Python one-liner to print the sum of numbers from 1 to 10."
                      : "e.g. What is the output of print(2 ** 3)?"
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {qType === "mcq" && (
                <div className="space-y-2.5">
                  <label className="block text-sm font-medium text-slate-700">
                    Options (select the correct answer)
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
                        className="h-4 w-4 text-indigo-600 cursor-pointer"
                        title="Mark as correct option"
                      />
                      <span className="font-mono text-xs font-bold text-slate-500 w-4">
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
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                  ))}
                </div>
              )}

              {qFormError && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {qFormError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQ}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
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
