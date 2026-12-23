import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { mutateDb, readDb } from '@/lib/db';
import { computeExamStats, generatePolicyVersion } from '@/lib/scoring';
import type { Exam, Question, RubricItem, TopicScope } from '@/types/zangrade';

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await readDb();
  const exams = db.exams
    .filter((e) => e.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((exam) => {
      const subs = db.submissions.filter((s) => s.examId === exam.id);
      return {
        ...exam,
        stats: computeExamStats(subs),
      };
    });

  return NextResponse.json({ exams });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      courseName?: string;
      examName?: string;
      semester?: string;
      className?: string;
      lecturer?: string;
      minScore?: number;
      maxScore?: number;
      scoringMode?: Exam['scoringMode'];
      strictness?: Exam['strictness'];
      scopeInstruction?: string;
      topics?: Array<{ id?: string; name: string; activeForGrading: boolean }>;
      questions?: Array<{
        id?: string;
        questionNumber: string;
        topic: string;
        questionText: string;
        answerKey: string;
        activeForGrading?: boolean;
      }>;
      rubrics?: Array<{
        id?: string;
        questionId?: string;
        questionLabel?: string;
        criterion: string;
        weight: number;
        expectedAnswer: string;
      }>;
      standardLocked?: boolean;
    };

    const courseName = (body.courseName || '').trim();
    const examName = (body.examName || '').trim();
    if (!courseName || !examName) {
      return NextResponse.json(
        { error: 'Nama mata kuliah dan nama ujian wajib diisi.' },
        { status: 400 }
      );
    }

    const examId = `exam_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    const topics: TopicScope[] = (body.topics || []).map((t, idx) => ({
      id: t.id || `top_${idx + 1}_${crypto.randomUUID().slice(0, 6)}`,
      name: t.name.trim(),
      activeForGrading: Boolean(t.activeForGrading),
    }));

    const activeTopicSet = new Set(
      topics.filter((t) => t.activeForGrading).map((t) => t.name.toLowerCase())
    );

    const questions: Question[] = (body.questions || []).map((q, idx) => ({
      id: q.id || `q_${idx + 1}_${crypto.randomUUID().slice(0, 6)}`,
      examId,
      questionNumber: q.questionNumber || String(idx + 1),
      topic: q.topic || courseName,
      questionText: q.questionText,
      answerKey: q.answerKey || '',
      activeForGrading:
        typeof q.activeForGrading === 'boolean'
          ? q.activeForGrading
          : topics.length === 0 || activeTopicSet.has((q.topic || '').toLowerCase()),
    }));

    const rubrics: RubricItem[] = (body.rubrics || []).map((r, idx) => ({
      id: r.id || `rub_${idx + 1}_${crypto.randomUUID().slice(0, 6)}`,
      examId,
      questionId: r.questionId,
      questionLabel: r.questionLabel,
      criterion: r.criterion,
      weight: Number(r.weight) || 0,
      expectedAnswer: r.expectedAnswer || '',
    }));

    const exam: Exam = {
      id: examId,
      userId,
      courseName,
      examName,
      semester: (body.semester || 'Genap 2025/2026').trim(),
      className: (body.className || 'Kelas A').trim(),
      lecturer: (body.lecturer || 'Dosen Pengampu').trim(),
      minScore: Number.isFinite(body.minScore) ? Number(body.minScore) : 50,
      maxScore: Number.isFinite(body.maxScore) ? Number(body.maxScore) : 100,
      scoringMode: body.scoringMode || 'rubric_conversion',
      strictness: body.strictness || 'balanced',
      scopeInstruction: (body.scopeInstruction || '').trim(),
      topics,
      questions,
      rubrics,
      gradingPolicyVersion: generatePolicyVersion(courseName),
      standardLocked: Boolean(body.standardLocked ?? true),
      calibrationSamples: [],
      createdAt: now,
      updatedAt: now,
    };

    await mutateDb((db) => {
      db.exams.push(exam);
    });

    return NextResponse.json({ exam }, { status: 201 });
  } catch (err) {
    console.error('Create exam error:', err);
    return NextResponse.json({ error: 'Gagal membuat sesi ujian.' }, { status: 500 });
  }
}
