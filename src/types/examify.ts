export type NavPageId =
  | 'dashboard'
  | 'subjects'
  | 'upload-pdf'
  | 'create-test'
  | 'practice'
  | 'wrong-questions'
  | 'history'
  | 'analytics'
  | 'profile'
  | 'settings';

export type ThemeMode = 'light' | 'dark';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type QuestionSourceType = 'pyq' | 'mock' | 'custom';
export type TestMode = 'timed_test' | 'pyq_practice' | 'wrong_review' | 'paper_test';
export type TestStatus = 'ready' | 'in_progress' | 'completed';
export type ExtractionStatus = 'stored_for_phase_2' | 'manual_linked';
export type PaperExtractionStatus = 'extracted' | 'needs_review' | 'manual';
export type AnswerConfidence = 'high' | 'uncertain' | 'manual';
export type ActivityActionType =
  | 'subject_added'
  | 'pdf_uploaded'
  | 'paper_saved'
  | 'question_added'
  | 'test_created'
  | 'test_completed'
  | 'wrong_resolved';

export const DEFAULT_SUBJECT_PRESETS = [
  'Hindi',
  'English',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Computer Science',
  'General Knowledge',
] as const;

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 200,
  TARGET_EXAM_MAX: 120,
  DAILY_GOAL_MIN: 10,
  DAILY_GOAL_MAX: 720,
  BIO_MAX: 400,
  SUBJECT_NAME_MAX: 80,
  SUBJECT_CODE_MAX: 24,
  SUBJECT_DESC_MAX: 300,
  SUBJECT_COLOR_MAX: 24,
  TARGET_QUESTIONS_MIN: 1,
  TARGET_QUESTIONS_MAX: 5000,
  PAPER_NAME_MAX: 160,
  PDF_NAME_MAX: 180,
  PDF_URL_MAX: 1200,
  PDF_MAX_BYTES: 52428800, // 50 MB
  EXAM_YEAR_MAX: 16,
  PDF_NOTES_MAX: 500,
  QUESTION_PROMPT_MIN: 1,
  QUESTION_PROMPT_MAX: 1200,
  OPTION_MAX: 300,
  EXPLANATION_MAX: 1500,
  TEST_TITLE_MAX: 160,
  TEST_QUESTIONS_MAX: 200,
  DURATION_MIN: 1,
  DURATION_MAX: 300,
  DEFAULT_Q_COUNT_MIN: 5,
  DEFAULT_Q_COUNT_MAX: 100,
  DEFAULT_DURATION_MIN: 5,
  DEFAULT_DURATION_MAX: 240,
  ACTIVITY_TITLE_MAX: 160,
  ACTIVITY_DETAIL_MAX: 240,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  targetExam: string;
  dailyGoalMinutes: number;
  bio: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  uid: string;
  theme: ThemeMode;
  defaultQuestionCount: number;
  defaultDurationMinutes: number;
  showTimerDuringPractice: boolean;
  autoAddWrongQuestions: boolean;
  updatedAt: string;
}

export interface Subject {
  id: string;
  uid: string;
  name: string;
  code: string;
  description: string;
  color: string;
  targetQuestions: number;
  createdAt: string;
  updatedAt: string;
}

export interface Paper {
  id: string;
  uid: string;
  subjectId: string;
  subjectName: string;
  paperName: string;
  fileName: string;
  fileSizeBytes: number;
  pdfUrl: string;
  totalQuestions: number;
  hasAnswerKey: boolean;
  extractionStatus: PaperExtractionStatus;
  examYear: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PdfDocument {
  id: string;
  uid: string;
  fileName: string;
  fileSizeBytes: number;
  subjectId: string;
  subjectName: string;
  examYear: string;
  notes: string;
  extractionStatus: ExtractionStatus;
  createdAt: string;
}

export interface ExtractedQuestionDraft {
  tempId: string;
  questionNumber: number;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: 'A' | 'B' | 'C' | 'D' | '';
  explanation: string;
  answerConfidence: 'high' | 'uncertain';
  needsReview: boolean;
  reviewReason: string;
}

export interface Question {
  id: string;
  uid: string;
  paperId: string;
  questionNumber: number;
  subjectId: string;
  subjectName: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: -1 | 0 | 1 | 2 | 3;
  answerConfidence: AnswerConfidence;
  needsReview: boolean;
  explanation: string;
  difficulty: DifficultyLevel;
  sourceType: QuestionSourceType;
  examYear: string;
  wrongCount: number;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TestSession {
  id: string;
  uid: string;
  paperId: string;
  paperName: string;
  title: string;
  subjectId: string;
  subjectName: string;
  questionIds: string[];
  durationMinutes: number;
  mode: TestMode;
  status: TestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TestAttempt {
  id: string;
  uid: string;
  testId: string;
  paperId: string;
  paperName: string;
  testTitle: string;
  subjectId: string;
  subjectName: string;
  totalQuestions: number;
  totalMarks: number;
  score: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracyPercent: number;
  durationSeconds: number;
  completedAt: string;
}

export interface ActivityLog {
  id: string;
  uid: string;
  actionType: ActivityActionType;
  title: string;
  detail: string;
  createdAt: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export interface WorkspaceSnapshot {
  profile: UserProfile;
  preferences: UserPreferences;
  subjects: Subject[];
  papers: Paper[];
  pdfs: PdfDocument[];
  questions: Question[];
  tests: TestSession[];
  attempts: TestAttempt[];
  activities: ActivityLog[];
}
