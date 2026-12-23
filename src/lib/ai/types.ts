import type {
  AISettings,
  Exam,
  Question,
  RubricItem,
  StrictnessLevel,
} from '@/types/zangrade';

export interface ImagePayload {
  base64: string;
  mimeType: string;
  filename?: string;
}

export interface GradeSubmissionInput {
  exam: Exam;
  images: ImagePayload[];
  strictnessOverride?: StrictnessLevel;
  questionFilterId?: string; // for re-evaluate single question
  studentNameHint?: string;
}

export interface AIGradingOutput {
  student: {
    name: string;
    student_id: string | null;
    name_confidence: number;
    nim_confidence: number;
  };
  scope: string;
  ignored_sections: string[];
  transcription: string;
  uncertain_segments: string[];
  semantic_summary: Record<string, unknown>;
  rubric_scores: Array<{
    rubric_id?: string;
    criterion: string;
    question_label?: string;
    max_score: number;
    score: number;
    evidence: string[];
    confidence: number;
    status: 'met' | 'partial' | 'missing' | 'uncertain';
    box?: { x: number; y: number; w: number; h: number };
  }>;
  raw_score: number;
  reason: string;
  confidence: number;
  model_name: string;
}

export interface ExtractedQuestionDraft {
  questionNumber: string;
  topic: string;
  questionText: string;
  answerKey: string;
}

export interface ExtractedAnswerKeyDraft {
  questionNumber: string;
  answerKey: string;
}

export interface GeneratedRubricDraft {
  questionLabel: string;
  criterion: string;
  weight: number;
  expectedAnswer: string;
}

export interface GradingAIProvider {
  readonly providerName: AISettings['provider'];
  extractQuestions(params: {
    rawText?: string;
    image?: ImagePayload;
    courseName: string;
  }): Promise<ExtractedQuestionDraft[]>;
  extractAnswerKeys(params: {
    rawText?: string;
    image?: ImagePayload;
    courseName: string;
    questions: Array<{ questionNumber: string; topic: string; questionText: string }>;
  }): Promise<ExtractedAnswerKeyDraft[]>;
  generateRubrics(params: {
    courseName: string;
    questions: Question[];
  }): Promise<GeneratedRubricDraft[]>;
  gradeSubmission(input: GradeSubmissionInput): Promise<AIGradingOutput>;
}
