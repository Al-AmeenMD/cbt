import * as XLSX from "xlsx";
import type { ExcelImportRow, QuestionDifficulty, QuestionType } from "./types";

export const SAMPLE_PYTHON_QUESTIONS = [
  {
    type: "mcq",
    points: 1,
    question: "What is the output of print(type([1, 2, 3])) in Python?",
    option_a: "<class 'tuple'>",
    option_b: "<class 'list'>",
    option_c: "<class 'dict'>",
    option_d: "<class 'set'>",
    correct: "B",
  },
  {
    type: "mcq",
    points: 1,
    question: "Which keyword is used to define a function in Python?",
    option_a: "func",
    option_b: "function",
    option_c: "def",
    option_d: "lambda",
    correct: "C",
  },
  {
    type: "mcq",
    points: 1,
    question: "What does len('Python') return?",
    option_a: "5",
    option_b: "6",
    option_c: "7",
    option_d: "Error",
    correct: "B",
  },
  {
    type: "mcq",
    points: 1,
    question:
      "Which operator is used for floor division (integer quotient) in Python?",
    option_a: "/",
    option_b: "%",
    option_c: "//",
    option_d: "**",
    correct: "C",
  },
  {
    type: "mcq",
    points: 1,
    question: "What is the result of 2 ** 3 in Python?",
    option_a: "6",
    option_b: "8",
    option_c: "9",
    option_d: "5",
    correct: "B",
  },
  {
    type: "code",
    points: 2,
    question:
      "Write one line of Python to print the sum of all numbers from 1 to 10.",
    option_a: "",
    option_b: "",
    option_c: "",
    option_d: "",
    correct: "",
  },
];

export function buildSampleTemplateBuffer(): Buffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(SAMPLE_PYTHON_QUESTIONS, {
    header: [
      "question",
      "option_a",
      "option_b",
      "option_c",
      "option_d",
      "correct",
      "type",
      "points",
    ],
  });
  ws["!cols"] = [
    { wch: 58 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, "Questions");
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export function parseQuestionsExcel(arrayBuffer: ArrayBuffer): ExcelImportRow[] {
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  return rawRows.map((raw, idx) => {
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      normalized[k.trim().toLowerCase().replace(/\s+/g, "_")] = String(
        v ?? ""
      ).trim();
    }

    const rawType = (normalized["type"] ?? "").toLowerCase();
    const type: QuestionType = rawType === "code" ? "code" : "mcq";

    const rawPoints = normalized["points"] ?? "";
    const parsedPoints = rawPoints === "" ? 1 : Number(rawPoints);
    const points =
      Number.isInteger(parsedPoints) && parsedPoints > 0 ? parsedPoints : 1;

    const course = normalized["course"] || "";
    const topic = normalized["topic"] || "General";
    const rawDiff = (normalized["difficulty"] ?? "").toLowerCase();
    const difficulty: QuestionDifficulty =
      rawDiff === "easy" || rawDiff === "hard" ? rawDiff : "medium";

    const question = normalized["question"] ?? "";
    const option_a = normalized["option_a"] ?? "";
    const option_b = normalized["option_b"] ?? "";
    const option_c = normalized["option_c"] ?? "";
    const option_d = normalized["option_d"] ?? "";
    const correct = (normalized["correct"] ?? "").toUpperCase();

    const errors: string[] = [];
    if (rawType && rawType !== "mcq" && rawType !== "code") {
      errors.push("type must be mcq or code");
    }
    if (rawDiff && !["easy", "medium", "hard"].includes(rawDiff)) {
      errors.push("difficulty must be easy, medium, or hard");
    }
    if (rawPoints !== "" && (!Number.isInteger(parsedPoints) || parsedPoints <= 0)) {
      errors.push("points must be a positive whole number");
    }
    if (!question) errors.push("Missing question text");

    if (type === "mcq") {
      if (!option_a) errors.push("Missing option_a");
      if (!option_b) errors.push("Missing option_b");
      if (!option_c) errors.push("Missing option_c");
      if (!option_d) errors.push("Missing option_d");
      if (!["A", "B", "C", "D"].includes(correct)) {
        errors.push("correct must be A, B, C, or D");
      }
    }

    return {
      rowNumber: idx + 2,
      type,
      points,
      course,
      topic,
      difficulty,
      question,
      option_a,
      option_b,
      option_c,
      option_d,
      correct,
      errors,
    };
  });
}

export function buildBankTemplateBuffer(): Buffer {
  const sampleBankRows = [
    {
      course: "Python Programming",
      topic: "Data Types",
      difficulty: "easy",
      type: "mcq",
      points: 1,
      question: "What is the output of `type([1, 2, 3])` in Python?",
      option_a: "<class 'tuple'>",
      option_b: "<class 'list'>",
      option_c: "<class 'dict'>",
      option_d: "<class 'set'>",
      correct: "B",
    },
    {
      course: "Python Programming",
      topic: "Functions",
      difficulty: "easy",
      type: "mcq",
      points: 1,
      question: "Which keyword defines a function in Python?",
      option_a: "func",
      option_b: "function",
      option_c: "def",
      option_d: "lambda",
      correct: "C",
    },
    {
      course: "Python Programming",
      topic: "Loops",
      difficulty: "medium",
      type: "code",
      points: 2,
      question:
        "Write one line of Python to print the sum of numbers from 1 to 10.",
      option_a: "",
      option_b: "",
      option_c: "",
      option_d: "",
      correct: "",
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleBankRows, {
    header: [
      "course",
      "topic",
      "difficulty",
      "type",
      "points",
      "question",
      "option_a",
      "option_b",
      "option_c",
      "option_d",
      "correct",
    ],
  });
  ws["!cols"] = [
    { wch: 22 },
    { wch: 18 },
    { wch: 12 },
    { wch: 10 },
    { wch: 8 },
    { wch: 56 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, "QuestionBank");
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

export interface ParsedStudentImportRow {
  student_id: string;
  full_name: string;
  cohort: string;
}

export function parseStudentsExcel(
  arrayBuffer: ArrayBuffer
): ParsedStudentImportRow[] {
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  const rows: ParsedStudentImportRow[] = [];
  for (const raw of rawRows) {
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      normalized[k.trim().toLowerCase().replace(/\s+/g, "_")] = String(
        v ?? ""
      ).trim();
    }
    const studentId = (
      normalized["student_id"] ||
      normalized["id"] ||
      normalized["id_number"] ||
      ""
    )
      .trim()
      .toUpperCase();
    const fullName = (
      normalized["full_name"] ||
      normalized["name"] ||
      normalized["student_name"] ||
      ""
    ).trim();
    const cohort = (
      normalized["cohort"] ||
      normalized["class"] ||
      normalized["group"] ||
      ""
    ).trim();

    if (studentId && fullName) {
      rows.push({ student_id: studentId, full_name: fullName, cohort });
    }
  }
  return rows;
}

export function parseStudentsText(rawText: string): ParsedStudentImportRow[] {
  const lines = rawText.split(/\r?\n/);
  const rows: ParsedStudentImportRow[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Support "ID, Full Name" or "ID, Full Name, Cohort" (comma, tab, or semicolon)
    const parts = trimmed.split(/[,\t;]+/).map((p) => p.trim());
    if (parts.length < 2) continue;
    const studentId = parts[0].toUpperCase();
    const fullName = parts[1];
    const cohort = parts[2] ?? "";
    if (studentId && fullName) {
      rows.push({ student_id: studentId, full_name: fullName, cohort });
    }
  }
  return rows;
}

export interface ResultsExportRow {
  studentName: string;
  studentId: string;
  status: string;
  mcqScore: number;
  manualScore: number;
  totalScore: number;
  maxScore: number;
  percentage: number;
  outcome: string;
  tabSwitches: number;
  extraMinutes: number;
  startedAt: string;
  submittedAt: string;
  codeAnswers: Record<string, string>;
}

export function buildResultsExportBuffer(
  quizTitle: string,
  rows: ResultsExportRow[]
): Buffer {
  const flatRows = rows.map((r) => ({
    "Student Name": r.studentName,
    "Student ID": r.studentId,
    Status: r.status,
    "MCQ Score": r.mcqScore,
    "Manual Score": r.manualScore,
    "Total Score": r.totalScore,
    "Max Score": r.maxScore,
    "Percentage (%)": r.percentage,
    Outcome: r.outcome,
    "Tab Switches": r.tabSwitches,
    "Extra Minutes": r.extraMinutes,
    "Started At": r.startedAt,
    "Submitted At": r.submittedAt,
    ...r.codeAnswers,
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    flatRows.length > 0
      ? flatRows
      : [
          {
            "Student Name": "",
            "Student ID": "",
            Status: "",
            "MCQ Score": "",
            "Manual Score": "",
            "Total Score": "",
            "Max Score": "",
            "Started At": "",
            "Submitted At": "",
          },
        ]
  );
  const safeSheetName =
    quizTitle.replace(/[\\/?*[\]:]/g, "").slice(0, 31) || "Results";
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
