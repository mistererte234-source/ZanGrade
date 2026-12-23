'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  FileText,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  Camera,
  Download,
  Lock,
} from 'lucide-react';
import type { Exam, ExamStats } from '@/types/zangrade';

type ExamWithStats = Exam & { stats: ExamStats };

export default function DashboardPage() {
  const [exams, setExams] = useState<ExamWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/exams')
      .then((res) => (res.ok ? res.json() : { exams: [] }))
      .then((data) => setExams(data.exams || []))
      .finally(() => setLoading(false));
  }, []);

  const totalStudents = exams.reduce((acc, e) => acc + e.stats.total, 0);
  const totalCompleted = exams.reduce((acc, e) => acc + e.stats.completed, 0);
  const totalReview = exams.reduce((acc, e) => acc + e.stats.needReview, 0);
  const scoredExams = exams.filter((e) => e.stats.average > 0);
  const overallAvg =
    scoredExams.length > 0
      ? Math.round(
          (scoredExams.reduce((acc, e) => acc + e.stats.average, 0) /
            scoredExams.length) *
            10
        ) / 10
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Foto → AI baca → AI nilai → dosen review → selesai.
          </p>
        </div>
        <Link
          href="/exams/new"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-all shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Penilaian Baru
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Total Sesi Ujian</p>
          <p className="text-2xl font-semibold text-slate-900 mt-1">{exams.length}</p>
          <p className="text-[11px] text-slate-400 mt-1">Policy terkunci & teraudit</p>
        </div>
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Lembar Dinilai</p>
          <p className="text-2xl font-semibold text-slate-900 mt-1">
            {totalCompleted}
            <span className="text-sm font-normal text-slate-400"> / {totalStudents}</span>
          </p>
          <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Siap rekap & export
          </p>
        </div>
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Perlu Review Dosen</p>
          <p className="text-2xl font-semibold text-amber-600 mt-1">{totalReview}</p>
          <p className="text-[11px] text-slate-400 mt-1">Confidence &lt;80% atau &lt;70</p>
        </div>
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Rata-rata Kelas</p>
          <p className="text-2xl font-semibold text-slate-900 mt-1">
            {overallAvg > 0 ? overallAvg : '—'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Berbasis rubrik objektif</p>
        </div>
      </div>

      {/* Active Exams */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800">Sesi Penilaian Terbaru</h2>
          <Link
            href="/exams"
            className="text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            Lihat semua →
          </Link>
        </div>

        {loading ? (
          <div className="card-minimal p-8 text-center text-sm text-slate-400">
            Memuat sesi penilaian...
          </div>
        ) : exams.length === 0 ? (
          <div className="card-minimal p-10 text-center space-y-3">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <div>
              <p className="text-sm font-medium text-slate-800">Belum ada sesi penilaian</p>
              <p className="text-xs text-slate-500 mt-1">
                Buat sesi ujian pertama Anda, tentukan materi & rubrik, lalu upload foto lembar jawaban.
              </p>
            </div>
            <Link
              href="/exams/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Sesi Pertama
            </Link>
          </div>
        ) : (
          <div className="grid gap-3.5">
            {exams.map((exam) => {
              const activeTopics = exam.topics
                .filter((t) => t.activeForGrading)
                .map((t) => t.name);
              const ignoredTopics = exam.topics
                .filter((t) => !t.activeForGrading)
                .map((t) => t.name);
              const progressPct =
                exam.stats.total > 0
                  ? Math.round(
                      ((exam.stats.completed + exam.stats.needReview) / exam.stats.total) *
                        100
                    )
                  : 0;

              return (
                <div
                  key={exam.id}
                  className="card-minimal p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 transition-all"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/exams/${exam.id}`}
                        className="text-base font-semibold text-slate-900 hover:underline inline-flex items-center gap-1"
                      >
                        {exam.examName}
                        <ArrowUpRight className="w-4 h-4 text-slate-400" />
                      </Link>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                        {exam.className}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-mono">
                        {exam.gradingPolicyVersion}
                      </span>
                      {exam.standardLocked && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                          <Lock className="w-3 h-3" /> Standard Locked
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500">
                      {exam.courseName} • {exam.semester} • Skala {exam.minScore}–{exam.maxScore}
                    </p>

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {activeTopics.map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded-full bg-slate-900 text-white font-medium"
                        >
                          ✓ Dinilai: {t}
                        </span>
                      ))}
                      {ignoredTopics.map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 line-through"
                        >
                          Diabaikan: {t}
                        </span>
                      ))}
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span>
                        <strong className="text-slate-900">{exam.stats.total}</strong> Mahasiswa
                      </span>
                      <span className="text-emerald-700">
                        <strong>{exam.stats.completed}</strong> Selesai
                      </span>
                      {exam.stats.needReview > 0 && (
                        <span className="text-amber-600 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <strong>{exam.stats.needReview}</strong> Perlu Review
                        </span>
                      )}
                      {exam.stats.average > 0 && (
                        <span>
                          Rata-rata: <strong className="text-slate-900">{exam.stats.average}</strong>
                        </span>
                      )}
                    </div>

                    <div className="w-full max-w-md h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-900 rounded-full transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    <Link
                      href={`/exams/${exam.id}/capture`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Quick Capture
                    </Link>
                    <a
                      href={`/api/exams/${exam.id}/export`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Excel
                    </a>
                    <Link
                      href={`/exams/${exam.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                    >
                      Buka Sesi
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
