export type AIProviderType = 'mock' | 'gemini' | 'openai' | 'claude';

export type StrictnessLevel = 'lenient' | 'balanced' | 'strict';

export type ScoringMode = 'rubric_conversion' | 'direct_score';

export type SubmissionStatus =
  | 'waiting'
  | 'reading'
  | 'scoring'
  | 'review'
  | 'completed'
  | 'error';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'lecturer' | 'coordinator' | 'assistant' | 'admin';
  institution?: string;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: User['role'];
  institution?: string;
  createdAt: string;
}

export interface TopicScope {
  id: string;
  name: string;
  activeForGrading: boolean;
}

export interface Question {
  id: string;
  examId: string;
  questionNumber: string;
  topic: string;
  questionText: string;
  answerKey: string;
  activeForGrading: boolean;
}

export interface RubricItem {
  id: string;
  examId: string;
  questionId?: string;
  questionLabel?: string;
  criterion: string;
  weight: number; // total across active rubrics = 100
  expectedAnswer: string;
}

export interface CalibrationSample {
  id: string;
  submissionId: string;
  studentName: string;
  lecturerScore: number;
  notes?: string;
}

export interface RosterStudent {
  nim: string;
  name: string;
  group?: string; // e.g., "Kelas 1" | "Kelas 2"
}

export interface Exam {
  id: string;
  userId: string;
  courseName: string;
  examName: string;
  semester: string;
  className: string;
  lecturer: string;
  minScore: number;
  maxScore: number;
  scoringMode: ScoringMode;
  strictness: StrictnessLevel;
  scopeInstruction: string;
  topics: TopicScope[];
  questions: Question[];
  rubrics: RubricItem[];
  gradingPolicyVersion: string;
  standardLocked: boolean;
  calibrationSamples: CalibrationSample[];
  roster?: RosterStudent[];
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: string;
  name: string;
  studentId: string | null; // NIM
  className: string;
  nameConfidence: number; // 0-1
  nimConfidence: number; // 0-1
}

export interface EvidenceRegion {
  quote: string;
  // Normalized 0..1 bounding box estimate for visual highlight on sheet
  box?: { x: number; y: number; w: number; h: number };
}

export interface RubricScore {
  id: string;
  rubricId: string;
  criterion: string;
  questionLabel?: string;
  maxScore: number;
  score: number;
  evidence: string[];
  evidenceRegions?: EvidenceRegion[];
  confidence: number; // 0-1
  status: 'met' | 'partial' | 'missing' | 'uncertain';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: 'ai_graded' | 'manual_override' | 're_evaluated' | 'student_edited';
  detail: string;
  previousScore?: number;
  newScore?: number;
}

export interface GradingResult {
  id: string;
  submissionId: string;
  scope: string;
  ignoredSections: string[];
  semanticSummary: Record<string, unknown>;
  rubricScores: RubricScore[];
  rawScore: number; // 0-100
  aiScore: number; // converted to minScore..maxScore
  finalScore: number; // initially = aiScore, editable by lecturer
  isManuallyOverridden: boolean;
  reason: string;
  confidence: number; // 0-1
  modelName: string;
  provider: AIProviderType;
  gradingPolicyVersion: string;
  strictnessUsed: StrictnessLevel;
  auditLog: AuditLogEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionPage {
  id: string;
  pageNumber: number;
  originalUrl: string; // /api/files/...
  enhancedUrl: string; // /api/files/...
  mimeType: string;
}

export interface Submission {
  id: string;
  examId: string;
  student: Student;
  pages: SubmissionPage[];
  transcription: string;
  uncertainSegments: string[];
  status: SubmissionStatus;
  aiConfidence: number; // 0-1
  needReviewReason?: string;
  uploadedBy?: string;
  lastEditedBy?: string;
  gradingResult?: GradingResult;
  createdAt: string;
  updatedAt: string;
}

export interface PresenceOperator {
  operatorId: string;
  operatorName: string;
  userId: string;
  examId: string;
  submissionId?: string;
  activity: 'rekap' | 'capture' | 'upload' | 'rubrik' | 'student';
  studentName?: string;
  lastSeenAt: number;
}

export interface AISettings {
  provider: AIProviderType;
  model: string;
  temperature: number;
  geminiApiKey?: string;
  openaiApiKey?: string;
  claudeApiKey?: string;
}

export interface DatabaseSchema {
  users: User[];
  exams: Exam[];
  submissions: Submission[];
  settingsByUser: Record<string, AISettings>;
}

export interface ExamStats {
  total: number;
  completed: number;
  needReview: number;
  waiting: number;
  average: number;
  median: number;
  highest: number;
  lowest: number;
  distribution: { label: string; count: number }[];
}
