import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { mutateDb, readDb } from '@/lib/db';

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
    };

    const updated = await mutateDb((db) => {
      const user = db.users.find((u) => u.id === userId);
      const subIdx = db.submissions.findIndex((s) => s.id === submissionId);
      if (subIdx === -1) return null;

      const sub = db.submissions[subIdx];
      const exam = db.exams.find((e) => e.id === sub.examId && e.userId === userId);
      if (!exam) return null;

      const now = new Date().toISOString();
      const actor = user ? `${user.name} (Dosen)` : 'Dosen';

      // Edit student identity (PRD §13)
      if (typeof body.studentName === 'string' && body.studentName.trim() !== '') {
        const prevName = sub.student.name;
        sub.student.name = body.studentName.trim();
        sub.student.nameConfidence = 1;
        if (sub.gradingResult && prevName !== sub.student.name) {
          sub.gradingResult.auditLog.push({
            id: `log_${crypto.randomUUID().slice(0, 8)}`,
            timestamp: now,
            actor,
            action: 'student_edited',
            detail: `Nama mahasiswa dikonfirmasi/diubah dari "${prevName}" menjadi "${sub.student.name}".`,
          });
        }
      }

      if (body.studentId !== undefined) {
        sub.student.studentId = body.studentId ? body.studentId.trim() : null;
        sub.student.nimConfidence = 1;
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

        if (prevScore !== clamped) {
          sub.gradingResult.auditLog.push({
            id: `log_${crypto.randomUUID().slice(0, 8)}`,
            timestamp: now,
            actor,
            action: 'manual_override',
            detail:
              body.overrideNote?.trim() ||
              `Score manually changed by lecturer (${prevScore} → ${clamped}).`,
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

      sub.updatedAt = now;
      db.submissions[subIdx] = sub;
      return sub;
    });

    if (!updated) {
      return NextResponse.json({ error: 'Submission tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ submission: updated });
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
  const deleted = await mutateDb((db) => {
    const sub = db.submissions.find((s) => s.id === submissionId);
    if (!sub) return false;
    const owns = db.exams.some((e) => e.id === sub.examId && e.userId === userId);
    if (!owns) return false;
    db.submissions = db.submissions.filter((s) => s.id !== submissionId);
    return true;
  });

  if (!deleted) {
    return NextResponse.json({ error: 'Submission tidak ditemukan.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
