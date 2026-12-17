"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock, ArrowRight, KeyRound, LogOut, User } from "lucide-react";

interface AssignedQuiz {
  id: string;
  title: string;
  slug: string;
  instructions: string;
  duration_minutes: number;
  question_count: number;
}

export default function StudentPortalClient() {
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [loggedInStudentId, setLoggedInStudentId] = useState<string | null>(
    null
  );
  const [loggedInStudentName, setLoggedInStudentName] = useState<string | null>(
    null
  );
  const [quizzes, setQuizzes] = useState<AssignedQuiz[]>([]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/student/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not sign in.");
        setLoading(false);
        return;
      }

      try {
        sessionStorage.setItem(
          "cbt_portal_auth",
          JSON.stringify({
            studentId: data.studentId,
            studentName: data.studentName ?? "",
            testPassword: password.trim(),
          })
        );
      } catch {
        // ignore storage errors
      }

      setLoggedInStudentId(data.studentId);
      setLoggedInStudentName(data.studentName ?? null);
      setQuizzes(data.quizzes ?? []);
      setLoading(false);
    } catch {
      setError("Network error. Please check your connection.");
      setLoading(false);
    }
  }

  function handleSignOut() {
    setLoggedInStudentId(null);
    setLoggedInStudentName(null);
    setQuizzes([]);
    setPassword("");
    setError("");
    try {
      sessionStorage.removeItem("cbt_portal_auth");
    } catch {
      // ignore
    }
  }

  if (!loggedInStudentId) {
    return (
      <div className="max-w-md mx-auto mt-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Student Test Login
              </h1>
              <p className="text-xs text-slate-500">
                Enter your Student ID and the test password from your instructor
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="portal-student-id"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Student ID
              </label>
              <input
                id="portal-student-id"
                type="text"
                required
                autoFocus
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g. PY2026-01"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm font-mono uppercase focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="portal-test-password"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Test Password
              </label>
              <input
                id="portal-test-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter test password"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading ? "Checking..." : "View My Assigned Tests"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {loggedInStudentName
              ? `Welcome, ${loggedInStudentName}`
              : "Your Assigned Tests"}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700">
              <User className="h-3.5 w-3.5 text-indigo-600" />
              {loggedInStudentName ? (
                <>
                  <span className="font-semibold text-slate-900">
                    {loggedInStudentName}
                  </span>
                  <span className="text-slate-300">|</span>
                </>
              ) : null}
              <span className="font-mono font-semibold text-indigo-700">
                {loggedInStudentId}
              </span>
            </span>
          </div>
        </div>
        <button
          onClick={handleSignOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {quizzes.map((quiz) => (
          <Link
            key={quiz.id}
            href={`/t/${quiz.slug}`}
            className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  Open
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  {quiz.duration_minutes} min
                </span>
              </div>
              <h2 className="mt-3 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
                {quiz.title}
              </h2>
              {quiz.instructions && (
                <p className="mt-2 text-sm text-slate-600 line-clamp-2">
                  {quiz.instructions}
                </p>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-sm">
              <span className="text-slate-500">
                {quiz.question_count}{" "}
                {quiz.question_count === 1 ? "question" : "questions"}
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                Open Test
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
