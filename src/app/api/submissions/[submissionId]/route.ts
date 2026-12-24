import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { mutateDb, readDb } from '@/lib/db';
import { extractOperatorFromRequest } from '@/lib/operator';
import { deleteStudentFiles } from '@/lib/storage';
import type { Submission } from '@/types/zangrade';

export async function GET(
  _req: Request,
  context: { params: Promise<{ submissionId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { submissionId } = await context.params;
  const db = await readDb();
  const submission = db.submissions.find((s) => s.id === submissionId);
  if (!submission) {
    return NextResponse.json({ error: 'Data mahasiswa tidak ditemukan.' }, { status: 404 });
  }

  const exam = db.exams.find((e) => e.id === submission.examId && e.userId === userId);
  if (!exam) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.json({ submission, exam });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ submissionId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { submissionId } = await context.params;

  try {
    const body = (await req.json()) as {
      studentName?: string;
      studentId?: string | null;
      finalScore?: number;
      reason?: string;
      overrideNote?: string;
      markCompleted?: boolean;
      expectedUpdatedAt?: string;
      forceOverwrite?: boolean;
    };

    const outcome = await mutateDb(
      (
        db
      ):
        | { status: 'not_found' }
        | { status: 'conflict'; current: Submission }
        | { status: 'ok'; submission: Submission } => {
        const user = db.users.find((u) => u.id === userId);
        const subIdx = db.submissions.findIndex((s) => s.id === submissionId);
        if (subIdx === -1) return { status: 'not_found' };

        const sub = db.submissions[subIdx];
        const exam = db.exams.find((e) => e.id === sub.examId && e.userId === userId);
        if (!exam) return { status: 'not_found' };

        const isStale =
          Boolean(body.expectedUpdatedAt) && sub.updatedAt !== body.expectedUpdatedAt;
        if (isStale && !body.forceOverwrite) {
          return { status: 'conflict', current: sub };
        }

        const now = new Date().toISOString();
        const { operatorName, auditActor } = extractOperatorFromRequest(req, user?.name);
        const forceSuffix = isStale && body.forceOverwrite ? ' [Timpa Konflik]' : '';

        // Edit student identity (PRD §13)
        if (typeof body.studentName === 'string' && body.studentName.trim() !== '') {
          const prevName = sub.student.name;
          sub.student.name = body.studentName.trim();
          sub.student.nameConfidence = 1;
          if (sub.gradingResult && prevName !== sub.student.name) {
            sub.gradingResult.auditLog.push({
              id: `log_${crypto.randomUUID().slice(0, 8)}`,
              timestamp: now,
              actor: auditActor,
              action: 'student_edited',
              detail: `Nama mahasiswa dikonfirmasi/diubah dari "${prevName}" menjadi "${sub.student.name}".${forceSuffix}`,
            });
          }
        }

        if (body.studentId !== undefined) {
          const nextNim = body.studentId ? body.studentId.trim() : null;
          if (sub.student.studentId !== nextNim) {
            const prevNim = sub.student.studentId || 'Kosong';
            sub.student.studentId = nextNim;
            sub.student.nimConfidence = 1;
            if (sub.gradingResult) {
              sub.gradingResult.auditLog.push({
                id: `log_${crypto.randomUUID().slice(0, 8)}`,
                timestamp: now,
                actor: auditActor,
                action: 'student_edited',
                detail: `NIM diubah dari "${prevNim}" menjadi "${nextNim || 'Kosong'}".${forceSuffix}`,
              });
            }
          }
        }

        // Manual Score Override (PRD §19)
        if (typeof body.finalScore === 'number' && sub.gradingResult) {
          const clamped = Math.max(
            exam.minScore,
            Math.min(exam.maxScore, Math.round(body.finalScore * 10) / 10)
          );
          const prevScore = sub.gradingResult.finalScore;
          sub.gradingResult.finalScore = clamped;
          sub.gradingResult.isManuallyOverridden = clamped !== sub.gradingResult.aiScore;
          sub.gradingResult.updatedAt = now;

          if (prevScore !== clamped || (isStale && body.forceOverwrite)) {
            sub.gradingResult.auditLog.push({
              id: `log_${crypto.randomUUID().slice(0, 8)}`,
              timestamp: now,
              actor: auditActor,
              action: 'manual_override',
              detail:
                (body.overrideNote?.trim() ||
                  `Nilai diubah manual (${prevScore} → ${clamped}).`) + forceSuffix,
              previousScore: prevScore,
              newScore: clamped,
            });
          }
        }

        if (typeof body.reason === 'string' && sub.gradingResult) {
          sub.gradingResult.reason = body.reason.trim();
          sub.gradingResult.updatedAt = now;
        }

        if (body.markCompleted) {
          sub.status = 'completed';
          sub.needReviewReason = undefined;
        }

        sub.lastEditedBy = operatorName;
        sub.updatedAt = now;
        db.submissions[subIdx] = sub;
        return { status: 'ok', submission: sub };
      }
    );

    if (outcome.status === 'not_found') {
      return NextResponse.json({ error: 'Submission tidak ditemukan.' }, { status: 404 });
    }

    if (outcome.status === 'conflict') {
      const editor = outcome.current.lastEditedBy || 'penilai lain';
      return NextResponse.json(
        {
          error: `Data mahasiswa ini baru saja diperbarui oleh ${editor}. Muat ulang data terbaru atau pilih timpa perubahan.`,
          code: 'CONFLICT',
          currentSubmission: outcome.current,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ submission: outcome.submission });
  } catch (err) {
    console.error('Update submission error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan perubahan.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ submissionId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { submissionId } = await context.params;
  const deletedInfo = await mutateDb((db) => {
    const sub = db.submissions.find((s) => s.id === submissionId);
    if (!sub) return null;
    const owns = db.exams.some((e) => e.id === sub.examId && e.userId === userId);
    if (!owns) return null;
    db.submissions = db.submissions.filter((s) => s.id !== submissionId);
    return { examId: sub.examId, studentId: sub.student.id };
  });

  if (!deletedInfo) {
    return NextResponse.json({ error: 'Submission tidak ditemukan.' }, { status: 404 });
  }

  await deleteStudentFiles(deletedInfo.examId, deletedInfo.studentId);
  return NextResponse.json({ ok: true });
}
