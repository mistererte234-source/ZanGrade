'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Search, ArrowUpRight, Trash2, Download } from 'lucide-react';
import type { Exam, ExamStats } from '@/types/zangrade';

type ExamWithStats = Exam & { stats: ExamStats };

export default function ExamsListPage() {
  const [exams, setExams] = useState<ExamWithStats[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadExams() {
    setLoading(true);
    try {
      const res = await fetch('/api/exams');
      const data = await res.json();
      setExams(data.exams || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExams();
  }, []);

  async function handleDelete(examId: string, examName: string) {
    if (
      !confirm(
        `Hapus permanen sesi "${examName}" beserta seluruh foto lembar jawaban mahasiswa? Tindakan ini tidak dapat dibatalkan.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/exams/${examId}`, { method: 'DELETE' });
    if (res.ok) {
      setExams((prev) => prev.filter((e) => e.id !== examId));
    }
  }

  const filtered = exams.filter((e) => {
    const q = query.toLowerCase();
    return (
      e.examName.toLowerCase().includes(q) ||
      e.courseName.toLowerCase().includes(q) ||
      e.className.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Sesi Penilaian
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola seluruh ujian, rubrik, dan hasil koreksi mahasiswa.
          </p>
        </div>
        <Link
          href="/exams/new"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Penilaian Baru
        </Link>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari mata kuliah, nama ujian, atau kelas..."
          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="card-minimal p-8 text-center text-sm text-slate-400">
          Memuat daftar ujian...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card-minimal p-10 text-center text-sm text-slate-500">
          Tidak ada sesi penilaian yang cocok.
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((exam) => (
            <div
              key={exam.id}
              className="card-minimal p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link
                    href={`/exams/${exam.id}`}
                    className="text-base font-semibold text-slate-900 hover:underline inline-flex items-center gap-1"
                  >
                    {exam.examName}
                    <ArrowUpRight className="w-4 h-4 text-slate-400" />
                  </Link>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs">
                    {exam.className}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {exam.courseName} • {exam.semester} • {exam.stats.total} mahasiswa • Rata-rata{' '}
                  {exam.stats.average || '—'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/exams/${exam.id}/export`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel
                </a>
                <Link
                  href={`/exams/${exam.id}`}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                >
                  Kelola
                </Link>
                <button
                  onClick={() => handleDelete(exam.id, exam.examName)}
                  title="Hapus permanen ujian"
                  className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
