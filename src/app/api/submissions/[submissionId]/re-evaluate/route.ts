import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { getDefaultAISettings, mutateDb, readDb } from '@/lib/db';
import { resolveAIProvider } from '@/lib/ai';
import type { ImagePayload } from '@/lib/ai/types';
import { computeRawScoreFromRubrics, convertRawToFinalScore } from '@/lib/scoring';
import { extractOperatorFromRequest } from '@/lib/operator';
import { readPrivateFileByApiUrl } from '@/lib/storage';
import type { StrictnessLevel, Submission } from '@/types/zangrade';

/**
 * PRD §20 — Re-evaluate:
 * Options: stricter, lenient, latest_rubric, or specific questionFilterId
 */
export async function POST(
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
      mode?: 'strict' | 'lenient' | 'balanced' | 'latest_rubric';
      questionFilterId?: string;
      expectedUpdatedAt?: string;
      forceOverwrite?: boolean;
    };

    const db = await readDb();
    const user = db.users.find((u) => u.id === userId);
    const { operatorName } = extractOperatorFromRequest(req, user?.name);
    const submission = db.submissions.find((s) => s.id === submissionId);
    if (!submission) {
      return NextResponse.json({ error: 'Submission tidak ditemukan.' }, { status: 404 });
    }

    const exam = db.exams.find((e) => e.id === submission.examId && e.userId === userId);
    if (!exam) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (
      body.expectedUpdatedAt &&
      !body.forceOverwrite &&
      submission.updatedAt !== body.expectedUpdatedAt
    ) {
      const editor = submission.lastEditedBy || 'penilai lain';
      return NextResponse.json(
        {
          error: `Data mahasiswa ini baru saja diubah oleh ${editor}. Muat data terbaru dulu sebelum evaluasi ulang.`,
          code: 'CONFLICT',
          currentSubmission: submission,
        },
        { status: 409 }
      );
    }

    const settings = db.settingsByUser[userId] || getDefaultAISettings();
    const { provider } = resolveAIProvider(settings);

    const images: ImagePayload[] = [];
    for (const page of submission.pages) {
      const file = await readPrivateFileByApiUrl(page.enhancedUrl || page.originalUrl);
      if (file) {
        images.push({
          base64: file.buffer.toString('base64'),
          mimeType: file.mimeType,
          filename: submission.student.name,
        });
      }
    }

    const strictness: StrictnessLevel =
      body.mode === 'strict'
        ? 'strict'
        : body.mode === 'lenient'
          ? 'lenient'
          : body.mode === 'balanced'
            ? 'balanced'
            : exam.strictness;

    const aiOutput = await provider.gradeSubmission({
      exam,
      images,
      strictnessOverride: strictness,
      questionFilterId: body.questionFilterId,
      studentNameHint: submission.student.name,
    });

    const relevantRubrics = body.questionFilterId
      ? exam.rubrics.filter((r) => r.questionId === body.questionFilterId)
      : exam.rubrics;
    const officialTotalWeight = relevantRubrics.reduce(
      (acc, r) => acc + (Number(r.weight) || 0),
      0
    );
    const deterministicRaw = computeRawScoreFromRubrics(
      aiOutput.rubric_scores || [],
      aiOutput.raw_score,
      officialTotalWeight
    );

    const newAiScore = convertRawToFinalScore(
      deterministicRaw,
      exam.minScore,
      exam.maxScore,
      exam.scoringMode
    );

    const now = new Date().toISOString();
    const outcome = await mutateDb(
      (
        draft
      ):
        | { status: 'not_found' }
        | { status: 'conflict'; current: Submission }
        | { status: 'ok'; submission: Submission } => {
        const idx = draft.submissions.findIndex((s) => s.id === submissionId);
        if (idx === -1) return { status: 'not_found' };
        const target = draft.submissions[idx];

        if (
          body.expectedUpdatedAt &&
          !body.forceOverwrite &&
          target.updatedAt !== body.expectedUpdatedAt
        ) {
          return { status: 'conflict', current: target };
        }

        const prevScore = target.gradingResult?.finalScore;
        const prevAudit = target.gradingResult?.auditLog || [];

        const modeLabel = body.questionFilterId
          ? `Evaluasi ulang khusus 1 soal`
          : body.mode === 'strict'
            ? 'Re-evaluate: Lebih ketat (Strict)'
            : body.mode === 'lenient'
              ? 'Re-evaluate: Lebih toleran (Lenient)'
              : 'Re-evaluate: Menggunakan rubrik terbaru';

        target.aiConfidence = aiOutput.confidence ?? target.aiConfidence;
        target.transcription = aiOutput.transcription || target.transcription;
        target.uncertainSegments = aiOutput.uncertain_segments || [];
        target.gradingResult = {
          id: target.gradingResult?.id || `gr_${crypto.randomUUID().slice(0, 12)}`,
          submissionId: target.id,
          scope: aiOutput.scope || target.gradingResult?.scope || '',
          ignoredSections: aiOutput.ignored_sections || [],
          semanticSummary: aiOutput.semantic_summary || {},
          rubricScores: (aiOutput.rubric_scores || []).map((rs, i) => ({
            id: `rs_${target.id}_${i}`,
            rubricId: rs.rubric_id || exam.rubrics[i]?.id || `rub_${i}`,
            criterion: rs.criterion,
            questionLabel: rs.question_label || exam.rubrics[i]?.questionLabel,
            maxScore: rs.max_score,
            score: rs.score,
            evidence: Array.isArray(rs.evidence) ? rs.evidence : [],
            evidenceRegions: rs.box
              ? [{ quote: rs.evidence?.[0] || rs.criterion, box: rs.box }]
              : undefined,
            confidence: rs.confidence ?? target.aiConfidence,
            status: rs.status || 'met',
          })),
          rawScore: deterministicRaw,
          aiScore: newAiScore,
          finalScore: newAiScore,
          isManuallyOverridden: false,
          reason: aiOutput.reason,
          confidence: aiOutput.confidence ?? target.aiConfidence,
          modelName: aiOutput.model_name || settings.model,
          provider: provider.providerName,
          gradingPolicyVersion: exam.gradingPolicyVersion,
          strictnessUsed: strictness,
          auditLog: [
            ...prevAudit,
            {
              id: `log_${crypto.randomUUID().slice(0, 8)}`,
              timestamp: now,
              actor: `ZanGrade AI (${aiOutput.model_name || provider.providerName}) • via ${operatorName}`,
              action: 're_evaluated',
              detail: modeLabel,
              previousScore: prevScore,
              newScore: newAiScore,
            },
          ],
          createdAt: target.gradingResult?.createdAt || now,
          updatedAt: now,
        };
        target.status = target.aiConfidence < 0.8 || newAiScore < 70 ? 'review' : 'completed';
        target.lastEditedBy = operatorName;
        target.updatedAt = now;
        draft.submissions[idx] = target;
        return { status: 'ok', submission: target };
      }
    );

    if (outcome.status === 'not_found') {
      return NextResponse.json({ error: 'Submission tidak ditemukan.' }, { status: 404 });
    }
    if (outcome.status === 'conflict') {
      const editor = outcome.current.lastEditedBy || 'penilai lain';
      return NextResponse.json(
        {
          error: `Sementara AI mengevaluasi, ${editor} baru saja mengubah data mahasiswa ini. Muat ulang agar nilai tidak tertimpa.`,
          code: 'CONFLICT',
          currentSubmission: outcome.current,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ submission: outcome.submission });
  } catch (err) {
    console.error('Re-evaluate error:', err);
    const message = err instanceof Error ? err.message : 'Gagal mengevaluasi ulang.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
