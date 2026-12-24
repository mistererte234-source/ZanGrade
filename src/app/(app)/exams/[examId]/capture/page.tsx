'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  Upload,
  RotateCw,
  CheckCircle2,
  Loader2,
  ArrowRight,
  AlertTriangle,
  Plus,
  Trash2,
  Layers,
  Users,
} from 'lucide-react';
import { preprocessAnswerFile, type PreprocessedImage } from '@/lib/image-preprocess';
import { getOperatorHeaders, getOperatorId } from '@/lib/operator';
import type { Exam, PresenceOperator, Submission } from '@/types/zangrade';

interface CapturedPage {
  id: string;
  rawFile: File;
  rotation: 0 | 90 | 180 | 270;
  processed: PreprocessedImage;
}

/**
 * PRD §12, §44 & §45 — Quick Capture Mode (Mobile-first + Multi-Page):
 * PHOTO (1 or more pages) -> ANALYZE -> GRADE -> SAVE -> NEXT
 */
export default function QuickCapturePage() {
  const params = useParams<{ examId: string }>();
  const examId = params.examId;

  const [exam, setExam] = useState<Exam | null>(null);
  const [pages, setPages] = useState<CapturedPage[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [studentHint, setStudentHint] = useState('');
  const [processingFile, setProcessingFile] = useState(false);
  const [grading, setGrading] = useState(false);
  const [lastResult, setLastResult] = useState<Submission | null>(null);
  const [sessionCount, setSessionCount] = useState(0);
  const [totalExamCount, setTotalExamCount] = useState<number | null>(null);
  const [operators, setOperators] = useState<PresenceOperator[]>([]);
  const [dupConflict, setDupConflict] = useState<{
    message: string;
    existingSubmission: Submission;
    detectedScore?: number;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/exams/${examId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.exam) setExam(data.exam);
        if (typeof data?.stats?.total === 'number') setTotalExamCount(data.stats.total);
        if (Array.isArray(data?.operators)) setOperators(data.operators);
      });
  }, [examId]);

  // Live heartbeat for Mode Keroyokan
  useEffect(() => {
    let active = true;
    async function beat() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const res = await fetch('/api/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getOperatorHeaders() },
          body: JSON.stringify({ examId, activity: 'capture' }),
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (Array.isArray(data?.operators)) setOperators(data.operators);
        if (typeof data?.syncMeta?.submissionCount === 'number') {
          setTotalExamCount(data.syncMeta.submissionCount);
        }
      } catch {
        // ignore transient network glitches
      }
    }
    beat();
    const timer = setInterval(beat, 7000);
    return () => {
      active = false;
      clearInterval(timer);
      fetch('/api/presence', {
        method: 'DELETE',
        headers: getOperatorHeaders(),
        keepalive: true,
      }).catch(() => undefined);
    };
  }, [examId]);

  async function handleAddFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setDupConflict(null);
    setLastResult(null);
    setProcessingFile(true);
    try {
      const files = Array.from(fileList);
      const added: CapturedPage[] = [];
      for (const file of files) {
        const processed = await preprocessAnswerFile(file, 0);
        added.push({
          id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          rawFile: file,
          rotation: 0,
          processed,
        });
      }
      setPages((prev) => {
        const next = [...prev, ...added];
        setActiveIdx(next.length - 1);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setProcessingFile(false);
    }
  }

  async function handleRotateActive() {
    const current = pages[activeIdx];
    if (!current) return;
    setProcessingFile(true);
    try {
      const nextRot = (((current.rotation + 90) % 360) as 0 | 90 | 180 | 270);
      const processed = await preprocessAnswerFile(current.rawFile, nextRot);
      setPages((prev) =>
        prev.map((p, i) =>
          i === activeIdx ? { ...p, rotation: nextRot, processed } : p
        )
      );
    } finally {
      setProcessingFile(false);
    }
  }

  function handleRemovePage(idx: number) {
    setPages((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setActiveIdx((cur) => Math.max(0, Math.min(cur, next.length - 1)));
      return next;
    });
  }

  async function handleGradeAndSave(allowDuplicate = false) {
    if (pages.length === 0) return;
    setGrading(true);
    setError('');
    if (allowDuplicate) setDupConflict(null);
    try {
      const res = await fetch(`/api/exams/${examId}/submissions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getOperatorHeaders(),
        },
        body: JSON.stringify({
          studentNameHint: studentHint.trim() || undefined,
          allowDuplicate: true,
          saveOnly: true,
          pages: pages.map((p) => ({
            originalBase64: p.processed.originalBase64,
            enhancedBase64: p.processed.enhancedBase64,
            mimeType: p.processed.mimeType,
            filename: p.processed.filename,
          })),
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === 'DUPLICATE_STUDENT' && data.existingSubmission) {
        setDupConflict({
          message: data.error,
          existingSubmission: data.existingSubmission,
          detectedScore: data.detectedScore,
        });
        return;
      }
      if (!res.ok) throw new Error(data.error);
      setDupConflict(null);
      setLastResult(data.submission);
      setSessionCount((c) => c + 1);
      setTotalExamCount((c) => (typeof c === 'number' ? c + 1 : c));
      setPages([]);
      setActiveIdx(0);
      setStudentHint('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menganalisis foto.');
    } finally {
      setGrading(false);
    }
  }

  const activePage = pages[activeIdx];
  const myOpId = typeof window !== 'undefined' ? getOperatorId() : '';
  const peerCount = operators.filter((o) => o.operatorId !== myOpId).length;

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/exams/${examId}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Selesai & Lihat Rekap
        </Link>
        <div className="flex items-center gap-1.5">
          {peerCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium">
              <Users className="w-3 h-3" /> +{peerCount} tim aktif
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-medium">
            HP ini: {sessionCount}
            {typeof totalExamCount === 'number' ? ` • Total tim: ${totalExamCount}` : ''}
          </span>
        </div>
      </div>

      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          Quick Capture Mode
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {exam ? `${exam.examName} (${exam.className})` : 'Memuat ujian...'} — Mendukung 1 atau multi-halaman (Hal 1, 2, 3+) per mahasiswa.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {dupConflict && (
        <div className="card-minimal p-4 border-amber-300 bg-amber-50/70 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-amber-950">
                Anti-Duplikat: Mahasiswa Ini Sudah Diinput!
              </p>
              <p className="text-amber-900 leading-relaxed">{dupConflict.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href={`/exams/${examId}/students/${dupConflict.existingSubmission.id}`}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-medium hover:bg-amber-100/50"
            >
              Lihat Data Existing
            </Link>
            <button
              type="button"
              onClick={() => {
                setDupConflict(null);
                setPages([]);
                setActiveIdx(0);
                setStudentHint('');
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              Lewati & Foto Berikutnya
            </button>
            <button
              type="button"
              disabled={grading}
              onClick={() => handleGradeAndSave(true)}
              className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-100/60 text-xs font-medium cursor-pointer"
            >
              Tetap Simpan Baru
            </button>
          </div>
        </div>
      )}

      {/* Last Saved Instant Card */}
      {lastResult && pages.length === 0 && (
        <div className="card-minimal p-5 border-emerald-200 bg-emerald-50/40 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Foto tersimpan ke VPS ({lastResult.pages.length} halaman)
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-1">
                {lastResult.student.name}
              </h2>
              <p className="text-xs text-slate-500">
                {lastResult.gradingResult
                  ? `Nilai: ${lastResult.gradingResult.finalScore}`
                  : 'Status: Menunggu koreksi (tanpa AI otomatis)'}
              </p>
            </div>
            {lastResult.gradingResult && (
              <div className="text-right">
                <span className="text-3xl font-bold text-slate-900 font-mono">
                  {lastResult.gradingResult.finalScore}
                </span>
                <span className="block text-[11px] text-slate-500">/ {exam?.maxScore ?? 100}</span>
              </div>
            )}
          </div>

          {lastResult.gradingResult?.reason && (
            <p className="text-xs text-slate-700 leading-relaxed bg-white/80 rounded-xl p-3 border border-slate-200/70">
              {lastResult.gradingResult.reason}
            </p>
          )}

          {lastResult.status === 'review' && (
            <div className="flex items-center gap-1.5 text-xs text-amber-700">
              <AlertTriangle className="w-3.5 h-3.5" /> Ditandai untuk review dosen.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Link
              href={`/exams/${examId}/students/${lastResult.id}`}
              className="text-xs font-medium text-slate-700 hover:text-slate-950 underline"
            >
              Lihat detail / Override
            </Link>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload File
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf,.heic"
                  onChange={(e) => {
                    handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                Potret Berikutnya
                <ArrowRight className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Initial Trigger vs Multi-Page Staging */}
      {pages.length === 0 ? (
        <div className="card-minimal p-8 flex flex-col items-center justify-center gap-5 text-center">
          <div className="w-16 h-16 rounded-3xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
            {processingFile ? (
              <Loader2 className="w-7 h-7 animate-spin" />
            ) : (
              <Camera className="w-7 h-7" />
            )}
          </div>
          <div>
            <p className="text-base font-semibold text-slate-900">
              Potret atau Upload Lembar Jawaban
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Potret <strong>Hal 1 (Lembar Soal / Nama &amp; NIM)</strong> dulu, lalu klik <strong>+ Hal 2 (Jawaban)</strong>, terus tekan <strong>Simpan</strong> (langsung masuk VPS tanpa nunggu AI).
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
            <label className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer">
              <Camera className="w-4 h-4" />
              Potret Kamera HP
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
            <label className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium cursor-pointer">
              <Upload className="w-4 h-4" />
              Pilih File / Galeri (Multi)
              <input
                type="file"
                multiple
                accept="image/*,application/pdf,.heic"
                onChange={(e) => {
                  handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>
      ) : (
        <div className="card-minimal p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-slate-500" />
              Halaman {activeIdx + 1} dari {pages.length} (1 Mahasiswa)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={processingFile}
                onClick={handleRotateActive}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" /> Putar 90°
              </button>
              <button
                type="button"
                onClick={() => handleRemovePage(activeIdx)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Active Page Preview */}
          {activePage && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-h-[380px] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePage.processed.previewUrl}
                alt={`Preview halaman ${activeIdx + 1}`}
                className="max-h-[380px] w-auto object-contain"
              />
            </div>
          )}

          {/* Multi-Page Strip + Add Page Buttons */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {pages.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`relative shrink-0 w-16 h-20 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    idx === activeIdx
                      ? 'border-slate-900 ring-2 ring-slate-900/15'
                      : 'border-slate-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.processed.previewUrl}
                    alt={`Hal ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-slate-900/80 text-white text-[10px] font-medium text-center py-0.5">
                    Hal {idx + 1}
                  </span>
                </button>
              ))}

              {/* Add another page via Camera */}
              <label className="shrink-0 w-24 h-20 rounded-lg border-2 border-dashed border-slate-300 hover:border-slate-900 flex flex-col items-center justify-center gap-1 text-[10px] font-medium text-slate-600 cursor-pointer bg-slate-50/70 text-center px-1">
                <Plus className="w-4 h-4" />
                <span>
                  {pages.length === 1 ? 'Hal 2 (Jawaban)' : `Potret Hal ${pages.length + 1}`}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              {/* Add another page via File */}
              <label className="shrink-0 w-20 h-20 rounded-lg border-2 border-dashed border-slate-300 hover:border-slate-900 flex flex-col items-center justify-center gap-1 text-[10px] font-medium text-slate-600 cursor-pointer bg-slate-50/70">
                <Upload className="w-3.5 h-3.5" />
                <span>File Hal {pages.length + 1}</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf,.heic"
                  onChange={(e) => {
                    handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <input
              type="text"
              value={studentHint}
              onChange={(e) => setStudentHint(e.target.value)}
              placeholder="Opsional: Nama mahasiswa (kosongkan juga aman, nanti dibaca dari foto)"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={grading}
              onClick={() => {
                setPages([]);
                setActiveIdx(0);
              }}
              className="py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Ulangi
            </button>
            <button
              type="button"
              disabled={grading || processingFile}
              onClick={() => handleGradeAndSave(true)}
              className="py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {grading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Menyimpan {pages.length} Hal...
                </>
              ) : (
                <>Simpan ({pages.length} Hal)</>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
