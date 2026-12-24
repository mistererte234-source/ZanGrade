'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  Upload,
  Download,
  Search,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Unlock,
  Trash2,
  Loader2,
  SlidersHorizontal,
  FileSpreadsheet,
  Sparkles,
  Users,
  RefreshCw,
  Eye,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { preprocessAnswerFile } from '@/lib/image-preprocess';
import { getOperatorHeaders, getOperatorId } from '@/lib/operator';
import { getRosterProgress } from '@/lib/roster';
import type { Exam, ExamStats, PresenceOperator, Submission } from '@/types/zangrade';

type TabKey = 'rekap' | 'upload' | 'rubrik';
type SortKey = 'score_asc' | 'score_desc' | 'name_asc' | 'nim_asc';

interface StagedPagePayload {
  originalBase64: string;
  enhancedBase64?: string;
  mimeType: string;
  filename: string;
}

interface QueueItem {
  id: string;
  filename: string;
  status:
    | 'waiting'
    | 'reading'
    | 'scoring'
    | 'completed'
    | 'review'
    | 'duplicate'
    | 'error';
  studentName?: string;
  score?: number;
  error?: string;
  existingSubmissionId?: string;
  retryPages?: StagedPagePayload[];
  retryHint?: string;
}

function normKeyNim(nim?: string | null): string {
  if (!nim) return '';
  const c = nim.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return c.length >= 4 ? c : '';
}

function normKeyName(name?: string | null): string {
  if (!name) return '';
  const c = name
    .replace(/\(\?\)/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return c && c !== 'mahasiswa tanpa nama' && c.length >= 3 ? c : '';
}

export default function ExamWorkspacePage() {
  const params = useParams<{ examId: string }>();
  const router = useRouter();
  const examId = params.examId;

  const [exam, setExam] = useState<Exam | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [stats, setStats] = useState<ExamStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>('rekap');

  // Rekap filters
  const [sort, setSort] = useState<SortKey>('score_asc');
  const [search, setSearch] = useState('');
  const [onlyReview, setOnlyReview] = useState(false);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [groupFilter, setGroupFilter] = useState<string>('all'); // 'all' | 'unmatched' | group name
  const [showMissing, setShowMissing] = useState(false);
  const [missingSearch, setMissingSearch] = useState('');

  // Batch upload queue
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [multiPageMode, setMultiPageMode] = useState(false);
  const [pagesPerStudent, setPagesPerStudent] = useState(2);
  const [studentHint, setStudentHint] = useState('');
  const [uploading, setUploading] = useState(false);

  // Live Collaboration & Sync state
  const [operators, setOperators] = useState<PresenceOperator[]>([]);
  const [syncing, setSyncing] = useState(false);
  const uploadingRef = useRef(false);
  const lastSyncMetaRef = useRef<{ count: number; latest: string }>({
    count: -1,
    latest: '',
  });

  useEffect(() => {
    uploadingRef.current = uploading;
  }, [uploading]);

  const loadData = useCallback(
    async (silent = false) => {
      if (silent) setSyncing(true);
      try {
        const res = await fetch(`/api/exams/${examId}`, { cache: 'no-store' });
        if (!res.ok) {
          if (!silent) router.replace('/exams');
          return;
        }
        const data = await res.json();
        const nextExam: Exam = data.exam;
        const nextSubs: Submission[] = data.submissions || [];
        setExam(nextExam);
        setSubmissions(nextSubs);
        setStats(data.stats);
        if (Array.isArray(data.operators)) setOperators(data.operators);

        let latest = nextExam?.updatedAt || '';
        for (const s of nextSubs) {
          if (s.updatedAt > latest) latest = s.updatedAt;
        }
        lastSyncMetaRef.current = { count: nextSubs.length, latest };
      } finally {
        if (!silent) setLoading(false);
        setSyncing(false);
      }
    },
    [examId, router]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Live presence heartbeat + auto-refresh when teammates upload or edit
  useEffect(() => {
    let active = true;
    async function beat() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const res = await fetch('/api/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getOperatorHeaders() },
          body: JSON.stringify({ examId, activity: tab }),
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (Array.isArray(data?.operators)) setOperators(data.operators);
        if (!uploadingRef.current && data?.syncMeta) {
          const { submissionCount, latestUpdatedAt } = data.syncMeta as {
            submissionCount: number;
            latestUpdatedAt: string;
          };
          if (
            lastSyncMetaRef.current.count !== -1 &&
            (submissionCount !== lastSyncMetaRef.current.count ||
              latestUpdatedAt !== lastSyncMetaRef.current.latest)
          ) {
            await loadData(true);
          }
        }
      } catch {
        // ignore transient errors
      }
    }

    beat();
    const timer = setInterval(beat, 6000);
    const onFocus = () => {
      if (!uploadingRef.current) {
        loadData(true);
        beat();
      }
    };
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [examId, loadData, tab]);

  useEffect(() => {
    return () => {
      fetch('/api/presence', {
        method: 'DELETE',
        headers: getOperatorHeaders(),
        keepalive: true,
      }).catch(() => undefined);
    };
  }, []);

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploading(true);

    if (multiPageMode) {
      // Combine all selected files as multiple pages of 1 student
      const qId = `q_${Date.now()}`;
      setQueue((prev) => [
        {
          id: qId,
          filename: `${files.length} halaman (${studentHint || files[0].name})`,
          status: 'reading',
        },
        ...prev,
      ]);

      try {
        const pages: StagedPagePayload[] = [];
        for (const f of files) {
          const pre = await preprocessAnswerFile(f);
          pages.push({
            originalBase64: pre.originalBase64,
            enhancedBase64: pre.enhancedBase64,
            mimeType: pre.mimeType,
            filename: pre.filename,
          });
        }
        setQueue((prev) =>
          prev.map((q) => (q.id === qId ? { ...q, status: 'scoring' } : q))
        );

        const cleanHint = studentHint.trim() || undefined;
        const res = await fetch(`/api/exams/${examId}/submissions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getOperatorHeaders(),
          },
          body: JSON.stringify({
            pages,
            studentNameHint: cleanHint,
          }),
        });
        const data = await res.json();
        if (res.status === 409 && data.code === 'DUPLICATE_STUDENT') {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === qId
                ? {
                    ...q,
                    status: 'duplicate',
                    studentName:
                      data.detectedStudent?.name || data.existingSubmission?.student?.name,
                    error: data.error,
                    existingSubmissionId: data.existingSubmission?.id,
                    retryPages: pages,
                    retryHint: cleanHint,
                  }
                : q
            )
          );
          return;
        }
        if (!res.ok) throw new Error(data.error);

        setQueue((prev) =>
          prev.map((q) =>
            q.id === qId
              ? {
                  ...q,
                  status: data.submission.status,
                  studentName: data.submission.student.name,
                  score: data.submission.gradingResult?.finalScore,
                }
              : q
          )
        );
        setStudentHint('');
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === qId
              ? {
                  ...q,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Gagal menilai',
                }
              : q
          )
        );
      } finally {
        setUploading(false);
        await loadData(true);
      }
      return;
    }

    // Batch mode: every N sequential files = 1 student (sorted by filename / capture order)
    const sortedFiles = [...files].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
    const groups: File[][] = [];
    for (let i = 0; i < sortedFiles.length; i += pagesPerStudent) {
      groups.push(sortedFiles.slice(i, i + pagesPerStudent));
    }

    const items: QueueItem[] = groups.map((g, i) => ({
      id: `q_${Date.now()}_${i}`,
      filename:
        g.length > 1 ? `${g.length} hal: ${g.map((f) => f.name).join(' + ')}` : g[0].name,
      status: 'waiting',
    }));
    setQueue((prev) => [...items, ...prev]);

    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      const qId = items[i].id;
      setQueue((prev) =>
        prev.map((q) => (q.id === qId ? { ...q, status: 'reading' } : q))
      );

      try {
        const singlePages: StagedPagePayload[] = [];
        for (const f of group) {
          const pre = await preprocessAnswerFile(f);
          singlePages.push({
            originalBase64: pre.originalBase64,
            enhancedBase64: pre.enhancedBase64,
            mimeType: pre.mimeType,
            filename: pre.filename,
          });
        }
        setQueue((prev) =>
          prev.map((q) => (q.id === qId ? { ...q, status: 'scoring' } : q))
        );

        const res = await fetch(`/api/exams/${examId}/submissions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getOperatorHeaders(),
          },
          body: JSON.stringify({
            pages: singlePages,
          }),
        });
        const data = await res.json();
        if (res.status === 409 && data.code === 'DUPLICATE_STUDENT') {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === qId
                ? {
                    ...q,
                    status: 'duplicate',
                    studentName:
                      data.detectedStudent?.name || data.existingSubmission?.student?.name,
                    error: data.error,
                    existingSubmissionId: data.existingSubmission?.id,
                    retryPages: singlePages,
                  }
                : q
            )
          );
          continue;
        }
        if (!res.ok) throw new Error(data.error);

        setQueue((prev) =>
          prev.map((q) =>
            q.id === qId
              ? {
                  ...q,
                  status: data.submission.status,
                  studentName: data.submission.student.name,
                  score: data.submission.gradingResult?.finalScore,
                }
              : q
          )
        );
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === qId
              ? {
                  ...q,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Gagal memproses',
                }
              : q
          )
        );
      }
    }

    setUploading(false);
    await loadData(true);
  }

  async function handleForceSaveDuplicate(qId: string) {
    const target = queue.find((q) => q.id === qId);
    if (!target?.retryPages) return;
    setQueue((prev) =>
      prev.map((q) => (q.id === qId ? { ...q, status: 'scoring', error: undefined } : q))
    );
    try {
      const res = await fetch(`/api/exams/${examId}/submissions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getOperatorHeaders(),
        },
        body: JSON.stringify({
          pages: target.retryPages,
          studentNameHint: target.retryHint,
          allowDuplicate: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === qId
            ? {
                ...q,
                status: data.submission.status,
                studentName: data.submission.student.name,
                score: data.submission.gradingResult?.finalScore,
                retryPages: undefined,
                existingSubmissionId: undefined,
              }
            : q
        )
      );
      await loadData(true);
    } catch (err) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === qId
            ? {
                ...q,
                status: 'error',
                error: err instanceof Error ? err.message : 'Gagal menyimpan duplikat',
              }
            : q
        )
      );
    }
  }

  async function toggleStandardLock() {
    if (!exam) return;
    const res = await fetch(`/api/exams/${exam.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getOperatorHeaders(),
      },
      body: JSON.stringify({
        standardLocked: !exam.standardLocked,
        expectedUpdatedAt: exam.updatedAt,
      }),
    });
    if (res.status === 409) {
      await loadData(true);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setExam(data.exam);
    }
  }

  async function handleDeleteExam() {
    if (!exam) return;
    if (
      !confirm(
        `Hapus permanen "${exam.examName}" beserta seluruh foto mahasiswa? Tindakan ini tidak bisa dibatalkan.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/exams/${exam.id}`, { method: 'DELETE' });
    if (res.ok) router.replace('/exams');
  }

  const duplicateSubmissionIds = useMemo(() => {
    const byNim = new Map<string, string[]>();
    const byName = new Map<string, string[]>();
    for (const s of submissions) {
      const nk = normKeyNim(s.student.studentId);
      if (nk) {
        byNim.set(nk, [...(byNim.get(nk) || []), s.id]);
      }
      const mk = normKeyName(s.student.name);
      if (mk) {
        byName.set(mk, [...(byName.get(mk) || []), s.id]);
      }
    }
    const dups = new Set<string>();
    for (const ids of byNim.values()) {
      if (ids.length > 1) ids.forEach((id) => dups.add(id));
    }
    for (const ids of byName.values()) {
      if (ids.length > 1) ids.forEach((id) => dups.add(id));
    }
    return dups;
  }, [submissions]);

  const rosterProgress = useMemo(
    () => getRosterProgress(exam?.roster, submissions),
    [exam?.roster, submissions]
  );

  if (loading || !exam || !stats) {
    return (
      <div className="card-minimal p-10 text-center text-sm text-slate-400">
        Memuat ruang kerja ujian...
      </div>
    );
  }

  const hasRoster = rosterProgress.total > 0;
  const myOpId = typeof window !== 'undefined' ? getOperatorId() : '';
  const activeTopics = exam.topics.filter((t) => t.activeForGrading).map((t) => t.name);
  const ignoredTopics = exam.topics.filter((t) => !t.activeForGrading).map((t) => t.name);

  const visibleSubmissions = submissions
    .filter((s) => {
      if (hasRoster && groupFilter !== 'all') {
        const matched = rosterProgress.matchBySubmissionId.get(s.id);
        if (groupFilter === 'unmatched') {
          if (matched) return false;
        } else if ((matched?.group || '') !== groupFilter) {
          return false;
        }
      }
      if (onlyDuplicates && !duplicateSubmissionIds.has(s.id)) {
        return false;
      }
      if (onlyReview) {
        const score = s.gradingResult?.finalScore ?? 100;
        const suspicious = s.status === 'review' || s.aiConfidence < 0.8 || score < 70;
        if (!suspicious) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          s.student.name.toLowerCase().includes(q) ||
          (s.student.studentId || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      const sa = a.gradingResult?.finalScore ?? 0;
      const sb = b.gradingResult?.finalScore ?? 0;
      if (sort === 'score_desc') return sb - sa;
      if (sort === 'name_asc') return a.student.name.localeCompare(b.student.name);
      if (sort === 'nim_asc') {
        return (a.student.studentId || '').localeCompare(b.student.studentId || '');
      }
      return sa - sb;
    });

  const maxDistCount = Math.max(1, ...stats.distribution.map((d) => d.count));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
        </Link>

        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {exam.examName}
              </h1>
              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium">
                {exam.className}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-mono">
                {exam.gradingPolicyVersion}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {exam.courseName} • {exam.semester} • {exam.lecturer} • Skala {exam.minScore}–{exam.maxScore} ({exam.strictness})
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
              {activeTopics.map((t) => (
                <span
                  key={t}
                  className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-medium"
                >
                  ✓ Dinilai: {t}
                </span>
              ))}
              {ignoredTopics.map((t) => (
                <span
                  key={t}
                  className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-400 line-through"
                >
                  Diabaikan: {t}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href={`/exams/${exam.id}/capture`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-xs"
            >
              <Camera className="w-3.5 h-3.5" />
              Quick Capture
            </Link>
            <button
              type="button"
              onClick={() => setTab('upload')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Jawaban
            </button>
            <a
              href={`/api/exams/${exam.id}/export?format=xlsx&sort=${sort}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel
            </a>
          </div>
        </div>

        {/* Live Collaboration & Sync Strip (Mode Keroyokan) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/85 border border-slate-200/80 px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Sync ({operators.length || 1} penilai aktif)
            </span>
            {operators.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {operators.map((op) => {
                  const isMe = op.operatorId === myOpId;
                  const actLabel =
                    op.activity === 'capture'
                      ? 'Quick Capture'
                      : op.activity === 'upload'
                        ? 'Batch Upload'
                        : op.activity === 'student'
                          ? `Review: ${op.studentName || 'Mahasiswa'}`
                          : op.activity === 'rubrik'
                            ? 'Rubrik'
                            : 'Rekap';
                  return (
                    <span
                      key={op.operatorId}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        isMe
                          ? 'bg-slate-900 text-white border-slate-900'
                          : op.activity === 'student'
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <Users className="w-3 h-3 opacity-75" />
                      {op.operatorName}
                      {isMe ? ' (Anda)' : ''} • {actLabel}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={syncing}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
            Sinkronkan
          </button>
        </div>
      </div>

      {/* Progress & Score Distribution Dashboard (PRD §22 & §47) */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="card-minimal p-4">
            <span className="text-[11px] font-medium text-slate-400 uppercase">Total</span>
            <p className="text-2xl font-semibold text-slate-900 mt-1">
              {stats.total}
              {exam.roster && exam.roster.length > 0 && (
                <span className="text-sm font-normal text-slate-400">
                  {' '}
                  / {exam.roster.length}
                </span>
              )}
            </p>
            <span className="text-[11px] text-slate-500">
              {exam.roster && exam.roster.length > 0 ? 'Roster Resmi' : 'Mahasiswa'}
            </span>
          </div>
          <div className="card-minimal p-4">
            <span className="text-[11px] font-medium text-slate-400 uppercase">Selesai</span>
            <p className="text-2xl font-semibold text-emerald-700 mt-1">{stats.completed}</p>
            <span className="text-[11px] text-slate-500">High Confidence</span>
          </div>
          <div className="card-minimal p-4">
            <span className="text-[11px] font-medium text-slate-400 uppercase">Need Review</span>
            <p className="text-2xl font-semibold text-amber-600 mt-1">{stats.needReview}</p>
            <span className="text-[11px] text-slate-500">Perlu cek dosen</span>
          </div>
          <div className="card-minimal p-4">
            <span className="text-[11px] font-medium text-slate-400 uppercase">Rata-rata</span>
            <p className="text-2xl font-semibold text-slate-900 mt-1">
              {stats.average || '—'}
            </p>
            <span className="text-[11px] text-slate-500">
              Min {stats.lowest || '—'} • Max {stats.highest || '—'}
            </span>
          </div>
        </div>

        <div className="card-minimal p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-slate-700">Distribusi Nilai</span>
            <span className="text-[11px] text-slate-400">Median: {stats.median || '—'}</span>
          </div>
          <div className="flex items-end gap-2 h-16">
            {stats.distribution.map((d) => (
              <div key={d.label} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full bg-slate-100 rounded-md h-12 flex items-end overflow-hidden">
                  <div
                    className="w-full bg-slate-900 rounded-md transition-all"
                    style={{ height: `${Math.round((d.count / maxDistCount) * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-500">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto no-scrollbar">
        {[
          { key: 'rekap' as const, label: `Rekap Nilai (${submissions.length})` },
          { key: 'upload' as const, label: 'Upload & Batch Grading' },
          { key: 'rubrik' as const, label: `Rubrik & Scope (${exam.rubrics.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === t.key
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Rekap Nilai (PRD §23 & §46) */}
      {tab === 'rekap' && (
        <div className="space-y-4">
          {/* Roster Progress & Missing Students Tracker */}
          {hasRoster && (
            <div className="card-minimal p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    Cocok Roster: {rosterProgress.matchedCount} / {rosterProgress.total}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                    Belum difoto: {rosterProgress.missingStudents.length} dari {rosterProgress.total}
                  </span>
                  {rosterProgress.unmatchedSubmissions.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setGroupFilter((cur) => (cur === 'unmatched' ? 'all' : 'unmatched'))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 font-semibold hover:bg-red-100 cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      {rosterProgress.unmatchedSubmissions.length} tidak ada di roster
                    </button>
                  )}
                </div>

                {rosterProgress.missingStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowMissing((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-950 cursor-pointer"
                  >
                    {showMissing ? (
                      <>
                        Tutup daftar <ChevronUp className="w-3.5 h-3.5" />
                      </>
                    ) : (
                      <>
                        Lihat yang belum difoto <ChevronDown className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGroupFilter('all')}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    groupFilter === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Semua ({submissions.length})
                </button>
                {rosterProgress.groups.map((grp) => {
                  const count = submissions.filter(
                    (s) => rosterProgress.matchBySubmissionId.get(s.id)?.group === grp
                  ).length;
                  return (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setGroupFilter(grp)}
                      className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        groupFilter === grp
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {grp} ({count})
                    </button>
                  );
                })}
                {rosterProgress.unmatchedSubmissions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setGroupFilter('unmatched')}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      groupFilter === 'unmatched'
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                    }`}
                  >
                    Tidak di Roster ({rosterProgress.unmatchedSubmissions.length})
                  </button>
                )}
              </div>

              {showMissing && rosterProgress.missingStudents.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <input
                    type="text"
                    value={missingSearch}
                    onChange={(e) => setMissingSearch(e.target.value)}
                    placeholder="Cari nama/NIM yang belum difoto..."
                    className="w-full sm:max-w-xs px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-900 focus:outline-none"
                  />
                  <div className="max-h-56 overflow-y-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px]">
                    {rosterProgress.missingStudents
                      .filter((r) => {
                        if (!missingSearch.trim()) return true;
                        const q = missingSearch.toLowerCase();
                        return (
                          r.name.toLowerCase().includes(q) ||
                          r.nim.toLowerCase().includes(q) ||
                          (r.group || '').toLowerCase().includes(q)
                        );
                      })
                      .map((r) => (
                        <div
                          key={r.nim}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 truncate">{r.name}</p>
                            <p className="text-[10px] font-mono text-slate-400">{r.nim}</p>
                          </div>
                          {r.group && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-600">
                              {r.group}
                            </span>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau NIM..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setOnlyReview((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  onlyReview
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Review Suspicious ({stats.needReview})
              </button>

              {duplicateSubmissionIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyDuplicates((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                    onlyDuplicates
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : 'border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Cek Duplikat ({duplicateSubmissionIds.size})
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:border-slate-900 focus:outline-none"
              >
                <option value="score_asc">Nilai Terendah → Tertinggi (Default Review)</option>
                <option value="score_desc">Nilai Tertinggi → Terendah</option>
                <option value="name_asc">Nama A → Z</option>
                <option value="nim_asc">NIM</option>
              </select>
            </div>
          </div>

          {/* Mobile Card List View (Super readable on phone!) */}
          <div className="md:hidden space-y-2.5">
            {visibleSubmissions.length === 0 ? (
              <div className="card-minimal p-8 text-center text-xs text-slate-400">
                Belum ada hasil penilaian pada filter ini.
              </div>
            ) : (
              visibleSubmissions.map((sub, idx) => {
                const confPct = Math.round(sub.aiConfidence * 100);
                const confColor =
                  sub.aiConfidence >= 0.9
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : sub.aiConfidence >= 0.7
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-red-50 text-red-700 border-red-200';
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => router.push(`/exams/${exam.id}/students/${sub.id}`)}
                    className="w-full text-left card-minimal p-4 space-y-2.5 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono text-slate-400">#{idx + 1}</span>
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {sub.student.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                          {sub.student.studentId || 'NIM tidak terdeteksi'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xl font-bold font-mono text-slate-900">
                          {sub.gradingResult?.finalScore ?? '—'}
                        </span>
                        {sub.gradingResult?.isManuallyOverridden && (
                          <span className="block text-[10px] text-indigo-600 font-medium">
                            Override
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {hasRoster && (() => {
                        const matched = rosterProgress.matchBySubmissionId.get(sub.id);
                        return matched ? (
                          <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-medium">
                            {matched.group || 'Roster'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold">
                            Tidak ada di roster
                          </span>
                        );
                      })()}
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${confColor}`}
                      >
                        AI {confPct}%
                      </span>
                      {sub.status === 'review' && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-medium">
                          Perlu Review
                        </span>
                      )}
                      {duplicateSubmissionIds.has(sub.id) && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[11px] font-medium">
                          Terindikasi Kembar
                        </span>
                      )}
                      {operators
                        .filter(
                          (o) => o.operatorId !== myOpId && o.submissionId === sub.id
                        )
                        .map((viewer) => (
                          <span
                            key={viewer.operatorId}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-medium"
                          >
                            <Eye className="w-3 h-3" /> Dibuka {viewer.operatorName}
                          </span>
                        ))}
                      {sub.uploadedBy && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px]">
                          oleh {sub.uploadedBy}
                        </span>
                      )}
                      {sub.student.nameConfidence < 0.75 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px]">
                          ⚠️ Konfirmasi nama
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {sub.gradingResult?.reason || '—'}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block card-minimal overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Mahasiswa</th>
                    <th className="py-3 px-4 text-right w-24">Nilai</th>
                    <th className="py-3 px-4 w-36">Confidence</th>
                    <th className="py-3 px-4">Alasan Obyektifitas Penilaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleSubmissions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        Belum ada hasil penilaian pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    visibleSubmissions.map((sub, idx) => {
                      const confPct = Math.round(sub.aiConfidence * 100);
                      const confColor =
                        sub.aiConfidence >= 0.9
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : sub.aiConfidence >= 0.7
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-red-50 text-red-700 border-red-200';

                      return (
                        <tr
                          key={sub.id}
                          onClick={() =>
                            router.push(`/exams/${exam.id}/students/${sub.id}`)
                          }
                          className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-4 text-center text-slate-400 font-mono">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900">
                                {sub.student.name}
                              </span>
                              {hasRoster && (() => {
                                const matched = rosterProgress.matchBySubmissionId.get(sub.id);
                                return matched ? (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-semibold">
                                    {matched.group || 'Roster'}
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-[10px] font-semibold">
                                    Tidak ada di roster
                                  </span>
                                );
                              })()}
                              {duplicateSubmissionIds.has(sub.id) && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold">
                                  Kembar
                                </span>
                              )}
                              {operators
                                .filter(
                                  (o) =>
                                    o.operatorId !== myOpId && o.submissionId === sub.id
                                )
                                .map((viewer) => (
                                  <span
                                    key={viewer.operatorId}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-medium"
                                  >
                                    <Eye className="w-3 h-3" /> Dibuka {viewer.operatorName}
                                  </span>
                                ))}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {sub.student.studentId || 'NIM tidak terdeteksi'}
                              {sub.uploadedBy ? ` • Input: ${sub.uploadedBy}` : ''}
                            </div>
                            {sub.student.nameConfidence < 0.75 && (
                              <span className="inline-block mt-1 text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                ⚠️ Konfirmasi nama
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <span className="text-base font-bold text-slate-900 font-mono">
                              {sub.gradingResult?.finalScore ?? '—'}
                            </span>
                            {sub.gradingResult?.isManuallyOverridden && (
                              <span className="block text-[10px] text-indigo-600 font-medium">
                                Override (AI: {sub.gradingResult.aiScore})
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium ${confColor}`}
                            >
                              {confPct}%
                            </span>
                            {sub.status === 'review' && (
                              <span className="block text-[10px] text-amber-600 mt-1">
                                Perlu Review
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 max-w-md">
                            <p className="line-clamp-2 leading-relaxed">
                              {sub.gradingResult?.reason || '—'}
                            </p>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Klik baris mahasiswa untuk melihat lembar jawaban, evidence highlight, & override nilai.</span>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`/api/exams/${exam.id}/export?format=xlsx&sort=${sort}`}
                className="inline-flex items-center gap-1.5 text-slate-800 font-medium hover:underline"
              >
                <Download className="w-3.5 h-3.5" /> Unduh .xlsx
              </a>
              {exam.roster && exam.roster.length > 0 && (
                <>
                  <span>•</span>
                  <a
                    href={`/api/exams/${exam.id}/export?format=siakad&group=Kelas%201`}
                    className="text-emerald-700 font-medium hover:underline"
                  >
                    SIAKAD Kelas 1
                  </a>
                  <span>•</span>
                  <a
                    href={`/api/exams/${exam.id}/export?format=siakad&group=Kelas%202`}
                    className="text-emerald-700 font-medium hover:underline"
                  >
                    SIAKAD Kelas 2
                  </a>
                  <span>•</span>
                  <a
                    href={`/api/exams/${exam.id}/export?format=siakad&group=all`}
                    className="text-emerald-800 font-semibold hover:underline"
                  >
                    SIAKAD Semua ({exam.roster.length})
                  </a>
                </>
              )}
              <span>•</span>
              <a
                href={`/api/exams/${exam.id}/export?format=csv&sort=${sort}`}
                className="hover:underline"
              >
                CSV
              </a>
              <span>•</span>
              <a
                href={`/api/exams/${exam.id}/export?format=json&sort=${sort}`}
                className="hover:underline"
              >
                JSON
              </a>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Upload & Batch Grading (PRD §12 & §21) */}
      {tab === 'upload' && (
        <div className="space-y-4">
          <div className="card-minimal p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Batch Upload & Auto-Grading
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload puluhan foto lembar jawaban sekaligus (JPG, PNG, HEIC, PDF). Gambar otomatis di-enhance sebelum dibaca AI multimodal.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={multiPageMode}
                  onChange={(e) => setMultiPageMode(e.target.checked)}
                  className="accent-slate-900"
                />
                Gabungkan semua file sebagai 1 mahasiswa (multi-halaman)
              </label>
            </div>

            {!multiPageMode && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-slate-700">Halaman per mahasiswa:</span>
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPagesPerStudent(n)}
                    className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                      pagesPerStudent === n
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <span className="text-slate-500">
                  {pagesPerStudent === 1
                    ? 'Tiap foto = 1 mahasiswa.'
                    : `Tiap ${pagesPerStudent} foto berurutan = 1 mahasiswa (mis. Hal 1 Lembar Soal berisi Nama/NIM + Hal 2 Jawaban). Pastikan urutan nama file sesuai urutan foto.`}
                </span>
              </div>
            )}

            {multiPageMode && (
              <input
                type="text"
                value={studentHint}
                onChange={(e) => setStudentHint(e.target.value)}
                placeholder="Opsional: Nama mahasiswa untuk multi-halaman ini (AI tetap akan mendeteksi dari foto)"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            )}

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilesSelected(e.dataTransfer.files);
              }}
              className="flex flex-col items-center justify-center gap-3 p-10 rounded-2xl border-2 border-dashed border-slate-300 hover:border-slate-900 bg-slate-50/50 transition-colors cursor-pointer text-center"
            >
              <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {uploading
                    ? 'Sedang memproses & menilai lembar jawaban...'
                    : 'Drag & drop foto lembar jawaban di sini, atau klik untuk memilih'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Mendukung JPG, JPEG, PNG, HEIC, PDF • Otomatis simpan Original & Enhanced
                </p>
              </div>
              <input
                type="file"
                multiple
                accept="image/*,application/pdf,.heic"
                disabled={uploading}
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
            </label>
          </div>

          {queue.length > 0 && (
            <div className="card-minimal p-5 space-y-3">
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Antrean Batch Grading ({queue.length})
              </h3>
              <div className="divide-y divide-slate-100">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {item.studentName || item.filename}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">{item.filename}</p>
                      {item.error && (
                        <p
                          className={`text-[11px] mt-0.5 ${
                            item.status === 'duplicate' ? 'text-amber-700' : 'text-red-600'
                          }`}
                        >
                          {item.error}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {item.status === 'duplicate' && (
                        <>
                          {item.existingSubmissionId && (
                            <Link
                              href={`/exams/${exam.id}/students/${item.existingSubmissionId}`}
                              className="px-2 py-0.5 rounded-lg border border-amber-300 bg-white text-amber-900 text-[11px] font-medium hover:bg-amber-50"
                            >
                              Lihat Existing
                            </Link>
                          )}
                          {item.retryPages && (
                            <button
                              type="button"
                              onClick={() => handleForceSaveDuplicate(item.id)}
                              className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800 cursor-pointer"
                            >
                              Tetap Simpan
                            </button>
                          )}
                        </>
                      )}
                      {typeof item.score === 'number' && (
                        <span className="font-mono font-bold text-slate-900 text-sm">
                          {item.score}
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${
                          item.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : item.status === 'review'
                              ? 'bg-amber-50 text-amber-700'
                              : item.status === 'duplicate'
                                ? 'bg-amber-100 text-amber-900'
                                : item.status === 'error'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.status === 'duplicate' ? 'Duplikat Dicegah' : item.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Rubrik & Scope (PRD §9, §10, §29, §49) */}
      {tab === 'rubrik' && (
        <div className="space-y-4">
          <div className="card-minimal p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Policy & Consistency Engine
                </h2>
                <p className="text-xs text-slate-500">
                  Version: <code className="font-mono text-slate-800">{exam.gradingPolicyVersion}</code> • Instruksi Scope: {exam.scopeInstruction || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleStandardLock}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                  exam.standardLocked
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-900 text-white'
                }`}
              >
                {exam.standardLocked ? (
                  <>
                    <Lock className="w-3.5 h-3.5" /> Standard Locked
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" /> Lock Grading Standard
                  </>
                )}
              </button>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Rubrik Aktif (Total Bobot:{' '}
                {exam.rubrics.reduce((a, b) => a + b.weight, 0)})
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {exam.rubrics.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 bg-white flex items-start justify-between gap-4 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-900">
                        {r.questionLabel ? `[${r.questionLabel}] ` : ''}
                        {r.criterion}
                      </div>
                      <p className="text-slate-500">{r.expectedAnswer}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-mono font-semibold text-slate-900 shrink-0">
                      {r.weight} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Semua foto mahasiswa disimpan private & dapat dihapus permanen kapan saja.
              </div>
              <button
                type="button"
                onClick={handleDeleteExam}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus Permanen Ujian
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
