"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export default function AdminLogin() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid password.");
        setLoading(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 bg-[#F6F4EF]">
      <div className="w-full max-w-sm">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#5E5B55] hover:text-[#161614] mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to ExamDesk
        </Link>

        <div className="bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-7 sm:p-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#143D30]">
            Instructor Console
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-medium text-[#161614]">
            Admin Sign In
          </h1>
          <p className="mt-1.5 text-xs text-[#5E5B55]">
            Enter the administrator password to manage tests, students, and
            results.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1.5"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoFocus
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3.5 py-2.5 text-base sm:text-sm text-[#161614] focus:bg-white focus:border-[#143D30] focus:outline-none"
                placeholder="Enter admin password"
              />
            </div>

            {error && (
              <p className="border-l-2 border-[#B42318] bg-[#FEF0EE] px-3 py-2 text-xs text-[#912018]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#143D30] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
