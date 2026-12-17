"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock, ArrowRight, LogOut } from "lucide-react";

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
      <div className="max-w-md mx-auto">
        <div className="mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#143D30]">
            Candidate Check-In
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#161614]">
            Sign in to your exam
          </h1>
          <p className="mt-2 text-sm text-[#5E5B55] leading-relaxed">
            Enter your Student ID and the test password provided by your
            instructor to view your assigned assessments.
          </p>
        </div>

        <div className="bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6 sm:p-8">
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label
                htmlFor="portal-student-id"
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1.5"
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
                placeholder="PY2026-01"
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3.5 py-2.5 text-base sm:text-sm font-mono uppercase text-[#161614] placeholder:text-[#A39E93] focus:bg-white focus:border-[#143D30] focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="portal-test-password"
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1.5"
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
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3.5 py-2.5 text-base sm:text-sm text-[#161614] placeholder:text-[#A39E93] focus:bg-white focus:border-[#143D30] focus:outline-none transition-colors"
              />
            </div>

            {error && (
              <div className="border-l-2 border-[#B42318] bg-[#FEF0EE] px-3.5 py-2.5 text-sm text-[#912018]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#143D30] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading ? "Verifying..." : "Continue to My Tests"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Candidate Admission Bar */}
      <div className="bg-white border border-[#E4DFD6] border-l-[3px] border-l-[#143D30] px-5 py-4 flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5E5B55]">
            Signed-In Candidate
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#161614]">
              {loggedInStudentName || loggedInStudentId}
            </h1>
            <span className="font-mono text-xs font-semibold text-[#143D30] bg-[#EBF5EF] border border-[#C6E4D2] px-2 py-0.5">
              {loggedInStudentId}
            </span>
          </div>
        </div>
        <button
          onClick={handleSignOut}
          className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#5E5B55] hover:text-[#161614] hover:border-[#161614] transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5E5B55]">
          Assigned Open Assessments ({quizzes.length})
        </h2>
      </div>

      <div className="bg-white border border-[#E4DFD6] divide-y divide-[#E4DFD6]">
        {quizzes.map((quiz) => (
          <Link
            key={quiz.id}
            href={`/t/${quiz.slug}`}
            className="group block p-5 sm:p-6 hover:bg-[#FAF9F6] transition-colors"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#5E5B55]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F6E4A]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#1F6E4A]" />
                    Open
                  </span>
                  <span className="text-[#D8D2C7]">/</span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Clock className="h-3.5 w-3.5" />
                    {quiz.duration_minutes} min
                  </span>
                  <span className="text-[#D8D2C7]">/</span>
                  <span>
                    {quiz.question_count}{" "}
                    {quiz.question_count === 1 ? "question" : "questions"}
                  </span>
                </div>
                <h3 className="mt-2 font-serif text-xl sm:text-2xl font-medium text-[#161614] group-hover:text-[#143D30] transition-colors">
                  {quiz.title}
                </h3>
                {quiz.instructions && (
                  <p className="mt-1.5 text-sm text-[#5E5B55] line-clamp-2 max-w-2xl">
                    {quiz.instructions}
                  </p>
                )}
              </div>

              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#143D30] shrink-0 group-hover:translate-x-0.5 transition-transform">
                Open Paper
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
