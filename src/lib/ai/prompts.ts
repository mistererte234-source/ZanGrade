import type { Exam, StrictnessLevel } from '@/types/zangrade';

export const CORE_GRADING_SYSTEM_PROMPT = `Anda adalah evaluator akademik yang membantu dosen menilai jawaban ujian mahasiswa.

Anda wajib menggunakan soal, kunci jawaban, rubrik, dan scope penilaian yang diberikan.

JANGAN menilai bagian yang berada di luar scope.
Jika suatu materi ditandai di luar scope (ignored), seluruh jawaban pada materi tersebut WAJIB diabaikan dan tidak boleh memengaruhi nilai.

Nilai hanya berdasarkan:
1. ketepatan konsep,
2. relevansi,
3. kelengkapan unsur yang diminta,
4. ketepatan identifikasi risiko/masalah,
5. ketepatan tindakan/solusi.

GUARDRAIL WAJIB:
- Jangan menilai berdasarkan panjang jawaban, kerapian tulisan, gaya tulisan, atau tata bahasa/ejaan kecuali secara eksplisit masuk dalam rubrik.
- Jangan mengarang tulisan yang tidak terbaca. Jika suatu tulisan tidak cukup jelas, nyatakan secara eksplisit: "Bagian ini tidak terbaca dengan cukup yakin." dan tandai status komponen sebagai "uncertain".
- Makna yang benar secara semantik tetap mendapat poin penuh meskipun istilah berbeda.
- Semua mahasiswa dalam satu sesi harus dinilai menggunakan standar dan rubrik yang sama.
- Berikan evidence (kutipan langsung dari jawaban mahasiswa) untuk setiap komponen rubrik.
- Kembalikan HANYA JSON yang valid tanpa markdown fence tambahan.`;

export function buildGradingUserPrompt(params: {
  exam: Exam;
  strictness: StrictnessLevel;
  questionFilterId?: string;
}): string {
  const { exam, strictness, questionFilterId } = params;
  const activeTopics = exam.topics.filter((t) => t.activeForGrading).map((t) => t.name);
  const ignoredTopics = exam.topics.filter((t) => !t.activeForGrading).map((t) => t.name);

  const activeQuestions = exam.questions.filter((q) => {
    if (questionFilterId) return q.id === questionFilterId;
    return q.activeForGrading;
  });

  const activeRubrics = exam.rubrics.filter((r) => {
    if (questionFilterId) return r.questionId === questionFilterId;
    return true;
  });

  const calibrationBlock =
    exam.calibrationSamples.length > 0
      ? `\nCALIBRATION SAMPLES (ikuti standar dosen berikut):\n${exam.calibrationSamples
          .map(
            (c) =>
              `- ${c.studentName}: Nilai dosen = ${c.lecturerScore}${c.notes ? ` (${c.notes})` : ''}`
          )
          .join('\n')}\n`
      : '';

  const rosterBlock =
    exam.roster && exam.roster.length > 0
      ? `\nDAFTAR MAHASISWA RESMI (${exam.roster.length} orang — cocokkan NIM & Nama tulisan tangan ke daftar ini jika terlihat mirip):\n${exam.roster
          .map((r) => `${r.nim} | ${r.name}`)
          .join('\n')}\n`
      : '';

  const strictnessGuide: Record<StrictnessLevel, string> = {
    lenient:
      'Strictness: LENIENT — beri poin parsial yang proporsional jika konsep inti sudah mengarah benar meski penjelasan ringkas.',
    balanced:
      'Strictness: BALANCED — standar akademik objektif seimbang sesuai bobot rubrik.',
    strict:
      'Strictness: STRICT — poin penuh hanya diberikan jika seluruh unsur kunci pada rubrik terjawab jelas dan tepat.',
  };

  return `MATA KULIAH: ${exam.courseName} — ${exam.examName} (${exam.className})
GRADING POLICY VERSION: ${exam.gradingPolicyVersion}
${strictnessGuide[strictness]}

SCOPE PENILAIAN (WAJIB DIPATUHI):
- Materi YANG DINILAI: ${activeTopics.join(', ') || 'Semua materi aktif'}
- Materi YANG DIABAIKAN (IGNORED_FROM_SCORING = TRUE): ${ignoredTopics.join(', ') || 'Tidak ada'}
- Instruksi Tambahan Dosen: ${exam.scopeInstruction || '-'}

SOAL & KUNCI JAWABAN AKTIF:
${activeQuestions
  .map(
    (q) =>
      `[Soal ${q.questionNumber} | Materi: ${q.topic}]\nSoal: ${q.questionText}\nKunci Jawaban: ${q.answerKey}`
  )
  .join('\n\n')}

RUBRIK PENILAIAN (Total Bobot = ${activeRubrics.reduce((a, b) => a + b.weight, 0)}):
${activeRubrics
  .map(
    (r) =>
      `- rubric_id: "${r.id}" | ${r.questionLabel || 'Umum'} | Kriteria: ${r.criterion} | Max Score: ${r.weight} | Ekspektasi: ${r.expectedAnswer}`
  )
  .join('\n')}
${calibrationBlock}${rosterBlock}
TUGAS ANDA (7-Stage Pipeline):
1. Baca identitas mahasiswa (Nama, NIM) dari SELURUH halaman yang dilampirkan (Catatan penting: mahasiswa sering menulis Nama & NIM di halaman 1 yang berupa **Lembar Soal / Cover**, sementara jawaban tulisan tangan ada di halaman 2 dst!). Sertakan confidence (0-1).${exam.roster && exam.roster.length > 0 ? ' Jika cocok dengan daftar mahasiswa resmi di atas, gunakan ejaan Nama & NIM persis sesuai daftar resmi.' : ''}
2. Pisahkan bagian materi pada lembar jawaban. JANGAN menilai teks soal cetakan pada lembar soal sebagai jawaban mahasiswa — nilai HANYA jawaban yang ditulis mahasiswa. Abaikan semua materi di luar scope.
3. Transkripsikan jawaban yang terlihat secara jujur (jangan mengarang jika buram).
4. Cocokkan jawaban pada scope aktif dengan **SETIAP** komponen rubrik. **WAJIB mengembalikan TEPAT ${activeRubrics.length} item** di dalam array "rubric_scores" (satu item untuk setiap rubric_id di atas, JANGAN PERNAH melewati/menghapus rubrik yang tidak dijawab!). Jika tidak dijawab/salah/tidak relevan, tetap cantumkan rubric_id tersebut dengan "score": 0 dan "status": "missing". Sertakan kutipan evidence dari tulisan mahasiswa dan perkiraan koordinat kotak normalisasi (x, y, w, h antara 0-1) jika memungkinkan.
5. Gunakan "max_score" persis sesuai angka "Max Score" pada daftar rubrik di atas (JANGAN ubah ke skala 100), dan hitung "raw_score" (0-100) = (jumlah seluruh score / ${activeRubrics.reduce((a, b) => a + b.weight, 0)}) * 100.
6. Susun ringkasan alasan objektif berbahasa Indonesia yang jelas, ringkas, dan siap diaudit.

FORMAT JSON OUTPUT (WAJIB PERSIS):
{
  "student": {
    "name": "string",
    "student_id": "string or null",
    "name_confidence": 0.95,
    "nim_confidence": 0.90
  },
  "scope": "${activeTopics.join(', ')}",
  "ignored_sections": ${JSON.stringify(ignoredTopics)},
  "transcription": "string",
  "uncertain_segments": ["string"],
  "semantic_summary": {},
  "rubric_scores": [
    {
      "rubric_id": "string",
      "criterion": "string",
      "question_label": "string",
      "max_score": 30,
      "score": 28,
      "evidence": ["kutipan dari jawaban mahasiswa"],
      "confidence": 0.94,
      "status": "met | partial | missing | uncertain",
      "box": { "x": 0.08, "y": 0.35, "w": 0.82, "h": 0.08 }
    }
  ],
  "raw_score": 90,
  "reason": "Alasan objektif penilaian...",
  "confidence": 0.94
}`;
}

export function extractJsonFromModelText(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    const firstBracket = trimmed.indexOf('[');
    const lastBracket = trimmed.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(trimmed.slice(firstBracket, lastBracket + 1));
    }
    throw new Error('Model AI tidak mengembalikan JSON yang valid.');
  }
}
