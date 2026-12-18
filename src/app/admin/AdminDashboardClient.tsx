"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  LogOut,
  Copy,
  Check,
  Edit3,
  CopyPlus,
  Trash2,
  BarChart3,
  ExternalLink,
  KeyRound,
  Users,
  Library,
} from "lucide-react";
import type { QuizSummary, StudentRecord } from "@/lib/types";

function toSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export default function AdminDashboardClient() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [directoryStudents, setDirectoryStudents] = useState<StudentRecord[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create modal state
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [accessPassword, setAccessPassword] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [instructions, setInstructions] = useState(
    "Read each question carefully. Your answers are saved automatically. Do not close the browser until you submit."
  );
  const [showResults, setShowResults] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [questionLimit, setQuestionLimit] = useState("");
  const [passPercentage, setPassPercentage] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<QuizSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadQuizzes = useCallback(async () => {
    try {
      const [res, stuRes] = await Promise.all([
        fetch("/api/admin/quizzes", { cache: "no-store" }),
        fetch("/api/admin/students", { cache: "no-store" }),
      ]);
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load tests.");
      setError("");
      setQuizzes(data.quizzes ?? []);
      if (stuRes.ok) {
        const stuData = await stuRes.json();
        setDirectoryStudents(stuData.students ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tests.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadQuizzes();
    }, 0);
    return () => clearTimeout(id);
  }, [loadQuizzes]);

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.refresh();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError("");
    setCreating(true);
    try {
      const res = await fetch("/api/admin/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          slug: slug || toSlug(title),
          duration_minutes: Number(durationMinutes),
          access_password: accessPassword,
          assigned_student_ids: selectedStudentIds,
          instructions,
          show_results: showResults,
          show_review: showReview,
          opens_at: opensAt ? new Date(opensAt).toISOString() : null,
          closes_at: closesAt ? new Date(closesAt).toISOString() : null,
          question_limit: questionLimit ? Number(questionLimit) : null,
          pass_percentage: passPercentage !== "" ? Number(passPercentage) : null,
          notice,
          status: "closed",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "Failed to create test.");
        setCreating(false);
        return;
      }
      setShowCreate(false);
      setTitle("");
      setSlug("");
      setSlugTouched(false);
      setDurationMinutes(30);
      setAccessPassword("");
      setSelectedStudentIds([]);
      setShowResults(false);
      setShowReview(false);
      setOpensAt("");
      setClosesAt("");
      setQuestionLimit("");
      setPassPercentage("");
      setNotice("");
      setCreating(false);
      router.push(`/admin/tests/${data.quiz.id}`);
    } catch {
      setCreateError("Network error.");
      setCreating(false);
    }
  }

  async function handleToggleStatus(quiz: QuizSummary) {
    const nextStatus = quiz.status === "open" ? "closed" : "open";
    const res = await fetch(`/api/admin/quizzes/${quiz.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setQuizzes((prev) =>
        prev.map((q) => (q.id === quiz.id ? { ...q, status: nextStatus } : q))
      );
    }
  }

  async function handleDuplicate(quiz: QuizSummary) {
    const res = await fetch(`/api/admin/quizzes/${quiz.id}/duplicate`, {
      method: "POST",
    });
    if (res.ok) {
      await loadQuizzes();
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await fetch(`/api/admin/quizzes/${deleteTarget.id}`, {
      method: "DELETE",
    });
    setDeleting(false);
    if (res.ok) {
      setQuizzes((prev) => prev.filter((q) => q.id !== deleteTarget.id));
      setDeleteTarget(null);
    }
  }

  function handleCopyLink(quiz: QuizSummary) {
    const url = `${window.location.origin}/t/${quiz.slug}`;
    navigator.clipboard.writeText(url);
    setCopiedId(quiz.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const openCount = quizzes.filter((q) => q.status === "open").length;
  const totalSubmissions = quizzes.reduce(
    (sum, q) => sum + (q.submission_count || 0),
    0
  );
  const directoryCohorts = Array.from(
    new Set(
      directoryStudents.map((s) => (s.cohort ?? "").trim()).filter(Boolean)
    )
  ).sort();

  function selectCohortInModal(cohortName: string) {
    const ids = directoryStudents
      .filter((s) => (s.cohort ?? "").trim() === cohortName)
      .map((s) => s.student_id);
    setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...ids])));
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF]">
      <header className="bg-white border-b border-[#E4DFD6] sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <Link
              href="/admin"
              className="font-serif text-2xl font-semibold tracking-tight text-[#161614] flex items-baseline gap-0.5"
            >
              <span>ExamDesk</span>
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#143D30]" />
            </Link>
            <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5E5B55] border-l border-[#E4DFD6] pl-3">
              Instructor
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/admin/bank"
              className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] transition-colors"
            >
              <Library className="h-3.5 w-3.5 text-[#143D30]" />
              Question Bank
            </Link>
            <Link
              href="/admin/students"
              className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] transition-colors"
            >
              <Users className="h-3.5 w-3.5 text-[#143D30]" />
              Students ({directoryStudents.length})
            </Link>
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#5E5B55] hover:text-[#161614]"
            >
              Portal
              <ExternalLink className="h-3 w-3" />
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#5E5B55] hover:text-[#161614] hover:border-[#161614] transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* Top Heading + Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E4DFD6]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#143D30]">
              Overview
            </p>
            <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-medium text-[#161614]">
              Assessments
            </h1>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-2 bg-[#143D30] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D2B22] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Assessment
          </button>
        </div>

        {/* Summary Ledger Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 bg-white border-x border-b border-[#E4DFD6] divide-y sm:divide-y-0 divide-x divide-[#E4DFD6] mb-8">
          <div className="p-4 sm:p-5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
              Total Tests
            </div>
            <div className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#161614] tabular-nums">
              {quizzes.length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
              Open Now
            </div>
            <div className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#1F6E4A] tabular-nums">
              {openCount}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
              Submissions
            </div>
            <div className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#161614] tabular-nums">
              {totalSubmissions}
            </div>
          </div>
          <Link
            href="/admin/students"
            className="p-4 sm:p-5 hover:bg-[#FAF9F6] transition-colors block"
          >
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
              Students →
            </div>
            <div className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#143D30] tabular-nums">
              {directoryStudents.length}
            </div>
          </Link>
        </div>

        {error && (
          <div className="mb-6 border-l-2 border-[#B42318] bg-[#FEF0EE] p-4 text-sm text-[#912018]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-[#E4DFD6] p-12 text-center text-sm text-[#5E5B55]">
            Loading assessments...
          </div>
        ) : quizzes.length === 0 ? (
          <div className="bg-white border border-[#E4DFD6] p-12 text-center">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              No assessments created yet
            </h2>
            <p className="mt-1.5 text-sm text-[#5E5B55]">
              Create your first assessment to add questions, assign students,
              and set a test password.
            </p>
            <button
              onClick={() => setShowCreate(true)}
              className="mt-5 inline-flex items-center gap-2 bg-[#143D30] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D2B22] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create First Assessment
            </button>
          </div>
        ) : (
          <div className="bg-white border border-[#E4DFD6] divide-y divide-[#E4DFD6]">
            {quizzes.map((quiz) => (
              <div
                key={quiz.id}
                className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-[#FAF9F6]/60 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/admin/tests/${quiz.id}`}
                      className="font-serif text-xl sm:text-2xl font-medium text-[#161614] hover:text-[#143D30] truncate"
                    >
                      {quiz.title}
                    </Link>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] border ${
                        quiz.status === "open"
                          ? "bg-[#EBF5EF] text-[#1F6E4A] border-[#C6E4D2]"
                          : "bg-[#F4F2EC] text-[#5E5B55] border-[#E4DFD6]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          quiz.status === "open"
                            ? "bg-[#1F6E4A]"
                            : "bg-[#9E998E]"
                        }`}
                      />
                      {quiz.status === "open" ? "Open" : "Closed"}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#5E5B55]">
                    <span className="font-mono">{quiz.duration_minutes}m</span>
                    <span className="text-[#D8D2C7]">/</span>
                    <span>{quiz.question_count} questions</span>
                    <span className="text-[#D8D2C7]">/</span>
                    <span>{quiz.submission_count} submissions</span>
                    <span className="text-[#D8D2C7]">/</span>
                    <span>{quiz.assigned_student_count} assigned</span>
                    {quiz.access_password && (
                      <>
                        <span className="text-[#D8D2C7]">/</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[#161614] bg-[#F4F2EC] border border-[#E4DFD6] px-1.5 py-0.5">
                          <KeyRound className="h-3 w-3 text-[#5E5B55]" />
                          {quiz.access_password}
                        </span>
                      </>
                    )}
                    <span className="text-[#D8D2C7]">/</span>
                    <button
                      onClick={() => handleCopyLink(quiz)}
                      className="inline-flex items-center gap-1 font-mono text-[#143D30] hover:underline underline-offset-4 cursor-pointer"
                      title="Copy direct student link"
                    >
                      {copiedId === quiz.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#1F6E4A]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          /t/{quiz.slug}
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleToggleStatus(quiz)}
                    className={`px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                      quiz.status === "open"
                        ? "border-[#E3B868] bg-[#FEF6E6] text-[#A15C07] hover:bg-[#FDEBC8]"
                        : "border-[#C6E4D2] bg-[#EBF5EF] text-[#1F6E4A] hover:bg-[#D9EFE2]"
                    }`}
                  >
                    {quiz.status === "open" ? "Close" : "Open"}
                  </button>

                  <Link
                    href={`/admin/tests/${quiz.id}`}
                    className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] transition-colors"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Link>

                  <Link
                    href={`/admin/tests/${quiz.id}?tab=results`}
                    className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] transition-colors"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Results
                  </Link>

                  <button
                    onClick={() => handleDuplicate(quiz)}
                    className="inline-flex items-center gap-1 border border-[#D8D2C7] bg-white p-1.5 text-[#5E5B55] hover:text-[#161614] hover:border-[#161614] transition-colors cursor-pointer"
                    title="Duplicate assessment"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                  </button>

                  <button
                    onClick={() => setDeleteTarget(quiz)}
                    className="inline-flex items-center gap-1 border border-[#F0CBC6] bg-white p-1.5 text-[#B42318] hover:bg-[#FEF0EE] transition-colors cursor-pointer"
                    title="Delete assessment"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create Test Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/50 p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6 my-8">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              Create New Assessment
            </h2>
            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (!slugTouched) setSlug(toSlug(e.target.value));
                  }}
                  placeholder="Python Programming Test 1"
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
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(toSlug(e.target.value));
                    }}
                    placeholder="python-test-1"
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
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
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
                  value={accessPassword}
                  onChange={(e) => setAccessPassword(e.target.value)}
                  placeholder="PY2026"
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                    Assigned Students ({selectedStudentIds.length})
                  </label>
                  {directoryStudents.length > 0 && (
                    <div className="flex items-center gap-3 text-xs">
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
                    </div>
                  )}
                </div>

                  {directoryCohorts.length > 0 && (
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#5E5B55]">
                        Add cohort:
                      </span>
                      {directoryCohorts.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => selectCohortInModal(c)}
                          className="border border-[#C6E4D2] bg-[#EBF5EF] px-2 py-0.5 text-[11px] font-semibold text-[#143D30] hover:bg-[#D9EFE2] cursor-pointer"
                        >
                          + {c}
                        </button>
                      ))}
                    </div>
                  )}

                  {directoryStudents.length === 0 ? (
                  <div className="border border-dashed border-[#D8D2C7] bg-[#FAF9F6] p-3 text-xs text-[#5E5B55]">
                    No students in your directory yet.{" "}
                    <Link
                      href="/admin/students"
                      className="font-semibold text-[#143D30] underline"
                    >
                      Add students
                    </Link>{" "}
                    or assign them later in Test Settings.
                  </div>
                ) : (
                  <div className="max-h-40 overflow-y-auto border border-[#D8D2C7] divide-y divide-[#EFECE6]">
                    {directoryStudents.map((stu) => {
                      const checked = selectedStudentIds.includes(
                        stu.student_id
                      );
                      return (
                        <label
                          key={stu.id}
                          className="flex items-center justify-between px-3 py-2 text-xs hover:bg-[#FAF9F6] cursor-pointer"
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
                          <span className="font-mono text-[#5E5B55]">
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
                    value={questionLimit}
                    onChange={(e) => setQuestionLimit(e.target.value)}
                    placeholder="Blank = serve all"
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Pass Mark % (optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={passPercentage}
                    onChange={(e) => setPassPercentage(e.target.value)}
                    placeholder="e.g. 50 or 60"
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Test-Day Notice (optional)
                </label>
                <input
                  type="text"
                  value={notice}
                  onChange={(e) => setNotice(e.target.value)}
                  placeholder="e.g. Assume Python 3.12"
                  className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                  Instructions
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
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
                    value={opensAt}
                    onChange={(e) => setOpensAt(e.target.value)}
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-xs font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Closes At (optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={closesAt}
                    onChange={(e) => setClosesAt(e.target.value)}
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-xs font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2.5 text-sm text-[#161614] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showResults}
                    onChange={(e) => setShowResults(e.target.checked)}
                    className="h-4 w-4 accent-[#143D30]"
                  />
                  Show score to students immediately after submission
                </label>

                <label className="flex items-center gap-2.5 text-sm text-[#161614] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showReview}
                    onChange={(e) => setShowReview(e.target.checked)}
                    className="h-4 w-4 accent-[#143D30]"
                  />
                  Allow students to review their MCQ answers after submitting
                </label>
              </div>

              {createError && (
                <p className="border-l-2 border-[#B42318] bg-[#FEF0EE] px-3 py-2 text-xs text-[#912018]">
                  {createError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="border border-[#D8D2C7] px-4 py-2 text-sm font-medium text-[#161614] hover:border-[#161614] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="bg-[#143D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
                >
                  {creating ? "Creating..." : "Create & Add Questions"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/50 p-4">
          <div className="w-full max-w-md bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#B42318] p-6">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              Delete Assessment?
            </h2>
            <p className="mt-2 text-sm text-[#5E5B55] leading-relaxed">
              This will permanently delete{" "}
              <span className="font-semibold text-[#161614]">
                {deleteTarget.title}
              </span>
              , all its questions, and {deleteTarget.submission_count} student
              submissions.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="border border-[#D8D2C7] px-4 py-2 text-sm font-medium text-[#161614] hover:border-[#161614] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="bg-[#B42318] px-4 py-2 text-sm font-semibold text-white hover:bg-[#912018] disabled:opacity-50 cursor-pointer"
              >
                {deleting ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
