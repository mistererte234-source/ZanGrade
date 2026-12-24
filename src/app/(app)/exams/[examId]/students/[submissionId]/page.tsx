'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Save,
  ZoomIn,
  ZoomOut,
  History,
  Eye,
  Sparkles,
  Edit3,
  Trash2,
  Users,
} from 'lucide-react';
import { getOperatorHeaders, getOperatorId } from '@/lib/operator';
import type { Exam, PresenceOperator, RubricScore, Submission } from '@/types/zangrade';

/**
 * PRD §26 & §27 — Student Detail Page with Split Layout & Evidence Highlighting
 */
export default function StudentDetailPage() {
  const params = useParams<{ examId: string; submissionId: string }>();
  const router = useRouter();
  const { examId, submissionId } = params;

  const [submission, setSubmission] = useState<Submission | null>(null);
  const [exam, setExam] = useState<Exam | null>(null);
  const [loading, setLoading] = useState(true);

  // Left pane viewer state
  const [imageMode, setImageMode] = useState<'enhanced' | 'original'>('enhanced');
  const [pageIdx, setPageIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [activeRubricId, setActiveRubricId] = useState<string | null>(null);

  // Right pane editing / override state
  const [editName, setEditName] = useState('');
  const [editNim, setEditNim] = useState('');
  const [overrideScore, setOverrideScore] = useState('');
  const [overrideNote, setOverrideNote] = useState('');
  const [editReason, setEditReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [reevaluating, setReevaluating] = useState(false);
  const [toast, setToast] = useState('');
  const [operators, setOperators] = useState<PresenceOperator[]>([]);
  const [conflictSubmission, setConflictSubmission] = useState<Submission | null>(null);

  const applySubmissionToForm = useCallback((sub: Submission) => {
    setSubmission(sub);
    setEditName(sub.student.name || '');
    setEditNim(sub.student.studentId || '');
    setOverrideScore(String(sub.gradingResult?.finalScore ?? ''));
    setEditReason(sub.gradingResult?.reason || '');
  }, []);

  const loadDetail = useCallback(async () => {
    try {
      const res = await fetch(`/api/submissions/${submissionId}`);
      if (!res.ok) {
        router.replace(`/exams/${examId}`);
        return;
      }
      const data = await res.json();
      setExam(data.exam);
      applySubmissionToForm(data.submission);
      setConflictSubmission(null);
    } finally {
      setLoading(false);
    }
  }, [applySubmissionToForm, examId, router, submissionId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  // Live co-presence heartbeat so teammates see who is editing this student
  useEffect(() => {
    let active = true;
    async function beat() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const res = await fetch('/api/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getOperatorHeaders() },
          body: JSON.stringify({
            examId,
            submissionId,
            activity: 'student',
            studentName: submission?.student.name,
          }),
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (Array.isArray(data?.operators)) setOperators(data.operators);
      } catch {
        // ignore transient errors
      }
    }
    beat();
    const timer = setInterval(beat, 6000);
    return () => {
      active = false;
      clearInterval(timer);
      fetch('/api/presence', {
        method: 'DELETE',
        headers: getOperatorHeaders(),
        keepalive: true,
      }).catch(() => undefined);
    };
  }, [examId, submission?.student.name, submissionId]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }

  async function handleSaveChanges(markCompleted = false, forceOverwrite = false) {
    if (!submission) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/submissions/${submissionId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...getOperatorHeaders(),
        },
        body: JSON.stringify({
          studentName: editName,
          studentId: editNim || null,
          finalScore: overrideScore !== '' ? Number(overrideScore) : undefined,
          reason: editReason,
          overrideNote: overrideNote || undefined,
          markCompleted,
          expectedUpdatedAt: submission.updatedAt,
          forceOverwrite,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === 'CONFLICT' && data.currentSubmission) {
        setConflictSubmission(data.currentSubmission);
        showToast('Konflik terdeteksi: penilai lain baru saja mengubah data ini.');
        return;
      }
      if (!res.ok) throw new Error(data.error);
      applySubmissionToForm(data.submission);
      setConflictSubmission(null);
      setOverrideNote('');
      showToast(markCompleted ? 'Disimpan & ditandai selesai review.' : 'Perubahan berhasil disimpan.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReevaluate(
    mode: 'strict' | 'lenient' | 'balanced' | 'latest_rubric',
    questionFilterId?: string,
    forceOverwrite = false
  ) {
    if (!submission) return;
    setReevaluating(true);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/re-evaluate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getOperatorHeaders(),
        },
        body: JSON.stringify({
          mode,
          questionFilterId,
          expectedUpdatedAt: submission.updatedAt,
          forceOverwrite,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === 'CONFLICT' && data.currentSubmission) {
        setConflictSubmission(data.currentSubmission);
        showToast('Konflik terdeteksi sebelum hasil evaluasi disimpan.');
        return;
      }
      if (!res.ok) throw new Error(data.error);
      applySubmissionToForm(data.submission);
      setConflictSubmission(null);
      showToast('Evaluasi ulang AI selesai.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal evaluasi ulang.');
    } finally {
      setReevaluating(false);
    }
  }

  async function handleDeleteSubmission() {
    if (!confirm('Hapus data lembar jawaban mahasiswa ini?')) return;
    const res = await fetch(`/api/submissions/${submissionId}`, {
      method: 'DELETE',
      headers: getOperatorHeaders(),
    });
    if (res.ok) router.replace(`/exams/${examId}`);
  }

  if (loading || !submission || !exam) {
    return (
      <div className="card-minimal p-10 text-center text-sm text-slate-400">
        Memuat detail penilaian mahasiswa...
      </div>
    );
  }

  const gr = submission.gradingResult;
  const activePage = submission.pages[pageIdx] || submission.pages[0];
  const imgSrc = activePage
    ? imageMode === 'enhanced'
      ? activePage.enhancedUrl
      : activePage.originalUrl
    : '';

  const selectedRubric: RubricScore | undefined = gr?.rubricScores.find(
    (r) => r.id === activeRubricId
  );
  const highlightBox = selectedRubric?.evidenceRegions?.[0]?.box;

  const confPct = Math.round(submission.aiConfidence * 100);
  const myOpId = typeof window !== 'undefined' ? getOperatorId() : '';
  const coViewers = operators.filter(
    (o) => o.operatorId !== myOpId && o.submissionId === submissionId
  );
  const confBadgeClass =
    submission.aiConfidence >= 0.9
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : submission.aiConfidence >= 0.7
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-red-50 text-red-700 border-red-200';

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/exams/${examId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke {exam.examName}
          </Link>
        </div>
        <div className="flex items-center gap-2">
          {toast && (
            <span className="px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-medium">
              {toast}
            </span>
          )}
          <button
            type="button"
            onClick={handleDeleteSubmission}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 text-xs cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Hapus
          </button>
        </div>
      </div>

      {/* Co-presence & Conflict Banners (Mode Keroyokan) */}
      {coViewers.length > 0 && (
        <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 px-4 py-3 flex items-center gap-2.5 text-xs text-indigo-950">
          <Users className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>
            <strong>Sedang dibuka bareng:</strong>{' '}
            {coViewers.map((c) => c.operatorName).join(', ')} juga lagi membuka lembar
            mahasiswa ini. Koordinasikan sebelum klik Simpan biar nggak saling timpa.
          </span>
        </div>
      )}

      {conflictSubmission && (
        <div className="card-minimal p-4 border-amber-300 bg-amber-50/80 space-y-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-950">
                Proteksi Anti-Timpa: Data Baru Saja Diubah oleh{' '}
                {conflictSubmission.lastEditedBy || 'Penilai Lain'}!
              </p>
              <p className="text-amber-900">
                Nilai terbaru di server sekarang{' '}
                <strong className="font-mono">
                  {conflictSubmission.gradingResult?.finalScore ?? '—'}
                </strong>{' '}
                (Nama: <strong>{conflictSubmission.student.name}</strong>), sedangkan di
                layar Anda tertulis <strong className="font-mono">{overrideScore}</strong>.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                applySubmissionToForm(conflictSubmission);
                setConflictSubmission(null);
                showToast('Data terbaru dari server berhasil dimuat.');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              Gunakan Data Terbaru Server
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveChanges(false, true)}
              className="px-3.5 py-1.5 rounded-xl border border-amber-300 bg-white text-amber-900 hover:bg-amber-100/60 text-xs font-medium cursor-pointer"
            >
              Tetap Timpa dengan Nilai Saya
            </button>
          </div>
        </div>
      )}

      {/* Split Layout (PRD §26) */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Lembar Jawaban + Original/Enhanced Toggle + Evidence Highlight */}
        <div className="lg:col-span-6 lg:sticky lg:top-6 space-y-3">
          <div className="card-minimal p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-0.5 rounded-lg bg-slate-100 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setImageMode('original')}
                  className={`px-3 py-1 rounded-md cursor-pointer ${
                    imageMode === 'original'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode('enhanced')}
                  className={`px-3 py-1 rounded-md cursor-pointer ${
                    imageMode === 'enhanced'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  Enhanced
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-slate-500 w-10 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2, z + 0.25))}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {selectedRubric && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
                <span>
                  <Eye className="w-3.5 h-3.5 inline mr-1" />
                  <strong>Evidence Highlight:</strong> {selectedRubric.criterion}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveRubricId(null)}
                  className="text-[11px] underline cursor-pointer shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-100 overflow-auto max-h-[680px]">
              <div
                className="relative inline-block origin-top-left transition-transform"
                style={{ transform: `scale(${zoom})`, width: '100%' }}
              >
                {imgSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imgSrc}
                    alt={`Lembar jawaban ${submission.student.name}`}
                    className="w-full h-auto block"
                  />
                ) : (
                  <div className="p-12 text-center text-xs text-slate-400">
                    Gambar tidak tersedia
                  </div>
                )}

                {/* Evidence Highlight Box Overlay (PRD §27) */}
                {highlightBox && (
                  <div
                    className="absolute border-2 border-amber-500 bg-amber-300/25 rounded-md pointer-events-none transition-all shadow-sm"
                    style={{
                      left: `${highlightBox.x * 100}%`,
                      top: `${highlightBox.y * 100}%`,
                      width: `${highlightBox.w * 100}%`,
                      height: `${highlightBox.h * 100}%`,
                    }}
                  />
                )}
              </div>
            </div>

            {submission.pages.length > 1 && (
              <div className="flex items-center gap-1.5">
                {submission.pages.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPageIdx(i)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      pageIdx === i
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Hal {p.pageNumber}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Identity, Score Override, Rubric Breakdown, Evidence, Re-evaluate, Audit */}
        <div className="lg:col-span-6 space-y-4">
          {/* Student Identity & Final Score Card */}
          <div className="card-minimal p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${confBadgeClass}`}
                  >
                    AI Confidence: {confPct}%
                  </span>
                  {submission.status === 'review' && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-medium inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Need Review
                    </span>
                  )}
                </div>

                {submission.student.nameConfidence < 0.75 && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    ⚠️ Mohon konfirmasi nama mahasiswa (keyakinan pembacaan{' '}
                    {Math.round(submission.student.nameConfidence * 100)}%).
                  </p>
                )}

                <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-0.5">
                      Nama Mahasiswa
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-0.5">NIM</label>
                    <input
                      type="text"
                      value={editNim}
                      onChange={(e) => setEditNim(e.target.value)}
                      placeholder="Kosong"
                      className="w-full px-3 py-1.5 text-sm font-mono rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0 pl-2 border-l border-slate-100">
                <span className="text-[11px] text-slate-400 block">Nilai Akhir</span>
                <span className="text-4xl font-bold text-slate-900 font-mono">
                  {gr?.finalScore ?? '—'}
                </span>
                <span className="block text-[11px] text-slate-500">
                  AI: {gr?.aiScore ?? '—'} • Raw: {gr?.rawScore ?? '—'}/100
                </span>
              </div>
            </div>

            {gr && (
              <div className="flex flex-wrap gap-1.5 text-[11px] pt-1 border-t border-slate-100">
                <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white">
                  Scope: {gr.scope}
                </span>
                {gr.ignoredSections.map((sec) => (
                  <span
                    key={sec}
                    className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 line-through"
                  >
                    Ignored: {sec}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Rubric Breakdown & Evidence Highlighting (PRD §17 & §27) */}
          {gr && (
            <div className="card-minimal p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Breakdown Rubrik & Evidence
                </h2>
                <span className="text-[11px] text-slate-400">
                  Klik komponen untuk sorot bukti di foto
                </span>
              </div>

              <div className="space-y-2.5">
                {gr.rubricScores.map((rs) => {
                  const selected = activeRubricId === rs.id;
                  const statusBadge =
                    rs.status === 'met'
                      ? '✅'
                      : rs.status === 'partial'
                        ? '🟡'
                        : rs.status === 'uncertain'
                          ? '❓'
                          : '❌';

                  return (
                    <button
                      key={rs.id}
                      type="button"
                      onClick={() =>
                        setActiveRubricId((cur) => (cur === rs.id ? null : rs.id))
                      }
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                        selected
                          ? 'border-amber-400 bg-amber-50/50 ring-1 ring-amber-300'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-slate-900">
                            {statusBadge}{' '}
                            {rs.questionLabel ? `[${rs.questionLabel}] ` : ''}
                            {rs.criterion}
                          </div>
                          {rs.evidence.length > 0 && (
                            <ul className="space-y-0.5 pl-4 list-disc text-[11px] text-slate-600">
                              {rs.evidence.map((ev, i) => (
                                <li key={i}>&ldquo;{ev}&rdquo;</li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-900 shrink-0 px-2 py-0.5 rounded bg-slate-100">
                          {rs.score}/{rs.maxScore}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Manual Override & Reason (PRD §19) */}
          <div className="card-minimal p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Edit3 className="w-4 h-4 text-slate-500" /> Kontrol Dosen (Manual Override & Alasan)
            </h2>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-medium text-slate-600 block mb-1">
                  Final Score ({exam.minScore}–{exam.maxScore})
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={exam.minScore}
                  max={exam.maxScore}
                  value={overrideScore}
                  onChange={(e) => setOverrideScore(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-bold rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-medium text-slate-600 block mb-1">
                  Catatan Audit Override (Opsional)
                </label>
                <input
                  type="text"
                  value={overrideNote}
                  onChange={(e) => setOverrideNote(e.target.value)}
                  placeholder="Contoh: Jawaban bagian bawah terbaca jelas secara langsung"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-slate-600 block mb-1">
                Alasan Obyektifitas Penilaian (Masuk ke Export Excel)
              </label>
              <textarea
                rows={3}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                className="w-full p-3 text-xs leading-relaxed rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveChanges(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Simpan Perubahan
              </button>
              {submission.status === 'review' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveChanges(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Tandai Selesai Review
                </button>
              )}
            </div>
          </div>

          {/* Re-Evaluate Options (PRD §20) */}
          <div className="card-minimal p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <RefreshCw className={`w-4 h-4 text-slate-500 ${reevaluating ? 'animate-spin' : ''}`} />
              Re-evaluate dengan AI
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={reevaluating}
                onClick={() => handleReevaluate('strict')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Lebih Ketat (Strict)
              </button>
              <button
                type="button"
                disabled={reevaluating}
                onClick={() => handleReevaluate('lenient')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Lebih Toleran (Lenient)
              </button>
              <button
                type="button"
                disabled={reevaluating}
                onClick={() => handleReevaluate('latest_rubric')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Gunakan Rubrik Terbaru
              </button>
              {exam.questions
                .filter((q) => q.activeForGrading)
                .map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    disabled={reevaluating}
                    onClick={() => handleReevaluate('balanced', q.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Hanya Soal {q.questionNumber}
                  </button>
                ))}
            </div>
          </div>

          {/* Transcription & Audit Log (PRD §48) */}
          <div className="card-minimal p-5 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Hasil Pembacaan / Transkripsi AI
              </h3>
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200/70 max-h-48 overflow-y-auto">
                {submission.transcription || 'Tidak ada transkripsi.'}
              </pre>
            </div>

            {gr && gr.auditLog.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" /> Audit Trail ({gr.modelName})
                </h3>
                <div className="space-y-2">
                  {gr.auditLog.map((log) => (
                    <div
                      key={log.id}
                      className="text-[11px] text-slate-600 flex items-start justify-between gap-2 bg-slate-50/80 px-3 py-2 rounded-lg"
                    >
                      <div>
                        <span className="font-semibold text-slate-800">{log.actor}</span> —{' '}
                        {log.detail}
                      </div>
                      <span className="text-slate-400 shrink-0 font-mono">
                        {new Date(log.timestamp).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
