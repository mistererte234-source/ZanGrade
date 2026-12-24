import fs from 'node:fs/promises';
import path from 'node:path';

const DB_PATH = path.join(process.cwd(), 'data', 'zangrade-db.json');
const TARGET_EXAM_ID = process.argv[2] || 'exam_sosiologi_gizi_uas';
const DRY_RUN = process.argv.includes('--dry-run');

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

async function main() {
  const raw = await fs.readFile(DB_PATH, 'utf8');
  const db = JSON.parse(raw);

  const exam = db.exams.find((e) => e.id === TARGET_EXAM_ID);
  if (!exam) {
    console.error(`Exam "${TARGET_EXAM_ID}" tidak ditemukan.`);
    process.exit(1);
  }

  const officialRubrics = exam.rubrics || [];
  const officialTotalWeight = officialRubrics.reduce(
    (acc, r) => acc + (Number(r.weight) || 0),
    0
  );
  if (officialTotalWeight <= 0) {
    console.error('Total bobot rubrik resmi tidak valid.');
    process.exit(1);
  }

  const subs = db.submissions.filter((s) => s.examId === exam.id);
  console.log(
    `Exam: "${exam.examName}" | ${officialRubrics.length} rubrik resmi (total bobot = ${officialTotalWeight}) | ${subs.length} mahasiswa`
  );
  if (DRY_RUN) console.log('MODE: DRY-RUN (tidak menyimpan perubahan)\n');

  let changedCount = 0;
  let skippedOverride = 0;
  const now = new Date().toISOString();

  for (const sub of subs) {
    const gr = sub.gradingResult;
    if (!gr) continue;
    if (gr.isManuallyOverridden) {
      skippedOverride++;
      continue;
    }

    const existingById = new Map();
    for (const rs of gr.rubricScores || []) {
      if (rs.rubricId && !existingById.has(rs.rubricId)) {
        existingById.set(rs.rubricId, rs);
      }
    }

    // Build complete rubric score array matching all official exam rubrics
    const completeScores = officialRubrics.map((r, idx) => {
      const hit = existingById.get(r.id);
      if (hit) {
        const maxScore = Number(r.weight) || Number(hit.maxScore) || 0;
        const score = clamp(Number(hit.score) || 0, 0, maxScore);
        return {
          ...hit,
          rubricId: r.id,
          criterion: hit.criterion || r.criterion,
          questionLabel: hit.questionLabel || r.questionLabel,
          maxScore,
          score,
        };
      }
      return {
        id: `rs_${sub.id}_miss_${idx}`,
        rubricId: r.id,
        criterion: r.criterion,
        questionLabel: r.questionLabel,
        maxScore: Number(r.weight) || 0,
        score: 0,
        evidence: ['Tidak disebutkan / dilewati pada penilaian AI awal (dinilai 0).'],
        confidence: gr.confidence ?? sub.aiConfidence ?? 0.8,
        status: 'missing',
      };
    });

    const totalEarned = completeScores.reduce((acc, r) => acc + r.score, 0);
    const newRaw = Math.round((totalEarned / officialTotalWeight) * 1000) / 10;
    const newFinal =
      exam.scoringMode === 'direct_score'
        ? Math.round(clamp(newRaw, exam.minScore, exam.maxScore) * 10) / 10
        : Math.round(
            (exam.minScore + (newRaw / 100) * (exam.maxScore - exam.minScore)) * 10
          ) / 10;

    const prevFinal = gr.finalScore;
    const prevCount = (gr.rubricScores || []).length;

    if (prevFinal !== newFinal || prevCount !== officialRubrics.length) {
      changedCount++;
      console.log(
        `• ${sub.student.name.padEnd(32).slice(0, 32)} | rubrik: ${String(prevCount).padStart(2)}/${officialRubrics.length} | earned: ${String(totalEarned).padStart(3)}/${officialTotalWeight} | ${prevFinal} -> ${newFinal}`
      );

      if (!DRY_RUN) {
        gr.rubricScores = completeScores;
        gr.rawScore = newRaw;
        gr.aiScore = newFinal;
        gr.finalScore = newFinal;
        gr.updatedAt = now;
        gr.auditLog = [
          ...(gr.auditLog || []),
          {
            id: `log_recomp_${Date.now()}_${changedCount}`,
            timestamp: now,
            actor: 'ZanGrade Fix (Recompute Pembagi Resmi)',
            action: 're_evaluated',
            detail: `Skor dihitung ulang memakai pembagi total bobot resmi (${officialTotalWeight}, sebelumnya ${prevCount}/${officialRubrics.length} butir).`,
            previousScore: prevFinal,
            newScore: newFinal,
          },
        ];
        if (newFinal < 70 && sub.status === 'completed') {
          sub.status = 'review';
          sub.needReviewReason = `Nilai hasil koreksi pembagi < 70 (${newFinal}) — cek apakah ada butir yang terlewat AI.`;
        }
        sub.updatedAt = now;
      }
    }
  }

  console.log(
    `\nRingkasan: ${changedCount} mahasiswa disesuaikan, ${skippedOverride} manual override dilewati (aman).`
  );

  if (!DRY_RUN && changedCount > 0) {
    const stamp = now.replace(/[:.]/g, '-');
    const backupPath = path.join(
      process.cwd(),
      'data',
      `zangrade-db.backup-${stamp}.json`
    );
    await fs.writeFile(backupPath, raw, 'utf8');
    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    console.log(`Backup tersimpan di: ${backupPath}`);
    console.log('Database berhasil diperbarui.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
