"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, Trash2, Edit3, Check, X, Upload, Search } from "lucide-react";
import type { StudentRecord } from "@/lib/types";
import {
  parseStudentsExcel,
  parseStudentsText,
  type ParsedStudentImportRow,
} from "@/lib/excel";

export default function StudentsDirectoryClient() {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Search & cohort filter
  const [searchQuery, setSearchQuery] = useState("");
  const [cohortFilter, setCohortFilter] = useState("ALL");

  // Add form
  const [fullName, setFullName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [cohort, setCohort] = useState("");
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState("");

  // Bulk add state
  const bulkFileRef = useRef<HTMLInputElement | null>(null);
  const [bulkText, setBulkText] = useState("");
  const [bulkPreview, setBulkPreview] = useState<ParsedStudentImportRow[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkMsg, setBulkMsg] = useState("");

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editStudentId, setEditStudentId] = useState("");
  const [editCohort, setEditCohort] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadStudents = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/students", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load students.");
      setError("");
      setStudents(data.students ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load students.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadStudents();
    }, 0);
    return () => clearTimeout(id);
  }, [loadStudents]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setAdding(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          student_id: studentId,
          cohort,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not add student.");
        setAdding(false);
        return;
      }
      setFullName("");
      setStudentId("");
      setAdding(false);
      await loadStudents();
    } catch {
      setFormError("Network error.");
      setAdding(false);
    }
  }

  function handleBulkTextChange(val: string) {
    setBulkText(val);
    setBulkMsg("");
    setBulkPreview(parseStudentsText(val));
  }

  async function handleBulkExcelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setBulkMsg("");
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const rows = parseStudentsExcel(buf);
      if (rows.length === 0) {
        setBulkMsg(
          "Error: No valid rows found. Use columns student_id, full_name (and optional cohort)."
        );
        setBulkPreview([]);
      } else {
        setBulkPreview(rows);
        setBulkText(
          rows
            .map((r) =>
              r.cohort
                ? `${r.student_id}, ${r.full_name}, ${r.cohort}`
                : `${r.student_id}, ${r.full_name}`
            )
            .join("\n")
        );
      }
    } catch {
      setBulkMsg("Error: Could not read Excel file.");
    }
  }

  async function handleBulkSave() {
    if (bulkPreview.length === 0) return;
    setBulkSaving(true);
    setBulkMsg("");
    try {
      const res = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: bulkPreview }),
      });
      const data = await res.json();
      setBulkSaving(false);
      if (!res.ok) {
        setBulkMsg(`Error: ${data.error || "Bulk import failed."}`);
        return;
      }
      setBulkText("");
      setBulkPreview([]);
      if (bulkFileRef.current) bulkFileRef.current.value = "";
      setBulkMsg(`Saved ${data.importedCount} students to the directory.`);
      await loadStudents();
    } catch {
      setBulkSaving(false);
      setBulkMsg("Error: Network error.");
    }
  }

  function startEdit(s: StudentRecord) {
    setEditingId(s.id);
    setEditName(s.full_name);
    setEditStudentId(s.student_id);
    setEditCohort(s.cohort ?? "");
  }

  async function handleSaveEdit(id: string) {
    setSavingEdit(true);
    const res = await fetch(`/api/admin/students/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: editName,
        student_id: editStudentId,
        cohort: editCohort,
      }),
    });
    const data = await res.json();
    setSavingEdit(false);
    if (!res.ok) {
      alert(data.error || "Failed to update student.");
      return;
    }
    setEditingId(null);
    await loadStudents();
  }

  async function handleDelete(s: StudentRecord) {
    if (
      !confirm(
        `Remove ${s.full_name} (${s.student_id}) from the student directory?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/students/${s.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setStudents((prev) => prev.filter((item) => item.id !== s.id));
    }
  }

  const cohorts = Array.from(
    new Set(students.map((s) => (s.cohort ?? "").trim()).filter(Boolean))
  ).sort();

  const filteredStudents = students.filter((s) => {
    if (cohortFilter !== "ALL" && (s.cohort ?? "").trim() !== cohortFilter) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.full_name.toLowerCase().includes(q) ||
      s.student_id.toLowerCase().includes(q) ||
      (s.cohort ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF]">
      <header className="bg-white border-b border-[#E4DFD6] sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#5E5B55] hover:text-[#161614]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Assessments
            </Link>
            <span className="text-[#D8D2C7]">/</span>
            <h1 className="font-serif text-xl font-medium text-[#161614]">
              Student Directory
            </h1>
          </div>
          <span className="font-mono text-xs text-[#5E5B55]">
            {students.length} {students.length === 1 ? "student" : "students"}
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Single Add */}
        <div className="bg-white border border-[#E4DFD6] p-5 sm:p-6">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30] mb-4">
            Add Single Candidate
          </h2>
          <form
            onSubmit={handleAdd}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5E5B55] mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Amina Bello"
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5E5B55] mb-1">
                Student ID
              </label>
              <input
                type="text"
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="PY2026-01"
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono uppercase focus:bg-white focus:border-[#143D30] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5E5B55] mb-1">
                Cohort / Class (optional)
              </label>
              <input
                type="text"
                value={cohort}
                onChange={(e) => setCohort(e.target.value)}
                placeholder="Python Batch 1"
                className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={adding}
                className="w-full bg-[#143D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
              >
                {adding ? "..." : "Add"}
              </button>
            </div>
          </form>

          {formError && (
            <p className="mt-3 border-l-2 border-[#B42318] bg-[#FEF0EE] px-3 py-2 text-xs text-[#912018]">
              {formError}
            </p>
          )}
        </div>

        {/* Bulk Add */}
        <div className="bg-white border border-[#E4DFD6] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
                Bulk Import (Paste or Excel)
              </h2>
              <p className="text-xs text-[#5E5B55] mt-1">
                One student per line as{" "}
                <code className="font-mono bg-[#F4F2EC] px-1">
                  ID, Full Name, Cohort
                </code>{" "}
                (cohort optional) or upload{" "}
                <code className="font-mono bg-[#F4F2EC] px-1">.xlsx</code> with{" "}
                <code className="font-mono bg-[#F4F2EC] px-1">student_id</code>,{" "}
                <code className="font-mono bg-[#F4F2EC] px-1">full_name</code>,{" "}
                <code className="font-mono bg-[#F4F2EC] px-1">cohort</code>.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Upload .xlsx
              <input
                ref={bulkFileRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleBulkExcelUpload}
                className="hidden"
              />
            </label>
          </div>

          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => handleBulkTextChange(e.target.value)}
            placeholder={
              "PY2026-01, Amina Bello, Python Batch 1\nPY2026-02, Chinedu Okafor, Python Batch 1\nDE2026-01, Zainab Musa, Data Eng"
            }
            className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm font-mono focus:bg-white focus:border-[#143D30] focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#5E5B55]">
              {bulkPreview.length > 0
                ? `${bulkPreview.length} valid ${bulkPreview.length === 1 ? "student" : "students"} ready`
                : "Existing IDs will have their name & cohort updated automatically."}
            </span>
            <button
              type="button"
              disabled={bulkPreview.length === 0 || bulkSaving}
              onClick={handleBulkSave}
              className="bg-[#143D30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
            >
              {bulkSaving
                ? "Importing..."
                : `Import ${bulkPreview.length || ""} Students`}
            </button>
          </div>

          {bulkMsg && (
            <p
              className={`mt-3 text-xs border-l-2 px-3 py-2 ${
                bulkMsg.startsWith("Error:")
                  ? "border-[#B42318] bg-[#FEF0EE] text-[#912018]"
                  : "border-[#1F6E4A] bg-[#EBF5EF] text-[#1F6E4A]"
              }`}
            >
              {bulkMsg}
            </p>
          )}
        </div>

        {error && (
          <div className="border-l-2 border-[#B42318] bg-[#FEF0EE] p-4 text-sm text-[#912018]">
            {error}
          </div>
        )}

        {/* Search & Cohort Filter Bar */}
        {students.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="h-4 w-4 text-[#8C877E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, ID, or cohort..."
                className="w-full border border-[#D8D2C7] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#143D30] focus:outline-none"
              />
            </div>

            {cohorts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCohortFilter("ALL")}
                  className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                    cohortFilter === "ALL"
                      ? "bg-[#143D30] text-white border-[#143D30]"
                      : "bg-white text-[#5E5B55] border-[#D8D2C7] hover:border-[#161614]"
                  }`}
                >
                  All ({students.length})
                </button>
                {cohorts.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCohortFilter(c)}
                    className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                      cohortFilter === c
                        ? "bg-[#143D30] text-white border-[#143D30]"
                        : "bg-white text-[#5E5B55] border-[#D8D2C7] hover:border-[#161614]"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Directory Table */}
        {loading ? (
          <div className="bg-white border border-[#E4DFD6] p-10 text-center text-sm text-[#5E5B55]">
            Loading students...
          </div>
        ) : students.length === 0 ? (
          <div className="bg-white border border-[#E4DFD6] p-10 text-center">
            <p className="font-serif text-xl text-[#161614]">
              No students registered yet
            </p>
            <p className="text-xs text-[#5E5B55] mt-1">
              Add students above so you can assign them to assessments with one
              click.
            </p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="bg-white border border-[#E4DFD6] p-8 text-center text-sm text-[#5E5B55]">
            No students match your search/filter.
          </div>
        ) : (
          <div className="bg-white border border-[#E4DFD6] overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF9F6] border-b border-[#E4DFD6] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55]">
                <tr>
                  <th className="px-4 py-3">Student ID</th>
                  <th className="px-4 py-3">Full Name</th>
                  <th className="px-4 py-3">Cohort</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {filteredStudents.map((s) => {
                  const isEditing = editingId === s.id;
                  return (
                    <tr key={s.id} className="hover:bg-[#FAF9F6]/70">
                      <td className="px-4 py-3 font-mono font-semibold text-[#143D30]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editStudentId}
                            onChange={(e) => setEditStudentId(e.target.value)}
                            className="w-32 border border-[#D8D2C7] px-2 py-1 text-xs font-mono uppercase"
                          />
                        ) : (
                          <Link
                            href={`/admin/students/${s.id}`}
                            className="hover:underline"
                          >
                            {s.student_id}
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#161614]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full max-w-xs border border-[#D8D2C7] px-2 py-1 text-sm"
                          />
                        ) : (
                          <Link
                            href={`/admin/students/${s.id}`}
                            className="hover:text-[#143D30] hover:underline"
                          >
                            {s.full_name}
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editCohort}
                            onChange={(e) => setEditCohort(e.target.value)}
                            placeholder="Cohort"
                            className="w-36 border border-[#D8D2C7] px-2 py-1 text-xs"
                          />
                        ) : s.cohort ? (
                          <span className="text-xs font-medium bg-[#F4F2EC] border border-[#E4DFD6] px-2 py-0.5 text-[#5E5B55]">
                            {s.cohort}
                          </span>
                        ) : (
                          <span className="text-xs text-[#A39E93]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => handleSaveEdit(s.id)}
                              disabled={savingEdit}
                              className="bg-[#143D30] p-1.5 text-white hover:bg-[#0D2B22] cursor-pointer"
                              title="Save"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="border border-[#D8D2C7] p-1.5 text-[#5E5B55] hover:text-[#161614] cursor-pointer"
                              title="Cancel"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/admin/students/${s.id}`}
                              className="border border-[#D8D2C7] px-2 py-1 text-xs font-semibold text-[#143D30] hover:border-[#143D30]"
                            >
                              History
                            </Link>
                            <button
                              onClick={() => startEdit(s)}
                              className="border border-[#D8D2C7] p-1.5 text-[#5E5B55] hover:text-[#161614] hover:border-[#161614] cursor-pointer"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(s)}
                              className="border border-[#F0CBC6] p-1.5 text-[#B42318] hover:bg-[#FEF0EE] cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
