import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { readDb } from '@/lib/db';
import { extractOperatorFromRequest } from '@/lib/operator';
import { listExamPresence, removePresence, upsertPresence } from '@/lib/presence';
import type { PresenceOperator } from '@/types/zangrade';

const VALID_ACTIVITIES = new Set<PresenceOperator['activity']>([
  'rekap',
  'capture',
  'upload',
  'rubrik',
  'student',
]);

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const examId = (searchParams.get('examId') || '').trim();
  if (!examId) {
    return NextResponse.json({ error: 'examId wajib diisi.' }, { status: 400 });
  }

  const operators = listExamPresence(userId, examId);
  return NextResponse.json({ operators });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      examId?: string;
      submissionId?: string;
      activity?: PresenceOperator['activity'];
      studentName?: string;
    };

    const examId = (body.examId || '').trim();
    if (!examId) {
      return NextResponse.json({ error: 'examId wajib diisi.' }, { status: 400 });
    }

    const db = await readDb();
    const user = db.users.find((u) => u.id === userId);
    const exam = db.exams.find((e) => e.id === examId && e.userId === userId);
    if (!exam) {
      return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
    }

    const { operatorId, operatorName } = extractOperatorFromRequest(req, user?.name);
    const activity: PresenceOperator['activity'] =
      body.activity && VALID_ACTIVITIES.has(body.activity) ? body.activity : 'rekap';

    const operators = upsertPresence({
      operatorId,
      operatorName,
      userId,
      examId,
      submissionId: body.submissionId ? body.submissionId.trim() : undefined,
      activity,
      studentName: body.studentName ? body.studentName.trim().slice(0, 60) : undefined,
    });

    const examSubs = db.submissions.filter((s) => s.examId === examId);
    let latestSubmissionUpdatedAt = exam.updatedAt;
    for (const s of examSubs) {
      if (s.updatedAt > latestSubmissionUpdatedAt) {
        latestSubmissionUpdatedAt = s.updatedAt;
      }
    }

    return NextResponse.json({
      operators,
      syncMeta: {
        submissionCount: examSubs.length,
        examUpdatedAt: exam.updatedAt,
        latestUpdatedAt: latestSubmissionUpdatedAt,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Gagal memperbarui presence.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { operatorId } = extractOperatorFromRequest(req);
  if (operatorId && operatorId !== 'op_unknown') {
    removePresence(userId, operatorId);
  }
  return NextResponse.json({ ok: true });
}
