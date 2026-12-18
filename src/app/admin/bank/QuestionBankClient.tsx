"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Code2,
  Trash2,
  Edit3,
  Check,
  Upload,
  Download,
  Search,
  AlertCircle,
  CheckCircle2,
  FolderOpen,
} from "lucide-react";
import type {
  BankQuestion,
  ExcelImportRow,
  QuestionDifficulty,
  QuestionType,
} from "@/lib/types";
import { parseQuestionsExcel } from "@/lib/excel";
import FormattedPrompt from "@/components/FormattedPrompt";

interface OptionDraft {
  text: string;
  is_correct: boolean;
}

export default function QuestionBankClient() {
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [courses, setCourses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Active course & filters
  const [activeCourse, setActiveCourse] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState("ALL");
  const [difficultyFilter, setDifficultyFilter] = useState<
    "all" | QuestionDifficulty
  >("all");

  // Add / Edit modal
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [qType, setQType] = useState<QuestionType>("mcq");
  const [qCourse, setQCourse] = useState("Python Programming");
  const [qTopic, setQTopic] = useState("Basics");
  const [qDifficulty, setQDifficulty] = useState<QuestionDifficulty>("medium");
  const [qPoints, setQPoints] = useState(1);
  const [qPrompt, setQPrompt] = useState("");
  const [qOptions, setQOptions] = useState<OptionDraft[]>([
    { text: "", is_correct: true },
    { text: "", is_correct: false },
    { text: "", is_correct: false },
    { text: "", is_correct: false },
  ]);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Excel import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importRows, setImportRows] = useState<ExcelImportRow[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState("");

  const loadBank = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/bank", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load question bank.");
      setError("");
      setQuestions(data.questions ?? []);
      setCourses(data.courses ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load question bank."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadBank();
    }, 0);
    return () => clearTimeout(id);
  }, [loadBank]);

  function openAdd(type: QuestionType, presetCourse?: string) {
    setEditingId(null);
    setQType(type);
    const chosenCourse =
      presetCourse ??
      (activeCourse !== "ALL"
        ? activeCourse
        : courses[0] || "Python Programming");
    setQCourse(chosenCourse);
    const courseTopics = Array.from(
      new Set(
        questions
          .filter((q) => q.course === chosenCourse)
          .map((q) => q.topic)
      )
    );
    setQTopic(courseTopics[0] || "Basics");
    setQDifficulty("medium");
    setQPoints(type === "code" ? 2 : 1);
    setQPrompt("");
    setQOptions([
      { text: "", is_correct: true },
      { text: "", is_correct: false },
      { text: "", is_correct: false },
      { text: "", is_correct: false },
    ]);
    setFormError("");
    setShowForm(true);
  }

  function openEdit(q: BankQuestion) {
    setEditingId(q.id);
    setQType(q.type);
    setQCourse(q.course);
    setQTopic(q.topic);
    setQDifficulty(q.difficulty);
    setQPoints(q.points);
    setQPrompt(q.prompt);
    setQOptions(
      q.type === "mcq" && q.options.length > 0
        ? q.options.map((o) => ({ text: o.text, is_correct: o.is_correct }))
        : [
            { text: "", is_correct: true },
            { text: "", is_correct: false },
            { text: "", is_correct: false },
            { text: "", is_correct: false },
          ]
    );
    setFormError("");
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSaving(true);

    const payload = {
      type: qType,
      course: qCourse,
      topic: qTopic,
      difficulty: qDifficulty,
      points: Number(qPoints),
      prompt: qPrompt,
      options: qType === "mcq" ? qOptions : [],
    };

    const url = editingId ? `/api/admin/bank/${editingId}` : "/api/admin/bank";
    const method = editingId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);

    if (!res.ok) {
      setFormError(data.error || "Failed to save question.");
      return;
    }

    setShowForm(false);
    await loadBank();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this question from the Question Bank?")) return;
    const res = await fetch(`/api/admin/bank/${id}`, { method: "DELETE" });
    if (res.ok) {
      setQuestions((prev) => prev.filter((q) => q.id !== id));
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
      setImportMsg("Error: Could not read this Excel file.");
      setImportRows(null);
    }
  }

  async function handleConfirmImport() {
    if (!importRows) return;
    if (importRows.some((r) => r.errors.length > 0)) return;
    setImporting(true);
    setImportMsg("");
    const res = await fetch("/api/admin/bank/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rows: importRows,
        defaultCourse: activeCourse !== "ALL" ? activeCourse : "General",
      }),
    });
    const data = await res.json();
    setImporting(false);
    if (!res.ok) {
      setImportMsg(`Error: ${data.error || "Import failed."}`);
      return;
    }
    setImportRows(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setImportMsg(`Imported ${data.importedCount} questions into the bank.`);
    await loadBank();
  }

  const invalidImportRows =
    importRows?.filter((r) => r.errors.length > 0).length ?? 0;

  // Course stats for folder cards
  const courseStats = courses.map((courseName) => {
    const qs = questions.filter((q) => q.course === courseName);
    const topicSet = new Set(qs.map((q) => q.topic));
    return {
      name: courseName,
      count: qs.length,
      topicCount: topicSet.size,
    };
  });

  // Topics scoped to activeCourse
  const scopedQuestions =
    activeCourse === "ALL"
      ? questions
      : questions.filter((q) => q.course === activeCourse);

  const scopedTopics = Array.from(
    new Set(scopedQuestions.map((q) => q.topic).filter(Boolean))
  ).sort();

  const filteredQuestions = scopedQuestions.filter((q) => {
    if (topicFilter !== "ALL" && q.topic !== topicFilter) return false;
    if (difficultyFilter !== "all" && q.difficulty !== difficultyFilter)
      return false;
    const term = searchQuery.trim().toLowerCase();
    if (!term) return true;
    return (
      q.prompt.toLowerCase().includes(term) ||
      q.topic.toLowerCase().includes(term) ||
      q.course.toLowerCase().includes(term)
    );
  });

  // Group filtered questions by course for display
  const groupedByCourse = Array.from(
    filteredQuestions.reduce((map, q) => {
      const list = map.get(q.course) ?? [];
      list.push(q);
      map.set(q.course, list);
      return map;
    }, new Map<string, BankQuestion[]>())
  ).sort(([a], [b]) => a.localeCompare(b));

  const diffBadge = (d: QuestionDifficulty) => {
    if (d === "easy")
      return "bg-[#EBF5EF] text-[#1F6E4A] border-[#C6E4D2]";
    if (d === "hard")
      return "bg-[#FEF0EE] text-[#B42318] border-[#F4C2BA]";
    return "bg-[#FEF6E6] text-[#A15C07] border-[#F0D59E]";
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF]">
      <header className="bg-white border-b border-[#E4DFD6] sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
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
              Question Bank
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => openAdd("mcq")}
              className="inline-flex items-center gap-1.5 bg-[#143D30] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D2B22] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add MCQ
            </button>
            <button
              onClick={() => openAdd("code")}
              className="inline-flex items-center gap-1.5 border border-[#143D30] bg-white px-3.5 py-2 text-xs font-semibold text-[#143D30] hover:bg-[#EBF5EF] cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5" />
              Add Code
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Course Folder Selector */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5E5B55]">
              Courses ({courses.length})
            </h2>
            <button
              type="button"
              onClick={() => openAdd("mcq", "")}
              className="text-xs font-semibold text-[#143D30] hover:underline cursor-pointer"
            >
              + New Course Question
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveCourse("ALL");
                setTopicFilter("ALL");
              }}
              className={`text-left p-4 border transition-colors cursor-pointer ${
                activeCourse === "ALL"
                  ? "bg-[#143D30] text-white border-[#143D30]"
                  : "bg-white text-[#161614] border-[#E4DFD6] hover:border-[#143D30]"
              }`}
            >
              <div className="flex items-center justify-between">
                <FolderOpen
                  className={`h-4 w-4 ${activeCourse === "ALL" ? "text-[#A7D7C2]" : "text-[#143D30]"}`}
                />
                <span className="font-mono text-xs font-bold">
                  {questions.length}
                </span>
              </div>
              <div className="mt-2 font-serif text-lg font-medium truncate">
                All Courses
              </div>
              <div
                className={`text-[11px] mt-0.5 ${activeCourse === "ALL" ? "text-[#C6E4D2]" : "text-[#5E5B55]"}`}
              >
                {courses.length} {courses.length === 1 ? "course" : "courses"}
              </div>
            </button>

            {courseStats.map((c) => {
              const isSelected = activeCourse === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    setActiveCourse(c.name);
                    setTopicFilter("ALL");
                  }}
                  className={`text-left p-4 border transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#143D30] text-white border-[#143D30]"
                      : "bg-white text-[#161614] border-[#E4DFD6] hover:border-[#143D30]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <FolderOpen
                      className={`h-4 w-4 ${isSelected ? "text-[#A7D7C2]" : "text-[#143D30]"}`}
                    />
                    <span className="font-mono text-xs font-bold">
                      {c.count}
                    </span>
                  </div>
                  <div className="mt-2 font-serif text-lg font-medium truncate">
                    {c.name}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${isSelected ? "text-[#C6E4D2]" : "text-[#5E5B55]"}`}
                  >
                    {c.topicCount} {c.topicCount === 1 ? "topic" : "topics"}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Excel Bulk Import into Bank */}
        <div className="bg-white border border-[#E4DFD6] p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#143D30]">
                Bulk Import{" "}
                {activeCourse !== "ALL" ? `into ${activeCourse}` : "into Bank"}{" "}
                (.xlsx)
              </h2>
              <p className="text-xs text-[#5E5B55] mt-1">
                Columns:{" "}
                <code className="font-mono bg-[#F4F2EC] px-1">
                  course, topic, difficulty, type, points, question,
                  option_a..d, correct
                </code>
                {activeCourse !== "ALL" && (
                  <>
                    {" "}
                    (rows without a <code className="font-mono">course</code>{" "}
                    value default to <strong>{activeCourse}</strong>).
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/admin/bank/template"
                download="examdesk-question-bank-template.xlsx"
                className="inline-flex items-center gap-1.5 border border-[#D8D2C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
              >
                <Download className="h-3.5 w-3.5" />
                Bank Template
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
                <span className="text-xs font-medium text-[#161614]">
                  Preview: {importRows.length} rows{" "}
                  {invalidImportRows > 0 ? (
                    <span className="text-[#B42318]">
                      ({invalidImportRows} with errors)
                    </span>
                  ) : (
                    <span className="text-[#1F6E4A]">(All valid)</span>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setImportRows(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="border border-[#D8D2C7] px-3 py-1.5 text-xs font-medium text-[#161614] cursor-pointer"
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
                      : `Save ${importRows.length} to Bank`}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#E4DFD6]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] text-[#5E5B55] border-b border-[#E4DFD6]">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Course / Topic</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Question</th>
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
                        <td className="px-3 py-2 font-mono">{row.rowNumber}</td>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-[#143D30]">
                            {row.course ||
                              (activeCourse !== "ALL"
                                ? activeCourse
                                : "General")}
                          </span>{" "}
                          / {row.topic} ·{" "}
                          <span className="uppercase font-mono text-[10px]">
                            {row.difficulty}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {row.type.toUpperCase()} ({row.points}pt)
                        </td>
                        <td className="px-3 py-2 max-w-sm truncate">
                          {row.question || "(empty)"}
                        </td>
                        <td className="px-3 py-2">
                          {row.errors.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[#B42318]">
                              <AlertCircle className="h-3.5 w-3.5" />
                              {row.errors.join("; ")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#1F6E4A]">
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

        {/* Search & Filters */}
        {scopedQuestions.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="h-4 w-4 text-[#8C877E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search prompts or topics..."
                className="w-full border border-[#D8D2C7] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#143D30] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="border border-[#D8D2C7] bg-white px-3 py-2 text-xs font-semibold text-[#161614]"
              >
                <option value="ALL">All Topics ({scopedTopics.length})</option>
                {scopedTopics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1">
                {(["all", "easy", "medium", "hard"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficultyFilter(d)}
                    className={`px-2.5 py-2 text-xs font-semibold uppercase border cursor-pointer ${
                      difficultyFilter === d
                        ? "bg-[#143D30] text-white border-[#143D30]"
                        : "bg-white text-[#5E5B55] border-[#D8D2C7] hover:border-[#161614]"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="border-l-2 border-[#B42318] bg-[#FEF0EE] p-4 text-sm text-[#912018]">
            {error}
          </div>
        )}

        {/* Course-Grouped Question Lists */}
        {loading ? (
          <div className="bg-white border border-[#E4DFD6] p-10 text-center text-sm text-[#5E5B55]">
            Loading question bank...
          </div>
        ) : questions.length === 0 ? (
          <div className="bg-white border border-[#E4DFD6] p-12 text-center">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              Your Question Bank is empty
            </h2>
            <p className="mt-1.5 text-sm text-[#5E5B55]">
              Organize reusable questions by course, topic, and difficulty, then
              pull them into any assessment with one click.
            </p>
          </div>
        ) : groupedByCourse.length === 0 ? (
          <div className="bg-white border border-[#E4DFD6] p-8 text-center text-sm text-[#5E5B55]">
            No questions match your current filters.
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByCourse.map(([courseName, courseQs]) => (
              <div
                key={courseName}
                className="bg-white border border-[#E4DFD6]"
              >
                <div className="px-5 py-3.5 bg-[#FAF9F6] border-b border-[#E4DFD6] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="h-4 w-4 text-[#143D30]" />
                    <h3 className="font-serif text-lg font-medium text-[#161614]">
                      {courseName}
                    </h3>
                    <span className="font-mono text-xs text-[#5E5B55]">
                      ({courseQs.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAdd("mcq", courseName)}
                    className="text-xs font-semibold text-[#143D30] hover:underline cursor-pointer"
                  >
                    + Add to {courseName}
                  </button>
                </div>

                <div className="divide-y divide-[#E4DFD6]">
                  {courseQs.map((q) => (
                    <div key={q.id} className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs mb-2">
                            <span className="font-semibold text-[#143D30] bg-[#EBF5EF] border border-[#C6E4D2] px-2 py-0.5">
                              {q.topic}
                            </span>
                            <span
                              className={`uppercase font-mono text-[10px] font-semibold px-2 py-0.5 border ${diffBadge(q.difficulty)}`}
                            >
                              {q.difficulty}
                            </span>
                            <span className="uppercase tracking-[0.08em] text-[10px] font-semibold px-2 py-0.5 border border-[#E4DFD6] bg-[#FAF9F6] text-[#5E5B55]">
                              {q.type === "code" ? "Code" : "MCQ"}
                            </span>
                            <span className="font-mono text-[#5E5B55]">
                              {q.points} {q.points === 1 ? "pt" : "pts"}
                            </span>
                          </div>

                          <div className="font-serif text-lg text-[#161614]">
                            <FormattedPrompt text={q.prompt} />
                          </div>

                          {q.type === "mcq" && q.options.length > 0 && (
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
                            onClick={() => openEdit(q)}
                            className="border border-[#D8D2C7] p-2 text-[#5E5B55] hover:text-[#161614] hover:border-[#161614] cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(q.id)}
                            className="border border-[#F0CBC6] p-2 text-[#B42318] hover:bg-[#FEF0EE] cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Add / Edit Bank Question Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-[#E4DFD6] border-t-[3px] border-t-[#143D30] p-6 my-8">
            <h2 className="font-serif text-2xl font-medium text-[#161614]">
              {editingId ? "Edit Bank Question" : "Add to Question Bank"}
            </h2>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Course
                  </label>
                  <input
                    type="text"
                    required
                    list="bank-courses-list"
                    value={qCourse}
                    onChange={(e) => setQCourse(e.target.value)}
                    placeholder="e.g. Python Programming, Data Engineering"
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
                  />
                  <datalist id="bank-courses-list">
                    {courses.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Topic
                  </label>
                  <input
                    type="text"
                    required
                    list="bank-topics-list"
                    value={qTopic}
                    onChange={(e) => setQTopic(e.target.value)}
                    placeholder="e.g. Loops, Functions, SQL"
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm focus:bg-white focus:border-[#143D30] focus:outline-none"
                  />
                  <datalist id="bank-topics-list">
                    {scopedTopics.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Difficulty
                  </label>
                  <select
                    value={qDifficulty}
                    onChange={(e) =>
                      setQDifficulty(e.target.value as QuestionDifficulty)
                    }
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E5B55] mb-1">
                    Type
                  </label>
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value as QuestionType)}
                    className="w-full border border-[#D8D2C7] bg-[#FAF9F6] px-3 py-2 text-sm"
                  >
                    <option value="mcq">MCQ</option>
                    <option value="code">Code (Python)</option>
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
                  Prompt (supports `inline code` and ```python blocks)
                </label>
                <textarea
                  rows={3}
                  required
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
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
                        name="bank-correct-option"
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

              {formError && (
                <p className="border-l-2 border-[#B42318] bg-[#FEF0EE] px-3 py-2 text-xs text-[#912018]">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="border border-[#D8D2C7] px-4 py-2 text-sm font-medium text-[#161614] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#143D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D2B22] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Saving..." : "Save to Bank"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
