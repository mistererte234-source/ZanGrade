import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AISettings,
  DatabaseSchema,
  Exam,
  Submission,
  User,
} from '@/types/zangrade';
import { hashPassword } from './auth';
import { buildDemoSheetSvg, savePrivateFile } from './storage';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'zangrade-db.json');

declare global {
  // Persist queue across Next.js dev HMR reloads inside the same Node process
  var __zangradeWriteQueue: Promise<void> | undefined;
  var __zangradeInitPromise: Promise<void> | undefined;
}

function getWriteQueue(): Promise<void> {
  if (!globalThis.__zangradeWriteQueue) {
    globalThis.__zangradeWriteQueue = Promise.resolve();
  }
  return globalThis.__zangradeWriteQueue;
}

function setWriteQueue(next: Promise<void>): void {
  globalThis.__zangradeWriteQueue = next;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientFsError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | undefined)?.code;
  return code === 'EPERM' || code === 'EBUSY' || code === 'EACCES' || code === 'EAGAIN';
}

export function getDefaultAISettings(): AISettings {
  return {
    provider: process.env.GEMINI_API_KEY
      ? 'gemini'
      : process.env.OPENAI_API_KEY
        ? 'openai'
        : process.env.ANTHROPIC_API_KEY
          ? 'claude'
          : 'mock',
    model: process.env.GEMINI_API_KEY
      ? 'gemini-3.8-flash'
      : process.env.OPENAI_API_KEY
        ? 'gpt-4o-mini'
        : process.env.ANTHROPIC_API_KEY
          ? 'claude-3-5-sonnet-latest'
          : 'zangrade-mock-vision-v1',
    temperature: 0.1,
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    claudeApiKey: process.env.ANTHROPIC_API_KEY || '',
  };
}

async function createSeedDatabase(): Promise<DatabaseSchema> {
  const now = new Date().toISOString();
  const demoUserId = 'usr_demo_lecturer';
  const examId = 'exam_keamanan_pangan_01';

  const demoUser: User = {
    id: demoUserId,
    name: 'Dr. Rina Kusuma, M.Gz',
    email: 'dosen@zangrade.id',
    passwordHash: hashPassword('zangrade123'),
    role: 'lecturer',
    institution: 'Fakultas Ilmu Kesehatan — Prodi Gizi',
    createdAt: now,
  };

  const exam: Exam = {
    id: examId,
    userId: demoUserId,
    courseName: 'Keamanan Pangan',
    examName: 'UAS Keamanan Pangan',
    semester: 'Genap 2025/2026',
    className: 'Gizi 4B',
    lecturer: 'Dr. Rina Kusuma, M.Gz',
    minScore: 50,
    maxScore: 100,
    scoringMode: 'rubric_conversion',
    strictness: 'balanced',
    scopeInstruction:
      'Abaikan seluruh jawaban HACCP walaupun tertulis di foto. Nilai hanya bagian Higiene dan Sanitasi Makanan.',
    topics: [
      { id: 'top_haccp', name: 'HACCP', activeForGrading: false },
      {
        id: 'top_hygiene',
        name: 'Higiene dan Sanitasi Makanan',
        activeForGrading: true,
      },
    ],
    questions: [
      {
        id: 'q_haccp_1',
        examId,
        questionNumber: 'A1',
        topic: 'HACCP',
        questionText:
          'Jelaskan 7 prinsip HACCP dan tentukan Critical Control Point (CCP) pada proses pengolahan ayam panggang.',
        answerKey:
          'Analisis bahaya, penentuan CCP, batas kritis, monitoring, tindakan koreksi, verifikasi, dokumentasi.',
        activeForGrading: false,
      },
      {
        id: 'q_hyg_1',
        examId,
        questionNumber: '1',
        topic: 'Higiene dan Sanitasi Makanan',
        questionText:
          'Sebutkan minimal tiga aspek Good Hygiene Practices (GHP) dalam penyelenggaraan makanan.',
        answerKey:
          'Higiene personal, sanitasi peralatan, sanitasi lingkungan, pencegahan kontaminasi silang, pengendalian penyimpanan, pengelolaan limbah, kesehatan penjamah.',
        activeForGrading: true,
      },
      {
        id: 'q_hyg_2',
        examId,
        questionNumber: '2',
        topic: 'Higiene dan Sanitasi Makanan',
        questionText:
          'Studi kasus dapur katering: bahan daging mentah disimpan berdekatan dengan lauk matang di chiller yang sama, dan salah satu penjamah makanan sedang mengalami diare tetapi tetap bertugas. Identifikasi dua risiko utama dan tindakan pencegahan GHP yang tepat!',
        answerKey:
          'Risiko 1: kontaminasi silang bahan mentah dengan makanan matang -> Tindakan: pisahkan penyimpanan & gunakan wadah tertutup/talenan terpisah. Risiko 2: kontaminasi patogen dari pekerja yang mengalami diare -> Tindakan: pekerja sakit dilarang menangani makanan sampai sembuh.',
        activeForGrading: true,
      },
    ],
    rubrics: [
      {
        id: 'rub_1',
        examId,
        questionId: 'q_hyg_1',
        questionLabel: 'Soal 1',
        criterion: 'Menyebutkan 3 aspek Good Hygiene Practices (GHP) yang relevan',
        weight: 30,
        expectedAnswer:
          'Minimal 3 dari: higiene personal, sanitasi peralatan, sanitasi lingkungan, pencegahan kontaminasi silang, pengendalian penyimpanan, pengelolaan limbah, kesehatan penjamah.',
      },
      {
        id: 'rub_2',
        examId,
        questionId: 'q_hyg_2',
        questionLabel: 'Soal 2',
        criterion: 'Identifikasi risiko kontaminasi silang bahan mentah–matang',
        weight: 15,
        expectedAnswer: 'Mengidentifikasi risiko kontaminasi silang antara daging/bahan mentah dan makanan matang.',
      },
      {
        id: 'rub_3',
        examId,
        questionId: 'q_hyg_2',
        questionLabel: 'Soal 2',
        criterion: 'Tindakan GHP untuk mencegah kontaminasi silang',
        weight: 20,
        expectedAnswer: 'Memisahkan penyimpanan bahan mentah dan matang (rak bawah vs atas / wadah tertutup / alat terpisah).',
      },
      {
        id: 'rub_4',
        examId,
        questionId: 'q_hyg_2',
        questionLabel: 'Soal 2',
        criterion: 'Identifikasi risiko pekerja mengalami diare',
        weight: 15,
        expectedAnswer: 'Mengidentifikasi bahwa pekerja/penjamah yang diare berisiko menularkan patogen ke makanan.',
      },
      {
        id: 'rub_5',
        examId,
        questionId: 'q_hyg_2',
        questionLabel: 'Soal 2',
        criterion: 'Tindakan GHP terhadap pekerja sakit',
        weight: 20,
        expectedAnswer: 'Melarang/membebastugaskan pekerja yang sakit/diare dari penanganan makanan hingga sembuh.',
      },
    ],
    gradingPolicyVersion: 'GP-2026-KEAMANAN-PANGAN-001',
    standardLocked: true,
    calibrationSamples: [],
    createdAt: now,
    updatedAt: now,
  };

  // Seed 4 realistic students with generated private SVG exam sheets
  const demoStudents = [
    {
      id: 'sub_amanda',
      studentId: 'stu_amanda',
      name: 'Amanda RBS',
      nim: '192241012',
      nameConfidence: 0.99,
      nimConfidence: 0.97,
      haccpLines: [
        '1. Prinsip HACCP terdiri dari 7 langkah mulai dari analisis bahaya',
        '   hingga verifikasi dan dokumentasi pencatatan CCP.',
      ],
      hygieneLines: [
        '1. Tiga aspek Good Hygiene Practices (GHP):',
        '   - Higiene personal penjamah makanan (cuci tangan, APD)',
        '   - Sanitasi peralatan masak dan wadah saji',
        '   - Pencegahan kontaminasi silang pada alur produksi',
        '',
        '2. Analisis Kasus Dapur Katering:',
        '   Risiko 1: Terjadi kontaminasi silang antara daging mentah',
        '   dan lauk matang di chiller yang sama.',
        '   Tindakan: Pisahkan penyimpanan bahan mentah di rak bawah',
        '   dan makanan matang di rak atas dalam wadah tertutup.',
        '',
        '   Risiko 2: Pekerja yang mengalami diare dapat mencemari',
        '   makanan dengan bakteri patogen.',
        '   Tindakan: Pekerja sakit dilarang menangani makanan dan',
        '   harus beristirahat sampai benar-benar sembuh.',
      ],
      rawScore: 96,
      aiScore: 98,
      finalScore: 98,
      confidence: 0.96,
      status: 'completed' as const,
      reason:
        'Jawaban sangat lengkap dan sesuai kasus. Ketiga aspek GHP dijawab relevan (higiene personal, sanitasi peralatan, pencegahan kontaminasi silang). Risiko kontaminasi silang bahan mentah–matang dan risiko pekerja diare teridentifikasi dengan tepat beserta tindakan pencegahannya. Bagian HACCP diabaikan sesuai scope.',
      scores: [
        {
          rubricId: 'rub_1',
          criterion: 'Menyebutkan 3 aspek Good Hygiene Practices (GHP) yang relevan',
          questionLabel: 'Soal 1',
          maxScore: 30,
          score: 30,
          evidence: ['Higiene personal penjamah makanan', 'Sanitasi peralatan masak', 'Pencegahan kontaminasi silang'],
          box: { x: 0.06, y: 0.34, w: 0.84, h: 0.12 },
          confidence: 0.98,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_2',
          criterion: 'Identifikasi risiko kontaminasi silang bahan mentah–matang',
          questionLabel: 'Soal 2',
          maxScore: 15,
          score: 15,
          evidence: ['Terjadi kontaminasi silang antara daging mentah dan lauk matang'],
          box: { x: 0.06, y: 0.51, w: 0.84, h: 0.07 },
          confidence: 0.96,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_3',
          criterion: 'Tindakan GHP untuk mencegah kontaminasi silang',
          questionLabel: 'Soal 2',
          maxScore: 20,
          score: 19,
          evidence: ['Pisahkan penyimpanan bahan mentah di rak bawah dan makanan matang di rak atas dalam wadah tertutup'],
          box: { x: 0.06, y: 0.58, w: 0.84, h: 0.07 },
          confidence: 0.95,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_4',
          criterion: 'Identifikasi risiko pekerja mengalami diare',
          questionLabel: 'Soal 2',
          maxScore: 15,
          score: 14,
          evidence: ['Pekerja yang mengalami diare dapat mencemari makanan dengan bakteri patogen'],
          box: { x: 0.06, y: 0.67, w: 0.84, h: 0.07 },
          confidence: 0.96,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_5',
          criterion: 'Tindakan GHP terhadap pekerja sakit',
          questionLabel: 'Soal 2',
          maxScore: 20,
          score: 18,
          evidence: ['Pekerja sakit dilarang menangani makanan dan harus beristirahat sampai benar-benar sembuh'],
          box: { x: 0.06, y: 0.74, w: 0.84, h: 0.07 },
          confidence: 0.95,
          status: 'met' as const,
        },
      ],
    },
    {
      id: 'sub_nasywa',
      studentId: 'stu_nasywa',
      name: 'Nasywa Febrianisa Lubis',
      nim: '192241075',
      nameConfidence: 0.98,
      nimConfidence: 0.92,
      haccpLines: [
        'HACCP: CCP pada pemanggangan ayam suhu inti minimal 74 C.',
      ],
      hygieneLines: [
        '1. Aspek GHP:',
        '   a) Higiene penjamah / kebersihan diri',
        '   b) Sanitasi lingkungan dapur dan pengelolaan limbah',
        '   c) Pengendalian suhu dan penyimpanan bahan',
        '',
        '2. Risiko & Tindakan:',
        '   - Bahan mentah dekat matang bisa menyebabkan kontaminasi',
        '     silang. Solusi: pisahkan wadah dan rak penyimpanan.',
        '   - Karyawan diare berisiko menularkan penyakit lewat makanan.',
        '     Solusi: sebaiknya diberi masker dan cuci tangan lebih sering.',
      ],
      rawScore: 80,
      aiScore: 90,
      finalScore: 90,
      confidence: 0.93,
      status: 'completed' as const,
      reason:
        'Ketiga aspek GHP benar dan relevan. Risiko kontaminasi silang beserta pemisahan penyimpanan tepat. Risiko pekerja diare teridentifikasi, namun tindakan terhadap pekerja sakit kurang tepat karena tidak melarang pekerja diare menangani makanan.',
      scores: [
        {
          rubricId: 'rub_1',
          criterion: 'Menyebutkan 3 aspek Good Hygiene Practices (GHP) yang relevan',
          questionLabel: 'Soal 1',
          maxScore: 30,
          score: 30,
          evidence: ['Higiene penjamah', 'Sanitasi lingkungan dapur dan pengelolaan limbah', 'Pengendalian suhu dan penyimpanan bahan'],
          box: { x: 0.06, y: 0.31, w: 0.84, h: 0.12 },
          confidence: 0.95,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_2',
          criterion: 'Identifikasi risiko kontaminasi silang bahan mentah–matang',
          questionLabel: 'Soal 2',
          maxScore: 15,
          score: 15,
          evidence: ['Bahan mentah dekat matang bisa menyebabkan kontaminasi silang'],
          box: { x: 0.06, y: 0.48, w: 0.84, h: 0.07 },
          confidence: 0.94,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_3',
          criterion: 'Tindakan GHP untuk mencegah kontaminasi silang',
          questionLabel: 'Soal 2',
          maxScore: 20,
          score: 18,
          evidence: ['pisahkan wadah dan rak penyimpanan'],
          box: { x: 0.06, y: 0.52, w: 0.84, h: 0.05 },
          confidence: 0.92,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_4',
          criterion: 'Identifikasi risiko pekerja mengalami diare',
          questionLabel: 'Soal 2',
          maxScore: 15,
          score: 13,
          evidence: ['Karyawan diare berisiko menularkan penyakit lewat makanan'],
          box: { x: 0.06, y: 0.56, w: 0.84, h: 0.05 },
          confidence: 0.92,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_5',
          criterion: 'Tindakan GHP terhadap pekerja sakit',
          questionLabel: 'Soal 2',
          maxScore: 20,
          score: 4,
          evidence: ['sebaiknya diberi masker dan cuci tangan lebih sering (tidak melarang penanganan makanan)'],
          box: { x: 0.06, y: 0.60, w: 0.84, h: 0.05 },
          confidence: 0.91,
          status: 'partial' as const,
        },
      ],
    },
    {
      id: 'sub_aisyah',
      studentId: 'stu_aisyah',
      name: 'Aisyah Putri Maharani',
      nim: '192241034',
      nameConfidence: 0.95,
      nimConfidence: 0.94,
      haccpLines: [
        'HACCP adalah sistem pencegahan bahaya pangan biologis, kimia, fisik.',
      ],
      hygieneLines: [
        '1. GHP: kebersihan tangan dan kebersihan alat dapur.',
        '',
        '2. Bahaya di dapur katering:',
        '   Daging mentah dan lauk matang harus dipisah supaya tidak',
        '   saling mencemari (kontaminasi silang).',
        '   Pekerja yang sakit diare tidak boleh ikut mengolah makanan.',
      ],
      rawScore: 72,
      aiScore: 86,
      finalScore: 86,
      confidence: 0.85,
      status: 'review' as const,
      needReviewReason: 'AI Confidence 85% (Review Recommended)',
      reason:
        'Soal 1 hanya menyebutkan 2 aspek GHP dari minimal 3 aspek yang diminta. Pada Soal 2, kontaminasi silang, pemisahan bahan, dan pelarangan pekerja diare sudah tepat, namun penjelasan risiko penularan dari pekerja diare masih implisit.',
      scores: [
        {
          rubricId: 'rub_1',
          criterion: 'Menyebutkan 3 aspek Good Hygiene Practices (GHP) yang relevan',
          questionLabel: 'Soal 1',
          maxScore: 30,
          score: 20,
          evidence: ['kebersihan tangan', 'kebersihan alat dapur (baru 2 dari 3 aspek)'],
          box: { x: 0.06, y: 0.31, w: 0.84, h: 0.05 },
          confidence: 0.88,
          status: 'partial' as const,
        },
        {
          rubricId: 'rub_2',
          criterion: 'Identifikasi risiko kontaminasi silang bahan mentah–matang',
          questionLabel: 'Soal 2',
          maxScore: 15,
          score: 14,
          evidence: ['supaya tidak saling mencemari (kontaminasi silang)'],
          box: { x: 0.06, y: 0.41, w: 0.84, h: 0.07 },
          confidence: 0.86,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_3',
          criterion: 'Tindakan GHP untuk mencegah kontaminasi silang',
          questionLabel: 'Soal 2',
          maxScore: 20,
          score: 16,
          evidence: ['Daging mentah dan lauk matang harus dipisah'],
          box: { x: 0.06, y: 0.41, w: 0.84, h: 0.05 },
          confidence: 0.85,
          status: 'met' as const,
        },
        {
          rubricId: 'rub_4',
          criterion: 'Identifikasi risiko pekerja mengalami diare',
          questionLabel: 'Soal 2',
          maxScore: 15,
          score: 6,
          evidence: ['Implisit pada kalimat pekerja yang sakit diare'],
          box: { x: 0.06, y: 0.48, w: 0.84, h: 0.05 },
          confidence: 0.82,
          status: 'partial' as const,
        },
        {
          rubricId: 'rub_5',
          criterion: 'Tindakan GHP terhadap pekerja sakit',
          questionLabel: 'Soal 2',
          maxScore: 20,
          score: 16,
          evidence: ['Pekerja yang sakit diare tidak boleh ikut mengolah makanan'],
          box: { x: 0.06, y: 0.48, w: 0.84, h: 0.05 },
          confidence: 0.86,
          status: 'met' as const,
        },
      ],
    },
    {
      id: 'sub_dimas',
      studentId: 'stu_dimas',
      name: 'Dimas Pratama (?)',
      nim: '192241088',
      nameConfidence: 0.64,
      nimConfidence: 0.71,
      haccpLines: [
        'HACCP: bahaya biologis adalah Salmonella, E. coli.',
      ],
      hygieneLines: [
        '1. Menjaga kebersihan dapur saja.',
        '2. Makanan harus dimasak matang dan chiller dibersihkan.',
        '   [Bagian bawah buram / tulisan kurang terbaca]',
      ],
      rawScore: 34,
      aiScore: 67,
      finalScore: 67,
      confidence: 0.66,
      status: 'review' as const,
      needReviewReason: 'Confidence rendah (66%), Nilai < 70, & nama perlu konfirmasi',
      reason:
        'Hanya 1 aspek GHP yang disebutkan dengan jelas. Risiko kontaminasi silang bahan mentah–matang dan risiko pekerja diare belum teridentifikasi. Bagian bawah lembar kurang terbaca dengan cukup yakin sehingga memerlukan verifikasi manual dosen.',
      scores: [
        {
          rubricId: 'rub_1',
          criterion: 'Menyebutkan 3 aspek Good Hygiene Practices (GHP) yang relevan',
          questionLabel: 'Soal 1',
          maxScore: 30,
          score: 10,
          evidence: ['Menjaga kebersihan dapur saja (1 dari 3 aspek)'],
          box: { x: 0.06, y: 0.31, w: 0.84, h: 0.05 },
          confidence: 0.78,
          status: 'partial' as const,
        },
        {
          rubricId: 'rub_2',
          criterion: 'Identifikasi risiko kontaminasi silang bahan mentah–matang',
          questionLabel: 'Soal 2',
          maxScore: 15,
          score: 4,
          evidence: ['Tidak disebutkan secara eksplisit'],
          confidence: 0.62,
          status: 'missing' as const,
        },
        {
          rubricId: 'rub_3',
          criterion: 'Tindakan GHP untuk mencegah kontaminasi silang',
          questionLabel: 'Soal 2',
          maxScore: 20,
          score: 10,
          evidence: ['chiller dibersihkan (belum menyebutkan pemisahan mentah-matang)'],
          box: { x: 0.06, y: 0.35, w: 0.84, h: 0.05 },
          confidence: 0.65,
          status: 'partial' as const,
        },
        {
          rubricId: 'rub_4',
          criterion: 'Identifikasi risiko pekerja mengalami diare',
          questionLabel: 'Soal 2',
          maxScore: 15,
          score: 5,
          evidence: ['Bagian ini tidak terbaca dengan cukup yakin.'],
          box: { x: 0.06, y: 0.39, w: 0.84, h: 0.05 },
          confidence: 0.55,
          status: 'uncertain' as const,
        },
        {
          rubricId: 'rub_5',
          criterion: 'Tindakan GHP terhadap pekerja sakit',
          questionLabel: 'Soal 2',
          maxScore: 20,
          score: 5,
          evidence: ['Bagian ini tidak terbaca dengan cukup yakin.'],
          box: { x: 0.06, y: 0.39, w: 0.84, h: 0.05 },
          confidence: 0.55,
          status: 'uncertain' as const,
        },
      ],
    },
  ];

  const submissions: Submission[] = [];

  for (const s of demoStudents) {
    const origBuf = buildDemoSheetSvg({
      studentName: s.name.replace(' (?)', ''),
      nim: s.nim,
      className: exam.className,
      haccpLines: s.haccpLines,
      hygieneLines: s.hygieneLines,
      enhanced: false,
    });
    const enhBuf = buildDemoSheetSvg({
      studentName: s.name.replace(' (?)', ''),
      nim: s.nim,
      className: exam.className,
      haccpLines: s.haccpLines,
      hygieneLines: s.hygieneLines,
      enhanced: true,
    });

    const origSaved = await savePrivateFile({
      examId,
      studentId: s.studentId,
      variant: 'original',
      filename: 'page-1.svg',
      buffer: origBuf,
    });
    const enhSaved = await savePrivateFile({
      examId,
      studentId: s.studentId,
      variant: 'enhanced',
      filename: 'page-1.svg',
      buffer: enhBuf,
    });

    submissions.push({
      id: s.id,
      examId,
      student: {
        id: s.studentId,
        name: s.name,
        studentId: s.nim,
        className: exam.className,
        nameConfidence: s.nameConfidence,
        nimConfidence: s.nimConfidence,
      },
      pages: [
        {
          id: `pg_${s.id}_1`,
          pageNumber: 1,
          originalUrl: origSaved.apiUrl,
          enhancedUrl: enhSaved.apiUrl,
          mimeType: 'image/svg+xml',
        },
      ],
      transcription: [
        '[DIABAIKAN - HACCP]',
        ...s.haccpLines,
        '',
        '[DINILAI - Higiene dan Sanitasi Makanan]',
        ...s.hygieneLines,
      ].join('\n'),
      uncertainSegments:
        s.confidence < 0.7
          ? ['Bagian bawah halaman (jawaban terkait pekerja diare) tidak terbaca dengan cukup yakin.']
          : [],
      status: s.status,
      aiConfidence: s.confidence,
      needReviewReason: s.needReviewReason,
      gradingResult: {
        id: `gr_${s.id}`,
        submissionId: s.id,
        scope: 'Higiene dan Sanitasi Makanan',
        ignoredSections: ['HACCP'],
        semanticSummary: {
          scope: 'Higiene dan Sanitasi Makanan',
          ignored: ['HACCP'],
        },
        rubricScores: s.scores.map((sc, idx) => ({
          id: `rs_${s.id}_${idx}`,
          rubricId: sc.rubricId,
          criterion: sc.criterion,
          questionLabel: sc.questionLabel,
          maxScore: sc.maxScore,
          score: sc.score,
          evidence: sc.evidence,
          evidenceRegions: sc.box
            ? [{ quote: sc.evidence[0] || sc.criterion, box: sc.box }]
            : undefined,
          confidence: sc.confidence,
          status: sc.status,
        })),
        rawScore: s.rawScore,
        aiScore: s.aiScore,
        finalScore: s.finalScore,
        isManuallyOverridden: false,
        reason: s.reason,
        confidence: s.confidence,
        modelName: 'zangrade-mock-vision-v1',
        provider: 'mock',
        gradingPolicyVersion: exam.gradingPolicyVersion,
        strictnessUsed: exam.strictness,
        auditLog: [
          {
            id: `log_${s.id}_1`,
            timestamp: now,
            actor: 'ZanGrade AI (zangrade-mock-vision-v1)',
            action: 'ai_graded',
            detail: `Dinilai dengan policy ${exam.gradingPolicyVersion} (scope: Higiene dan Sanitasi Makanan, diabaikan: HACCP).`,
            newScore: s.aiScore,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    users: [demoUser],
    exams: [exam],
    submissions,
    settingsByUser: {
      [demoUserId]: getDefaultAISettings(),
    },
  };
}

async function atomicWriteDb(db: DatabaseSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const serialized = JSON.stringify(db, null, 2);
  const uniqueSuffix = `${process.pid}.${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 7)}`;
  const tmpPath = `${DB_PATH}.${uniqueSuffix}.tmp`;

  await fs.writeFile(tmpPath, serialized, 'utf8');
  try {
    const delays = [20, 45, 80, 130, 200];
    let renamed = false;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        await fs.rename(tmpPath, DB_PATH);
        renamed = true;
        break;
      } catch (err) {
        if (attempt < delays.length && isTransientFsError(err)) {
          await sleep(delays[attempt]);
          continue;
        }
        // Fallback for stubborn Windows file-locks on target
        if (isTransientFsError(err)) {
          await fs.copyFile(tmpPath, DB_PATH);
          renamed = true;
          break;
        }
        throw err;
      }
    }
    if (!renamed) {
      await fs.copyFile(tmpPath, DB_PATH);
    }
  } finally {
    try {
      await fs.unlink(tmpPath);
    } catch {
      // already renamed or cleaned up
    }
  }
}

async function ensureDbExists(): Promise<void> {
  if (!globalThis.__zangradeInitPromise) {
    globalThis.__zangradeInitPromise = (async () => {
      await fs.mkdir(DATA_DIR, { recursive: true });
      try {
        await fs.access(DB_PATH);
      } catch {
        const seeded = await createSeedDatabase();
        await atomicWriteDb(seeded);
      }
    })().catch((err) => {
      globalThis.__zangradeInitPromise = undefined;
      throw err;
    });
  }
  await globalThis.__zangradeInitPromise;
}

export async function readDb(): Promise<DatabaseSchema> {
  await ensureDbExists();
  const delays = [20, 45, 90];
  let lastErr: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const raw = await fs.readFile(DB_PATH, 'utf8');
      if (!raw.trim()) {
        throw new SyntaxError('Transient empty read during concurrent write');
      }
      return JSON.parse(raw) as DatabaseSchema;
    } catch (err) {
      lastErr = err;
      if (
        attempt < delays.length &&
        (isTransientFsError(err) || err instanceof SyntaxError)
      ) {
        await sleep(delays[attempt]);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function mutateDb<T>(
  mutator: (db: DatabaseSchema) => Promise<T> | T
): Promise<T> {
  const run = async (): Promise<T> => {
    const db = await readDb();
    const outcome = await mutator(db);
    await atomicWriteDb(db);
    return outcome;
  };

  // Chain onto global queue without poisoning subsequent mutations if one throws
  const task = getWriteQueue().then(run, run);
  setWriteQueue(
    task.then(
      () => undefined,
      () => undefined
    )
  );
  return task;
}
