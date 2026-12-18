export type QuizStatus = "open" | "closed";
export type QuestionType = "mcq" | "code";
export type AttemptStatus = "in_progress" | "submitted";

export interface StudentRecord {
  id: string;
  student_id: string;
  full_name: string;
  cohort: string;
  created_at: string;
}

export interface Quiz {
  id: string;
  title: string;
  slug: string;
  instructions: string;
  duration_minutes: number;
  status: QuizStatus;
  show_results: boolean;
  show_review: boolean;
  opens_at: string | null;
  closes_at: string | null;
  question_limit: number | null;
  pass_percentage: number | null;
  notice: string;
  access_password: string;
  created_at: string;
  updated_at: string;
}

export interface QuizSummary extends Quiz {
  question_count: number;
  submission_count: number;
  assigned_student_count: number;
}

export interface Option {
  id: string;
  question_id: string;
  text: string;
  is_correct: boolean;
  sort_order: number;
}

export interface PublicOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  quiz_id: string;
  type: QuestionType;
  prompt: string;
  points: number;
  sort_order: number;
  created_at: string;
  options?: Option[];
}

export interface PublicQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  points: number;
  options: PublicOption[];
}

export interface ShuffledQuestionEntry {
  questionId: string;
  optionIds: string[];
}

export interface Attempt {
  id: string;
  quiz_id: string;
  student_name: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  status: AttemptStatus;
  shuffled_order: ShuffledQuestionEntry[];
  mcq_score: number;
  manual_score: number;
  total_score: number;
  max_score: number;
  tab_switches: number;
  extra_minutes: number;
}

export interface StudentReviewItem {
  questionId: string;
  type: QuestionType;
  prompt: string;
  points: number;
  selectedOptionText: string | null;
  correctOptionText: string | null;
  isCorrect: boolean | null;
  codeAnswer: string | null;
}

export interface Answer {
  id: string;
  attempt_id: string;
  question_id: string;
  selected_option_id: string | null;
  code_answer: string | null;
  is_correct: boolean | null;
  manual_score: number | null;
  updated_at: string;
}

export type QuestionDifficulty = "easy" | "medium" | "hard";

export interface BankOption {
  id: string;
  bank_question_id: string;
  text: string;
  is_correct: boolean;
  sort_order: number;
}

export interface BankQuestion {
  id: string;
  type: QuestionType;
  course: string;
  topic: string;
  difficulty: QuestionDifficulty;
  prompt: string;
  points: number;
  created_at: string;
  options: BankOption[];
}

export interface ExcelImportRow {
  rowNumber: number;
  type: QuestionType;
  points: number;
  course?: string;
  topic?: string;
  difficulty?: QuestionDifficulty;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct: string;
  errors: string[];
}
