import * as XLSX from "xlsx";
import type { ExcelImportRow } from "./types";

export const SAMPLE_PYTHON_QUESTIONS = [
  {
    question: "What is the output of print(type([1, 2, 3])) in Python?",
    option_a: "<class 'tuple'>",
    option_b: "<class 'list'>",
    option_c: "<class 'dict'>",
    option_d: "<class 'set'>",
    correct: "B",
  },
  {
    question: "Which keyword is used to define a function in Python?",
    option_a: "func",
    option_b: "function",
    option_c: "def",
    option_d: "lambda",
    correct: "C",
  },
  {
    question: "What does len('Python') return?",
    option_a: "5",
    option_b: "6",
    option_c: "7",
    option_d: "Error",
    correct: "B",
  },
  {
    question: "Which operator is used for floor division (integer quotient) in Python?",
    option_a: "/",
    option_b: "%",
    option_c: "//",
    option_d: "**",
    correct: "C",
  },
  {
    question: "What is the result of 2 ** 3 in Python?",
    option_a: "6",
    option_b: "8",
    option_c: "9",
    option_d: "5",
    correct: "B",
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
    ],
  });
  ws["!cols"] = [
    { wch: 58 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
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
    // Normalize headers case-insensitively and trim spaces
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      normalized[k.trim().toLowerCase().replace(/\s+/g, "_")] = String(
        v ?? ""
      ).trim();
    }

    const question = normalized["question"] ?? "";
    const option_a = normalized["option_a"] ?? "";
    const option_b = normalized["option_b"] ?? "";
    const option_c = normalized["option_c"] ?? "";
    const option_d = normalized["option_d"] ?? "";
    const correct = (normalized["correct"] ?? "").toUpperCase();

    const errors: string[] = [];
    if (!question) errors.push("Missing question text");
    if (!option_a) errors.push("Missing option_a");
    if (!option_b) errors.push("Missing option_b");
    if (!option_c) errors.push("Missing option_c");
    if (!option_d) errors.push("Missing option_d");
    if (!["A", "B", "C", "D"].includes(correct)) {
      errors.push("correct must be A, B, C, or D");
    }

    return {
      rowNumber: idx + 2, // Excel row number (header is row 1)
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

export interface ResultsExportRow {
  studentName: string;
  studentId: string;
  status: string;
  mcqScore: number;
  manualScore: number;
  totalScore: number;
  maxScore: number;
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
  const safeSheetName = quizTitle.replace(/[\\/?*[\]:]/g, "").slice(0, 31) || "Results";
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
