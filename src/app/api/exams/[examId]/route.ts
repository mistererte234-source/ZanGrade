import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { mutateDb, readDb } from '@/lib/db';
import { computeExamStats } from '@/lib/scoring';
import { listExamPresence } from '@/lib/presence';
import { deleteExamFiles } from '@/lib/storage';
import type { Exam } from '@/types/zangrade';

export async function GET(
  _req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { examId } = await context.params;
  const db = await readDb();
  const exam = db.exams.find((e) => e.id === examId && e.userId === userId);
  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  const submissions = db.submissions
    .filter((s) => s.examId === exam.id)
    .sort((a, b) => {
      const sa = a.gradingResult?.finalScore ?? 999;
      const sb = b.gradingResult?.finalScore ?? 999;
      return sa - sb; // PRD §23 default: nilai terendah -> tertinggi
    });

  return NextResponse.json({
    exam,
    submissions,
    stats: computeExamStats(submissions),
    operators: listExamPresence(userId, exam.id),
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { examId } = await context.params;
  try {
    const body = (await req.json()) as Partial<Exam> & {
      expectedUpdatedAt?: string;
      forceOverwrite?: boolean;
    };

    const outcome = await mutateDb(
      (
        db
      ):
        | { status: 'not_found' }
        | { status: 'conflict'; current: Exam }
        | { status: 'ok'; exam: Exam } => {
        const idx = db.exams.findIndex((e) => e.id === examId && e.userId === userId);
        if (idx === -1) return { status: 'not_found' };
        const current = db.exams[idx];

        if (
          body.expectedUpdatedAt &&
          !body.forceOverwrite &&
          current.updatedAt !== body.expectedUpdatedAt
        ) {
          return { status: 'conflict', current };
        }

        const { expectedUpdatedAt: _exp, forceOverwrite: _force, ...patchFields } = body;
        void _exp;
        void _force;

        const next: Exam = {
          ...current,
          ...patchFields,
          id: current.id,
          userId: current.userId,
          createdAt: current.createdAt,
          updatedAt: new Date().toISOString(),
        };
        db.exams[idx] = next;
        return { status: 'ok', exam: next };
      }
    );

    if (outcome.status === 'not_found') {
      return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
    }
    if (outcome.status === 'conflict') {
      return NextResponse.json(
        {
          error: 'Pengaturan ujian baru saja diubah oleh penilai lain.',
          code: 'CONFLICT',
          currentExam: outcome.current,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ exam: outcome.exam });
  } catch (err) {
    console.error('Update exam error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui ujian.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { examId } = await context.params;
  const deleted = await mutateDb((db) => {
    const exists = db.exams.some((e) => e.id === examId && e.userId === userId);
    if (!exists) return false;
    db.exams = db.exams.filter((e) => e.id !== examId);
    db.submissions = db.submissions.filter((s) => s.examId !== examId);
    return true;
  });

  if (!deleted) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  // PRD §49: Permanently delete exam & private images
  await deleteExamFiles(examId);
  return NextResponse.json({ ok: true });
}
