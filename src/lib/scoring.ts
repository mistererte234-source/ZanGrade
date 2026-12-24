import type { ExamStats, ScoringMode, Submission } from '@/types/zangrade';

/**
 * PRD §11 — Rubric Conversion Mode:
 * FinalScore = MinScore + (RawScore / 100 * (MaxScore - MinScore))
 */
export function convertRawToFinalScore(
  rawScore: number,
  minScore: number,
  maxScore: number,
  mode: ScoringMode = 'rubric_conversion'
): number {
  const clampedRaw = Math.max(0, Math.min(100, rawScore));
  if (mode === 'direct_score') {
    const clampedDirect = Math.max(minScore, Math.min(maxScore, rawScore));
    return Math.round(clampedDirect * 10) / 10;
  }
  const finalScore = minScore + (clampedRaw / 100) * (maxScore - minScore);
  return Math.round(finalScore * 10) / 10;
}

/**
 * Deterministic raw score (0..100) from rubric item scores.
 * Uses the exam's official total rubric weight when provided so omitted/skipped
 * rubric items count as 0 instead of inflating the score to 100.
 */
export function computeRawScoreFromRubrics(
  rubricScores: Array<{ score: number; max_score: number; rubric_id?: string }>,
  fallbackRawScore: number,
  expectedTotalWeight?: number
): number {
  if (!Array.isArray(rubricScores) || rubricScores.length === 0) {
    return Math.max(0, Math.min(100, Math.round(fallbackRawScore * 10) / 10));
  }
  const returnedMax = rubricScores.reduce(
    (acc, r) => acc + Math.max(0, Number(r.max_score) || 0),
    0
  );
  const officialTotal =
    typeof expectedTotalWeight === 'number' && expectedTotalWeight > 0
      ? expectedTotalWeight
      : returnedMax;
  const totalMax = Math.max(officialTotal, returnedMax);
  if (totalMax <= 0) {
    return Math.max(0, Math.min(100, Math.round(fallbackRawScore * 10) / 10));
  }
  const totalEarned = rubricScores.reduce((acc, r) => {
    const maxVal = Math.max(0, Number(r.max_score) || 0);
    const earnedVal = Math.max(0, Math.min(maxVal, Number(r.score) || 0));
    return acc + earnedVal;
  }, 0);
  return Math.round((totalEarned / totalMax) * 1000) / 10;
}

export function generatePolicyVersion(courseName: string): string {
  const year = new Date().getFullYear();
  const slug = courseName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  const seq = String(Math.floor(Math.random() * 900) + 100);
  return `GP-${year}-${slug || 'EXAM'}-${seq}`;
}

export function getConfidenceBadge(confidence: number): {
  level: 'high' | 'medium' | 'low';
  label: string;
} {
  if (confidence >= 0.9) {
    return { level: 'high', label: 'High Confidence' };
  }
  if (confidence >= 0.7) {
    return { level: 'medium', label: 'Review Recommended' };
  }
  return { level: 'low', label: 'Manual Review Required' };
}

export function computeExamStats(submissions: Submission[]): ExamStats {
  const total = submissions.length;
  const completed = submissions.filter((s) => s.status === 'completed').length;
  const needReview = submissions.filter((s) => s.status === 'review').length;
  const waiting = submissions.filter(
    (s) => s.status === 'waiting' || s.status === 'reading' || s.status === 'scoring'
  ).length;

  const scores = submissions
    .map((s) => s.gradingResult?.finalScore)
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v))
    .sort((a, b) => a - b);

  if (scores.length === 0) {
    return {
      total,
      completed,
      needReview,
      waiting,
      average: 0,
      median: 0,
      highest: 0,
      lowest: 0,
      distribution: [
        { label: '<60', count: 0 },
        { label: '60–69', count: 0 },
        { label: '70–79', count: 0 },
        { label: '80–89', count: 0 },
        { label: '90–100', count: 0 },
      ],
    };
  }

  const sum = scores.reduce((acc, v) => acc + v, 0);
  const average = Math.round((sum / scores.length) * 10) / 10;
  const mid = Math.floor(scores.length / 2);
  const median =
    scores.length % 2 === 0
      ? Math.round(((scores[mid - 1] + scores[mid]) / 2) * 10) / 10
      : scores[mid];

  const distribution = [
    { label: '<60', count: scores.filter((v) => v < 60).length },
    { label: '60–69', count: scores.filter((v) => v >= 60 && v < 70).length },
    { label: '70–79', count: scores.filter((v) => v >= 70 && v < 80).length },
    { label: '80–89', count: scores.filter((v) => v >= 80 && v < 90).length },
    { label: '90–100', count: scores.filter((v) => v >= 90).length },
  ];

  return {
    total,
    completed,
    needReview,
    waiting,
    average,
    median,
    highest: scores[scores.length - 1],
    lowest: scores[0],
    distribution,
  };
}
