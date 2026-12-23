import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { getDefaultAISettings, mutateDb, readDb } from '@/lib/db';
import { resolveAIProvider } from '@/lib/ai';
import type { ImagePayload } from '@/lib/ai/types';
import { convertRawToFinalScore } from '@/lib/scoring';
import { getExtFromMime, savePrivateFile } from '@/lib/storage';
import type { GradingResult, Submission, SubmissionPage } from '@/types/zangrade';

interface IncomingPage {
  originalBase64: string; // raw base64 without data: prefix
  enhancedBase64?: string;
  mimeType: string;
  filename: string;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { examId } = await context.params;

  try {
    const body = (await req.json()) as {
      pages?: IncomingPage[];
      studentNameHint?: string;
      nimHint?: string;
    };

    const incomingPages = body.pages || [];
    if (incomingPages.length === 0) {
      return NextResponse.json(
        { error: 'Minimal satu foto/halaman lembar jawaban wajib diunggah.' },
        { status: 400 }
      );
    }

    const db = await readDb();
    const exam = db.exams.find((e) => e.id === examId && e.userId === userId);
    if (!exam) {
      return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
    }

    const settings = db.settingsByUser[userId] || getDefaultAISettings();
    const { provider } = resolveAIProvider(settings);

    const submissionId = `sub_${crypto.randomUUID().slice(0, 12)}`;
    const studentId = `stu_${crypto.randomUUID().slice(0, 10)}`;
    const savedPages: SubmissionPage[] = [];
    const aiImages: ImagePayload[] = [];

    for (let i = 0; i < incomingPages.length; i++) {
      const p = incomingPages[i];
      const ext = getExtFromMime(p.mimeType || 'image/jpeg');
      const origBuf = Buffer.from(p.originalBase64, 'base64');
      const enhBuf = p.enhancedBase64
        ? Buffer.from(p.enhancedBase64, 'base64')
        : origBuf;

      const origSaved = await savePrivateFile({
        examId: exam.id,
        studentId,
        variant: 'original',
        filename: `page-${i + 1}${ext}`,
        buffer: origBuf,
      });

      const enhSaved = await savePrivateFile({
        examId: exam.id,
        studentId,
        variant: 'enhanced',
        filename: `page-${i + 1}${ext}`,
        buffer: enhBuf,
      });

      savedPages.push({
        id: `pg_${submissionId}_${i + 1}`,
        pageNumber: i + 1,
        originalUrl: origSaved.apiUrl,
        enhancedUrl: enhSaved.apiUrl,
        mimeType: p.mimeType || 'image/jpeg',
      });

      // PRD §14: send enhanced (and original if needed) to multimodal model
      aiImages.push({
        base64: p.enhancedBase64 || p.originalBase64,
        mimeType: p.mimeType || 'image/jpeg',
        filename: p.filename,
      });
    }

    // Run 7-stage AI grading pipeline
    const aiOutput = await provider.gradeSubmission({
      exam,
      images: aiImages,
      studentNameHint: body.studentNameHint,
    });

    const aiScore = convertRawToFinalScore(
      aiOutput.raw_score,
      exam.minScore,
      exam.maxScore,
      exam.scoringMode
    );

    const now = new Date().toISOString();
    const confidence = Math.max(0, Math.min(1, aiOutput.confidence ?? 0.85));
    const nameConfidence = Math.max(
      0,
      Math.min(1, aiOutput.student?.name_confidence ?? confidence)
    );
    const nimConfidence = Math.max(
      0,
      Math.min(1, aiOutput.student?.nim_confidence ?? confidence)
    );

    const reviewReasons: string[] = [];
    if (confidence < 0.8) reviewReasons.push(`AI Confidence ${Math.round(confidence * 100)}%`);
    if (aiScore < 70) reviewReasons.push(`Nilai < 70 (${aiScore})`);
    if (nameConfidence < 0.75) reviewReasons.push('Nama mahasiswa perlu konfirmasi');
    if ((aiOutput.uncertain_segments || []).length > 0) {
      reviewReasons.push('Ada bagian tulisan kurang terbaca');
    }

    const status = reviewReasons.length > 0 ? 'review' : 'completed';

    const gradingResult: GradingResult = {
      id: `gr_${crypto.randomUUID().slice(0, 12)}`,
      submissionId,
      scope:
        aiOutput.scope ||
        exam.topics
          .filter((t) => t.activeForGrading)
          .map((t) => t.name)
          .join(', '),
      ignoredSections:
        aiOutput.ignored_sections ||
        exam.topics.filter((t) => !t.activeForGrading).map((t) => t.name),
      semanticSummary: aiOutput.semantic_summary || {},
      rubricScores: (aiOutput.rubric_scores || []).map((rs, idx) => ({
        id: `rs_${submissionId}_${idx}`,
        rubricId: rs.rubric_id || exam.rubrics[idx]?.id || `rub_${idx}`,
        criterion: rs.criterion,
        questionLabel: rs.question_label || exam.rubrics[idx]?.questionLabel,
        maxScore: rs.max_score,
        score: rs.score,
        evidence: Array.isArray(rs.evidence) ? rs.evidence : [],
        evidenceRegions: rs.box
          ? [{ quote: rs.evidence?.[0] || rs.criterion, box: rs.box }]
          : undefined,
        confidence: rs.confidence ?? confidence,
        status: rs.status || 'met',
      })),
      rawScore: aiOutput.raw_score,
      aiScore,
      finalScore: aiScore,
      isManuallyOverridden: false,
      reason: aiOutput.reason || 'Dinilai berdasarkan rubrik yang berlaku.',
      confidence,
      modelName: aiOutput.model_name || settings.model,
      provider: provider.providerName,
      gradingPolicyVersion: exam.gradingPolicyVersion,
      strictnessUsed: exam.strictness,
      auditLog: [
        {
          id: `log_${crypto.randomUUID().slice(0, 8)}`,
          timestamp: now,
          actor: `ZanGrade AI (${aiOutput.model_name || provider.providerName})`,
          action: 'ai_graded',
          detail: `Dinilai dengan policy ${exam.gradingPolicyVersion} (strictness: ${exam.strictness}).`,
          newScore: aiScore,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const submission: Submission = {
      id: submissionId,
      examId: exam.id,
      student: {
        id: studentId,
        name:
          (body.studentNameHint || '').trim() ||
          aiOutput.student?.name ||
          'Mahasiswa Tanpa Nama',
        studentId: (body.nimHint || '').trim() || aiOutput.student?.student_id || null,
        className: exam.className,
        nameConfidence,
        nimConfidence,
      },
      pages: savedPages,
      transcription: aiOutput.transcription || '',
      uncertainSegments: aiOutput.uncertain_segments || [],
      status,
      aiConfidence: confidence,
      needReviewReason: reviewReasons.length > 0 ? reviewReasons.join(' • ') : undefined,
      gradingResult,
      createdAt: now,
      updatedAt: now,
    };

    await mutateDb((draft) => {
      draft.submissions.push(submission);
    });

    return NextResponse.json({ submission }, { status: 201 });
  } catch (err) {
    console.error('Upload & grade submission error:', err);
    const message =
      err instanceof Error ? err.message : 'Gagal memproses dan menilai lembar jawaban.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
