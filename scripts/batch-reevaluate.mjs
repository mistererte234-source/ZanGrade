import fs from 'node:fs/promises';
import path from 'node:path';

const DB_PATH = path.join(process.cwd(), 'data', 'zangrade-db.json');
const UPLOAD_ROOT = path.join(process.cwd(), 'data', 'uploads');

const args = process.argv.slice(2);
const examId = args.find((a) => !a.startsWith('--')) || 'exam_sosiologi_gizi_uas';
const limitArg = args.find((a) => a.startsWith('--limit='));
const limit = limitArg ? Math.max(1, Number(limitArg.split('=')[1]) || 1) : Infinity;
const modelArg = args.find((a) => a.startsWith('--model='));
const preferredModel = modelArg ? modelArg.split('=')[1] : 'gemini-3.5-flash';
const forceAll = args.includes('--all');
const onlyUnmatched = args.includes('--only-missing-rubrics');
void onlyUnmatched;

const MODEL_CHAIN = Array.from(
  new Set([
    preferredModel,
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.7-flash',
    'gemini-3.8-flash',
  ])
);

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function getMimeFromExt(p) {
  const ext = path.extname(p).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.svg') return 'image/svg+xml';
  return 'image/jpeg';
}

function extractJson(text) {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) return JSON.parse(fenced[1].trim());
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a !== -1 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('Respons AI bukan JSON valid');
  }
}

async function readPageBase64(apiUrl) {
  if (!apiUrl || !apiUrl.startsWith('/api/files/')) return null;
  const rel = apiUrl.slice('/api/files/'.length).split('/').filter(Boolean);
  if (rel.some((s) => s.includes('..'))) return null;
  const full = path.join(UPLOAD_ROOT, ...rel);
  const buf = await fs.readFile(full);
  return { base64: buf.toString('base64'), mimeType: getMimeFromExt(full) };
}

function buildPrompt(exam) {
  const rubrics = exam.rubrics || [];
  const totalWeight = rubrics.reduce((a, r) => a + (Number(r.weight) || 0), 0);
  const rubricIds = rubrics.map((r) => r.id).join(', ');
  const activeQuestions = (exam.questions || []).filter((q) => q.activeForGrading);

  return `MATA KULIAH: ${exam.courseName} — ${exam.examName}
MODE KOREKSI: Ketat & Objektif (Pedoman Resmi UAS).
${exam.scopeInstruction || ''}

SOAL & KUNCI JAWABAN:
${activeQuestions
  .map((q) => `[Soal ${q.questionNumber}] ${q.questionText}\nKunci: ${q.answerKey}`)
  .join('\n\n')}

DAFTAR ${rubrics.length} RUBRIK WAJIB (TOTAL BOBOT = ${totalWeight}):
${rubrics
  .map(
    (r, i) =>
      `${i + 1}. rubric_id="${r.id}" | ${r.questionLabel || ''} | ${r.criterion} | max_score=${r.weight} | Ekspektasi: ${r.expectedAnswer}`
  )
  .join('\n')}

ATURAN KRITIS (WAJIB PATUH 100%):
1. Anda WAJIB mengembalikan TEPAT ${rubrics.length} item di array "rubric_scores", satu untuk SETIAP rubric_id: [${rubricIds}].
2. JANGAN PERNAH melewati, menggabung, atau menghapus rubric_id apa pun. Jika tidak dijawab / tidak relevan / tidak terbaca, tetap tulis rubric_id tersebut dengan "score": 0 dan "status": "missing".
3. Gunakan "max_score" PERSIS sesuai angka di atas (BUKAN skala 100). Nilai "score" antara 0 sampai max_score menggunakan skor parsial pedoman (100% / 75% / 50% / 25% / 0%).
4. Jangan menilai teks soal cetak — nilai HANYA jawaban tulisan tangan mahasiswa.
5. Jangan memberi skor penuh (100%) kalau jawaban hanya deskriptif/singkat atau tidak dikaitkan dengan kasus.
6. Berikan "reason" ringkas & objektif berbahasa Indonesia (sebutkan kelebihan & kekurangan jawaban).

Kembalikan HANYA JSON valid:
{
  "rubric_scores": [
    {
      "rubric_id": "string",
      "max_score": 8,
      "score": 6,
      "evidence": ["kutipan singkat / alasan"],
      "status": "met | partial | missing | uncertain",
      "confidence": 0.9
    }
  ],
  "reason": "Ringkasan alasan objektif...",
  "confidence": 0.9
}`;
}

async function callGemini({ apiKey, prompt, images }) {
  const parts = [{ text: prompt }];
  for (const img of images) {
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  }

  const body = JSON.stringify({
    systemInstruction: {
      parts: [
        {
          text: 'Anda adalah dosen/evaluator akademik Sosiologi Gizi yang objektif dan tegas. Kembalikan HANYA JSON valid sesuai format tanpa markdown fence.',
        },
      ],
    },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  });

  let lastErr = '';
  for (const model of MODEL_CHAIN) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        const errText = await res.text();
        lastErr = `${model} (${res.status}): ${errText.slice(0, 140)}`;
        if ([404, 429, 500, 503].includes(res.status)) {
          await sleep(res.status === 429 ? 2500 : 600);
          continue;
        }
        throw new Error(lastErr);
      }
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        lastErr = `${model}: respons kosong`;
        continue;
      }
      const parsed = extractJson(text);
      return { parsed, model };
    } catch (e) {
      clearTimeout(timer);
      lastErr = `${model}: ${e.message || e.name}`;
      if (String(e.message).includes('400')) throw e;
    }
  }
  throw new Error(`Semua model gagal: ${lastErr}`);
}

async function main() {
  const raw = await fs.readFile(DB_PATH, 'utf8');
  const db = JSON.parse(raw);

  const exam = db.exams.find((e) => e.id === examId);
  if (!exam) throw new Error(`Exam "${examId}" tidak ditemukan.`);

  const settings = db.settingsByUser?.[exam.userId] || {};
  const apiKey = settings.geminiApiKey || process.env.GEMINI_API_KEY || '';
  if (!apiKey) throw new Error('Gemini API Key tidak ditemukan di settings maupun .env.');

  const officialRubrics = exam.rubrics || [];
  const totalWeight = officialRubrics.reduce((a, r) => a + (Number(r.weight) || 0), 0);
  const officialCount = officialRubrics.length;
  const prompt = buildPrompt(exam);

  const candidates = db.submissions.filter((s) => {
    if (s.examId !== exam.id) return false;
    if (s.gradingResult?.isManuallyOverridden) return false;
    if (forceAll) return true;
    const count = s.gradingResult?.rubricScores?.length || 0;
    const flaggedRecomp = (s.gradingResult?.auditLog || []).some((l) =>
      String(l.actor || '').includes('Recompute Pembagi Resmi')
    );
    return count < officialCount || flaggedRecomp;
  });

  const targets = candidates.slice(0, limit);
  console.log(
    `Exam: "${exam.examName}" | Rubrik resmi: ${officialCount} (bobot ${totalWeight})`
  );
  console.log(
    `Target re-evaluate: ${targets.length} dari ${candidates.length} kandidat | Model utama: ${MODEL_CHAIN[0]}`
  );
  if (targets.length === 0) {
    console.log('Semua submission sudah memiliki rubrik lengkap!');
    return;
  }

  // Backup once before starting
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(process.cwd(), 'data', `zangrade-db.backup-${stamp}.json`);
  await fs.writeFile(backupPath, raw, 'utf8');
  console.log(`Backup: ${backupPath}\n`);

  let okCount = 0;
  let errCount = 0;

  for (let i = 0; i < targets.length; i++) {
    const sub = targets[i];
    const label = `[${String(i + 1).padStart(2)}/${targets.length}] ${sub.student.name.slice(0, 30).padEnd(30)}`;
    try {
      const images = [];
      for (const p of sub.pages || []) {
        const img = await readPageBase64(p.enhancedUrl || p.originalUrl);
        if (img) images.push(img);
      }
      if (images.length === 0) {
        console.log(`${label} | SKIP (foto tidak ditemukan)`);
        continue;
      }

      const { parsed, model } = await callGemini({ apiKey, prompt, images });
      const returnedList = Array.isArray(parsed.rubric_scores) ? parsed.rubric_scores : [];
      const byId = new Map();
      for (const item of returnedList) {
        if (item?.rubric_id && !byId.has(item.rubric_id)) {
          byId.set(item.rubric_id, item);
        }
      }

      const completeScores = officialRubrics.map((r, idx) => {
        const hit = byId.get(r.id);
        const maxScore = Number(r.weight) || 0;
        if (hit) {
          const score = clamp(Number(hit.score) || 0, 0, maxScore);
          const ev = Array.isArray(hit.evidence) ? hit.evidence : [];
          return {
            id: `rs_${sub.id}_re_${idx}`,
            rubricId: r.id,
            criterion: r.criterion,
            questionLabel: r.questionLabel,
            maxScore,
            score,
            evidence: ev,
            confidence: clamp(Number(hit.confidence) || 0.85, 0, 1),
            status: hit.status || (score === 0 ? 'missing' : score >= maxScore * 0.8 ? 'met' : 'partial'),
          };
        }
        return {
          id: `rs_${sub.id}_miss_${idx}`,
          rubricId: r.id,
          criterion: r.criterion,
          questionLabel: r.questionLabel,
          maxScore,
          score: 0,
          evidence: ['Tidak ditemukan pada jawaban mahasiswa.'],
          confidence: 0.7,
          status: 'missing',
        };
      });

      const earned = completeScores.reduce((a, r) => a + r.score, 0);
      const rawScore = Math.round((earned / totalWeight) * 1000) / 10;
      const finalScore =
        exam.scoringMode === 'direct_score'
          ? Math.round(clamp(rawScore, exam.minScore, exam.maxScore) * 10) / 10
          : Math.round(
              (exam.minScore + (rawScore / 100) * (exam.maxScore - exam.minScore)) * 10
            ) / 10;

      const prevFinal = sub.gradingResult?.finalScore;
      const now = new Date().toISOString();
      const conf = clamp(Number(parsed.confidence) || 0.85, 0, 1);

      sub.aiConfidence = conf;
      sub.status = conf < 0.8 || finalScore < 70 ? 'review' : 'completed';
      sub.needReviewReason =
        sub.status === 'review'
          ? [
              conf < 0.8 ? `AI Confidence ${Math.round(conf * 100)}%` : null,
              finalScore < 70 ? `Nilai < 70 (${finalScore})` : null,
            ]
              .filter(Boolean)
              .join(' • ')
          : undefined;
      sub.gradingResult = {
        ...(sub.gradingResult || {}),
        id: sub.gradingResult?.id || `gr_${sub.id}`,
        submissionId: sub.id,
        rubricScores: completeScores,
        rawScore,
        aiScore: finalScore,
        finalScore,
        isManuallyOverridden: false,
        reason: parsed.reason || sub.gradingResult?.reason || '',
        confidence: conf,
        modelName: model,
        provider: 'gemini',
        gradingPolicyVersion: exam.gradingPolicyVersion,
        strictnessUsed: exam.strictness,
        auditLog: [
          ...(sub.gradingResult?.auditLog || []),
          {
            id: `log_batch_${Date.now()}_${i}`,
            timestamp: now,
            actor: `ZanGrade Batch Re-grade (${model})`,
            action: 're_evaluated',
            detail: `Evaluasi ulang lengkap ${byId.size}/${officialCount} butir rubrik (total bobot ${totalWeight}).`,
            previousScore: prevFinal,
            newScore: finalScore,
          },
        ],
        createdAt: sub.gradingResult?.createdAt || now,
        updatedAt: now,
      };
      sub.updatedAt = now;

      // Save progress after every student (resumable if interrupted)
      const tmp = `${DB_PATH}.batch.tmp`;
      await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
      await fs.rename(tmp, DB_PATH);

      okCount++;
      console.log(
        `${label} | ${model.padEnd(21)} | rubrik ${String(byId.size).padStart(2)}/${officialCount} | ${String(prevFinal).padStart(5)} -> ${String(finalScore).padStart(5)}`
      );
      await sleep(1200);
    } catch (err) {
      errCount++;
      console.log(`${label} | GAGAL: ${err.message}`);
      await sleep(2000);
    }
  }

  console.log(`\nSelesai! Berhasil: ${okCount} | Gagal: ${errCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
