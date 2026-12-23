'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, FileSpreadsheet, FileJson, FileText, ArrowUpRight } from 'lucide-react';
import type { Exam, ExamStats } from '@/types/zangrade';

type ExamWithStats = Exam & { stats: ExamStats };

export default function ReportsPage() {
  const [exams, setExams] = useState<ExamWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/exams')
      .then((res) => (res.ok ? res.json() : { exams: [] }))
      .then((data) => setExams(data.exams || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Reports & Export
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Ekspor rekap nilai administrasi akademik dalam format Excel (.xlsx putih-hitam bersih), CSV, atau JSON audit.
        </p>
      </div>

      {loading ? (
        <div className="card-minimal p-8 text-center text-sm text-slate-400">
          Memuat laporan...
        </div>
      ) : exams.length === 0 ? (
        <div className="card-minimal p-8 text-center text-sm text-slate-500">
          Belum ada data ujian untuk diekspor.
        </div>
      ) : (
        <div className="grid gap-4">
          {exams.map((exam) => (
            <div key={exam.id} className="card-minimal p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <Link
                    href={`/exams/${exam.id}`}
                    className="text-base font-semibold text-slate-900 hover:underline inline-flex items-center gap-1"
                  >
                    {exam.examName} ({exam.className})
                    <ArrowUpRight className="w-4 h-4 text-slate-400" />
                  </Link>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {exam.courseName} • {exam.semester} • Policy {exam.gradingPolicyVersion}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/exams/${exam.id}/export?format=xlsx&sort=name_asc`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Export Excel (.xlsx)
                  </a>
                  <a
                    href={`/api/exams/${exam.id}/export?format=csv&sort=name_asc`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    CSV
                  </a>
                  <a
                    href={`/api/exams/${exam.id}/export?format=json&sort=name_asc`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    JSON Audit
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400 block">Mahasiswa</span>
                  <span className="font-semibold text-slate-900">{exam.stats.total}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Mean</span>
                  <span className="font-semibold text-slate-900">{exam.stats.average || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Median</span>
                  <span className="font-semibold text-slate-900">{exam.stats.median || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Highest</span>
                  <span className="font-semibold text-emerald-700">{exam.stats.highest || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Lowest</span>
                  <span className="font-semibold text-amber-700">{exam.stats.lowest || '—'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-start gap-2.5 text-xs text-slate-600">
        <Download className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <div>
          File Excel (.xlsx) mengikuti format administrasi kampus standar: <strong>latar putih, teks hitam, header bold, satu sheet, wrap text pada kolom alasan, dan auto-filter aktif</strong>.
        </div>
      </div>
    </div>
  );
}
