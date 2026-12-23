import type {
  AIGradingOutput,
  ExtractedAnswerKeyDraft,
  ExtractedQuestionDraft,
  GeneratedRubricDraft,
  GradeSubmissionInput,
  GradingAIProvider,
} from './types';
import type { Question } from '@/types/zangrade';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function deriveStudentNameFromFilename(filename?: string, hint?: string): string {
  if (hint && hint.trim().length > 1) return hint.trim();
  if (!filename) return 'Mahasiswa Tanpa Nama';
  const base = filename
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(img|photo|scan|page|lembar|jawaban|wa|whatsapp|image)\b/gi, '')
    .replace(/\d{6,}/g, '')
    .trim();
  if (base.length >= 3) {
    return base
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }
  const sampleNames = [
    'Rizky Ananda Pratama',
    'Siti Nurhaliza',
    'Farhan Hakim',
    'Nadya Puspita',
    'Bagas Kurniawan',
    'Tiara Larasati',
    'Kevin Mahendra',
    'Zahra Aulia',
  ];
  return sampleNames[hashString(filename) % sampleNames.length];
}

export class MockGradingProvider implements GradingAIProvider {
  readonly providerName = 'mock' as const;

  async extractQuestions(params: {
    rawText?: string;
    courseName: string;
  }): Promise<ExtractedQuestionDraft[]> {
    const raw = (params.rawText || '').trim();
    if (raw.length > 0) {
      // Parse numbered questions from raw text cleanly
      const blocks = raw
        .split(/\n(?=\s*(?:soal\s*)?\d+[.)]\s+)/i)
        .map((b) => b.trim())
        .filter(Boolean);

      if (blocks.length > 0) {
        return blocks.map((block, idx) => {
          const numMatch = block.match(/^(?:soal\s*)?(\d+)[.)]\s*/i);
          const questionNumber = numMatch ? numMatch[1] : String(idx + 1);
          const cleanText = block.replace(/^(?:soal\s*)?\d+[.)]\s*/i, '').trim();
          const topic = /haccp/i.test(cleanText)
            ? 'HACCP'
            : /higiene|sanitasi|ghp|kontaminasi/i.test(cleanText)
              ? 'Higiene dan Sanitasi Makanan'
              : params.courseName || 'Materi Umum';
          return {
            questionNumber,
            topic,
            questionText: cleanText,
            answerKey: '',
          };
        });
      }
    }

    return [
      {
        questionNumber: '1',
        topic: params.courseName || 'Materi Utama',
        questionText:
          'Sebutkan dan jelaskan minimal tiga konsep utama yang menjadi dasar materi ujian ini.',
        answerKey: 'Menyebutkan 3 konsep utama yang akurat disertai penjelasan singkat yang relevan.',
      },
      {
        questionNumber: '2',
        topic: params.courseName || 'Materi Utama',
        questionText:
          'Identifikasi dua risiko utama pada studi kasus yang diberikan dan jelaskan tindakan pencegahannya.',
        answerKey: 'Risiko 1 + tindakan pencegahan 1; Risiko 2 + tindakan pencegahan 2.',
      },
    ];
  }

  async extractAnswerKeys(params: {
    rawText?: string;
    courseName: string;
    questions: Array<{ questionNumber: string; topic: string; questionText: string }>;
  }): Promise<ExtractedAnswerKeyDraft[]> {
    const raw = (params.rawText || '').trim();
    if (raw.length > 0) {
      const blocks = raw
        .split(/\n(?=\s*(?:soal\s*|jawaban\s*)?\d+[.)]\s+)/i)
        .map((b) => b.trim())
        .filter(Boolean);
      if (blocks.length > 0) {
        return blocks.map((block, idx) => {
          const numMatch = block.match(/^(?:soal\s*|jawaban\s*)?(\d+)[.)]\s*/i);
          const qNum =
            numMatch?.[1] || params.questions[idx]?.questionNumber || String(idx + 1);
          const clean = block
            .replace(/^(?:soal\s*|jawaban\s*)?\d+[.)]\s*/i, '')
            .trim();
          return { questionNumber: qNum, answerKey: clean };
        });
      }
    }

    return params.questions.map((q) => ({
      questionNumber: q.questionNumber,
      answerKey: `Kunci jawaban hasil ekstraksi file untuk Soal ${q.questionNumber} (${q.topic || params.courseName}): mencakup poin konsep inti, identifikasi masalah, dan tindakan/solusi yang relevan. (Mode Mock — aktifkan Gemini/OpenAI/Claude di Settings untuk membaca isi foto/PDF asli).`,
    }));
  }

  async generateRubrics(params: {
    courseName: string;
    questions: Question[];
  }): Promise<GeneratedRubricDraft[]> {
    const active = params.questions.filter((q) => q.activeForGrading);
    const list = active.length > 0 ? active : params.questions;
    if (list.length === 0) {
      return [
        {
          questionLabel: 'Soal 1',
          criterion: 'Ketepatan konsep utama',
          weight: 50,
          expectedAnswer: 'Konsep utama dijelaskan dengan tepat sesuai kunci jawaban.',
        },
        {
          questionLabel: 'Soal 2',
          criterion: 'Identifikasi masalah & solusi',
          weight: 50,
          expectedAnswer: 'Masalah dan solusi relevan dengan studi kasus.',
        },
      ];
    }

    const drafts: GeneratedRubricDraft[] = [];
    const perQuestion = Math.floor(100 / list.length);
    let remaining = 100;

    list.forEach((q, idx) => {
      const isLast = idx === list.length - 1;
      const qWeight = isLast ? remaining : perQuestion;
      remaining -= qWeight;

      if (qWeight >= 30) {
        const w1 = Math.round(qWeight * 0.5);
        const w2 = qWeight - w1;
        drafts.push({
          questionLabel: `Soal ${q.questionNumber}`,
          criterion: `Ketepatan konsep & identifikasi unsur inti (${q.topic})`,
          weight: w1,
          expectedAnswer: q.answerKey || 'Sesuai kunci jawaban soal.',
        });
        drafts.push({
          questionLabel: `Soal ${q.questionNumber}`,
          criterion: `Kelengkapan solusi/tindakan sesuai studi kasus (${q.topic})`,
          weight: w2,
          expectedAnswer: q.answerKey || 'Tindakan/solusi aplikatif dan sesuai rubrik.',
        });
      } else {
        drafts.push({
          questionLabel: `Soal ${q.questionNumber}`,
          criterion: `Ketepatan dan kelengkapan jawaban Soal ${q.questionNumber}`,
          weight: qWeight,
          expectedAnswer: q.answerKey || 'Sesuai kunci jawaban soal.',
        });
      }
    });

    return drafts;
  }

  async gradeSubmission(input: GradeSubmissionInput): Promise<AIGradingOutput> {
    const { exam, images, strictnessOverride, questionFilterId, studentNameHint } = input;
    const strictness = strictnessOverride || exam.strictness;
    const firstFile = images[0]?.filename || 'sheet.jpg';
    const seed = hashString(
      `${exam.id}:${firstFile}:${images[0]?.base64.slice(0, 64) || ''}:${strictness}`
    );

    const activeTopics = exam.topics.filter((t) => t.activeForGrading).map((t) => t.name);
    const ignoredTopics = exam.topics.filter((t) => !t.activeForGrading).map((t) => t.name);

    const activeRubrics = exam.rubrics.filter((r) =>
      questionFilterId ? r.questionId === questionFilterId : true
    );
    const totalWeight = activeRubrics.reduce((acc, r) => acc + r.weight, 0) || 100;

    const strictnessFactor =
      strictness === 'lenient' ? 1.06 : strictness === 'strict' ? 0.88 : 1.0;

    // Simulate realistic tier distribution (high / mid / low)
    const baseRatio = 0.62 + ((seed % 37) / 100); // 0.62..0.98
    const confidence = Math.round((0.76 + ((seed % 22) / 100)) * 100) / 100;

    const studentName = deriveStudentNameFromFilename(firstFile, studentNameHint);
    const nimNum = `19224${String(1000 + (seed % 8999))}`;

    const rubricScores = activeRubrics.map((r, idx) => {
      const variance = (((seed + idx * 17) % 21) - 10) / 100;
      const ratio = Math.max(0.25, Math.min(1, baseRatio * strictnessFactor + variance));
      const score = Math.round(r.weight * ratio);
      const status: 'met' | 'partial' | 'missing' | 'uncertain' =
        ratio >= 0.82 ? 'met' : ratio >= 0.45 ? 'partial' : confidence < 0.72 ? 'uncertain' : 'missing';

      return {
        rubric_id: r.id,
        criterion: r.criterion,
        question_label: r.questionLabel,
        max_score: r.weight,
        score,
        evidence: [
          status === 'met'
            ? `Mahasiswa menjelaskan "${r.criterion.toLowerCase()}" dengan tepat sesuai kunci.`
            : status === 'partial'
              ? `Sebagian unsur "${r.criterion.toLowerCase()}" sudah tertulis, namun belum lengkap.`
              : `Unsur "${r.criterion.toLowerCase()}" tidak ditemukan jelas pada lembar jawaban.`,
        ],
        confidence: Math.min(0.98, Math.max(0.65, confidence + (idx % 2 === 0 ? 0.02 : -0.02))),
        status,
        box: {
          x: 0.07,
          y: Math.min(0.82, 0.28 + idx * 0.11),
          w: 0.84,
          h: 0.08,
        },
      };
    });

    const earned = rubricScores.reduce((acc, s) => acc + s.score, 0);
    const rawScore = Math.round((earned / totalWeight) * 100);

    const metCount = rubricScores.filter((r) => r.status === 'met').length;
    const partialCount = rubricScores.filter((r) => r.status === 'partial').length;

    const reasonParts = [
      `${metCount} dari ${rubricScores.length} komponen rubrik terpenuhi dengan baik`,
      partialCount > 0 ? `${partialCount} komponen terjawab parsial` : null,
      ignoredTopics.length > 0
        ? `Bagian ${ignoredTopics.join(', ')} diabaikan sesuai scope penilaian`
        : null,
      `(Mode Mock AI — masukkan API Key Gemini/OpenAI/Claude di Settings untuk analisis gambar tulisan tangan nyata).`,
    ].filter(Boolean);

    return {
      student: {
        name: studentName,
        student_id: nimNum,
        name_confidence: Math.min(0.98, confidence + 0.03),
        nim_confidence: Math.min(0.95, confidence),
      },
      scope: activeTopics.join(', ') || exam.courseName,
      ignored_sections: ignoredTopics,
      transcription: `[Simulasi Pembacaan Lembar Jawaban — ${studentName}]\nScope aktif: ${activeTopics.join(', ') || exam.courseName}\nBagian diabaikan: ${ignoredTopics.join(', ') || 'Tidak ada'}\n\nCatatan: Anda sedang menggunakan Mock AI Provider. Aktifkan Gemini Vision, OpenAI Vision, atau Claude Vision di menu Settings untuk membaca tulisan tangan asli dari foto ini.`,
      uncertain_segments:
        confidence < 0.78
          ? ['Beberapa kata di bagian bawah lembar kurang jelas (simulasi review).']
          : [],
      semantic_summary: {
        scope: activeTopics.join(', ') || exam.courseName,
        met_criteria: metCount,
        total_criteria: rubricScores.length,
        strictness,
      },
      rubric_scores: rubricScores,
      raw_score: rawScore,
      reason: `${reasonParts.join('. ')}.`,
      confidence,
      model_name: 'zangrade-mock-vision-v1',
    };
  }
}
