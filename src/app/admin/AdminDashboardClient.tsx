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
  Clock,
  HelpCircle,
  Users,
  ExternalLink,
  KeyRound,
  UserCheck,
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
  const [directoryStudents, setDirectoryStudents] = useState<StudentRecord[]>([]);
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

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="flex items-center gap-2 font-semibold text-slate-900 text-lg"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white text-sm font-bold">
                CBT
              </span>
              <span>Admin Dashboard</span>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/admin/students"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Users className="h-4 w-4 text-indigo-600" />
              Students ({directoryStudents.length})
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-indigo-600"
            >
              Student View
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Your Tests</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Create, open/close, edit, duplicate, or view results for each
              test.
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create New Test
          </button>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Loading tests...
          </div>
        ) : quizzes.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <h2 className="text-lg font-semibold text-slate-800">
              No tests yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Create your first test (e.g. Python Programming Test 1) to start
              adding questions.
            </p>
            <button
              onClick={() => setShowCreate(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Test
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {quizzes.map((quiz) => (
              <div
                key={quiz.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/admin/tests/${quiz.id}`}
                      className="text-lg font-semibold text-slate-900 hover:text-indigo-600 truncate"
                    >
                      {quiz.title}
                    </Link>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                        quiz.status === "open"
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                          : "bg-slate-100 text-slate-600 ring-slate-500/20"
                      }`}
                    >
                      {quiz.status === "open" ? "Open" : "Closed"}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {quiz.duration_minutes} min
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <HelpCircle className="h-3.5 w-3.5" />
                      {quiz.question_count} questions
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {quiz.submission_count} submissions
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="h-3.5 w-3.5" />
                      {quiz.assigned_student_count} assigned
                    </span>
                    {quiz.access_password && (
                      <span className="inline-flex items-center gap-1 font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                        <KeyRound className="h-3 w-3 text-slate-500" />
                        {quiz.access_password}
                      </span>
                    )}
                    <button
                      onClick={() => handleCopyLink(quiz)}
                      className="inline-flex items-center gap-1 font-mono text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      title="Copy direct student link"
                    >
                      {copiedId === quiz.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          /t/{quiz.slug}
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleToggleStatus(quiz)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                      quiz.status === "open"
                        ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    }`}
                  >
                    {quiz.status === "open" ? "Close Test" : "Open Test"}
                  </button>

                  <Link
                    href={`/admin/tests/${quiz.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Link>

                  <Link
                    href={`/admin/tests/${quiz.id}?tab=results`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Results
                  </Link>

                  <button
                    onClick={() => handleDuplicate(quiz)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    title="Duplicate test"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                    Duplicate
                  </button>

                  <button
                    onClick={() => setDeleteTarget(quiz)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Delete test"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create Test Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Create New Test
            </h2>
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Test Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (!slugTouched) setSlug(toSlug(e.target.value));
                  }}
                  placeholder="e.g. Python Programming Test 1"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(toSlug(e.target.value));
                    }}
                    placeholder="python-test-1"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                  value={accessPassword}
                  onChange={(e) => setAccessPassword(e.target.value)}
                  placeholder="e.g. PY2026"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Students must enter this password along with their Student ID to access the test.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-700">
                    Assigned Students ({selectedStudentIds.length} selected)
                  </label>
                  {directoryStudents.length > 0 && (
                    <div className="flex items-center gap-2 text-xs">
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
                    </div>
                  )}
                </div>

                {directoryStudents.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-600">
                    No students in your directory yet.{" "}
                    <Link
                      href="/admin/students"
                      className="font-semibold text-indigo-600 hover:underline"
                    >
                      Add students in Student Directory
                    </Link>{" "}
                    or assign them later in Test Settings.
                  </div>
                ) : (
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-300 divide-y divide-slate-100">
                    {directoryStudents.map((stu) => {
                      const checked = selectedStudentIds.includes(stu.student_id);
                      return (
                        <label
                          key={stu.id}
                          className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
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
                          <span className="font-mono text-slate-500">
                            {stu.student_id}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Instructions for Students
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showResults}
                  onChange={(e) => setShowResults(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Show score to students immediately after submission
              </label>

              {createError && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {createError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Delete Test?</h2>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900">
                {deleteTarget.title}
              </span>
              ? This will permanently delete all its questions, options, and{" "}
              {deleteTarget.submission_count} student submissions.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? "Deleting..." : "Yes, Delete Test"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
