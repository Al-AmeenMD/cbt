"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  UserPlus,
  Trash2,
  Edit3,
  Check,
  X,
  Users,
  Upload,
} from "lucide-react";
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

  // Add form
  const [fullName, setFullName] = useState("");
  const [studentId, setStudentId] = useState("");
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
        body: JSON.stringify({ full_name: fullName, student_id: studentId }),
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
          "Error: No valid rows found. Use columns student_id and full_name."
        );
        setBulkPreview([]);
      } else {
        setBulkPreview(rows);
        setBulkText(rows.map((r) => `${r.student_id}, ${r.full_name}`).join("\n"));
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
  }

  async function handleSaveEdit(id: string) {
    setSavingEdit(true);
    const res = await fetch(`/api/admin/students/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: editName, student_id: editStudentId }),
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

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              All Tests
            </Link>
            <span className="text-slate-300">/</span>
            <h1 className="font-bold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              Student Directory
            </h1>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {students.length} {students.length === 1 ? "student" : "students"}
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Add Student Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-1.5">
            <UserPlus className="h-4 w-4 text-indigo-600" />
            Add Student
          </h2>
          <form
            onSubmit={handleAdd}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Amina Bello"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Student ID
              </label>
              <input
                type="text"
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g. PY2026-01"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={adding}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {adding ? "Adding..." : "Add Student"}
              </button>
            </div>
          </form>

          {formError && (
            <p className="mt-3 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}
        </div>

        {/* Bulk Add Students Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Bulk Add Students (Paste or Excel)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste one student per line as{" "}
                <code className="font-mono bg-slate-100 px-1 rounded">
                  ID, Full Name
                </code>{" "}
                or upload an <code className="font-mono bg-slate-100 px-1 rounded">.xlsx</code>{" "}
                with <code className="font-mono bg-slate-100 px-1 rounded">student_id</code> &{" "}
                <code className="font-mono bg-slate-100 px-1 rounded">full_name</code> columns.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer">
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
            placeholder={"PY2026-01, Amina Bello\nPY2026-02, Chinedu Okafor\nPY2026-03, Zainab Musa"}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              {bulkPreview.length > 0
                ? `${bulkPreview.length} valid ${bulkPreview.length === 1 ? "student" : "students"} ready to import`
                : "Existing IDs will have their names updated automatically."}
            </span>
            <button
              type="button"
              disabled={bulkPreview.length === 0 || bulkSaving}
              onClick={handleBulkSave}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {bulkSaving
                ? "Importing..."
                : `Import ${bulkPreview.length || ""} Students`}
            </button>
          </div>

          {bulkMsg && (
            <p
              className={`mt-3 text-xs rounded-lg px-3 py-2 ${
                bulkMsg.startsWith("Error:")
                  ? "bg-red-50 text-red-700 border border-red-200"
                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
              }`}
            >
              {bulkMsg}
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Directory List */}
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading students...
          </div>
        ) : students.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <Users className="h-9 w-9 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              No students in the directory yet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Add your students above so you can easily assign them to any test
              and show their names when they log in.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Student ID</th>
                  <th className="px-4 py-3">Full Name</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => {
                  const isEditing = editingId === s.id;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editStudentId}
                            onChange={(e) => setEditStudentId(e.target.value)}
                            className="w-36 rounded border border-slate-300 px-2 py-1 text-xs font-mono uppercase"
                          />
                        ) : (
                          s.student_id
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-800">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full max-w-xs rounded border border-slate-300 px-2 py-1 text-sm"
                          />
                        ) : (
                          s.full_name
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => handleSaveEdit(s.id)}
                              disabled={savingEdit}
                              className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700 cursor-pointer"
                              title="Save"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => startEdit(s)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="Edit"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(s)}
                              className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 className="h-4 w-4" />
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
