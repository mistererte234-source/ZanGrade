'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Plus,
  Trash2,
  Check,
  Upload,
  Camera,
  Lock,
  ShieldAlert,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { preprocessAnswerFile } from '@/lib/image-preprocess';
import type { ScoringMode, StrictnessLevel } from '@/types/zangrade';

interface QuestionDraft {
  id: string;
  questionNumber: string;
  topic: string;
  questionText: string;
  answerKey: string;
}

interface RubricDraft {
  id: string;
  questionLabel: string;
  criterion: string;
  weight: number;
  expectedAnswer: string;
}

const STEPS = [
  'Info Sesi',
  'Input Soal',
  'Kunci Jawaban',
  'Scope Materi',
  'Rubrik & Kunci',
];

export default function NewExamWizardPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Exam info
  const [courseName, setCourseName] = useState('');
  const [examName, setExamName] = useState('');
  const [semester, setSemester] = useState('Genap 2025/2026');
  const [className, setClassName] = useState('');
  const [lecturer, setLecturer] = useState('');
  const [minScore, setMinScore] = useState(50);
  const [maxScore, setMaxScore] = useState(100);
  const [scoringMode, setScoringMode] = useState<ScoringMode>('rubric_conversion');
  const [strictness, setStrictness] = useState<StrictnessLevel>('balanced');

  // Step 2: Questions
  const [rawQuestionText, setRawQuestionText] = useState('');
  const [questionNotice, setQuestionNotice] = useState('');
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    {
      id: 'q1',
      questionNumber: '1',
      topic: '',
      questionText: '',
      answerKey: '',
    },
  ]);

  // Step 3: Answer keys upload / paste
  const [rawAnswerKeyText, setRawAnswerKeyText] = useState('');
  const [answerKeyNotice, setAnswerKeyNotice] = useState('');

  // Step 4: Scope filtering (PRD §9 - FITUR WAJIB)
  const [topicMap, setTopicMap] = useState<Record<string, boolean>>({});
  const [scopeInstruction, setScopeInstruction] = useState('');

  // Step 5: Rubrics
  const [rubrics, setRubrics] = useState<RubricDraft[]>([]);
  const [standardLocked, setStandardLocked] = useState(true);

  const uniqueTopics = Array.from(
    new Set(
      questions
        .map((q) => q.topic.trim() || courseName.trim() || 'Materi Umum')
        .filter(Boolean)
    )
  );

  function isTopicActive(topic: string): boolean {
    if (topic in topicMap) return topicMap[topic];
    return true;
  }

  function toggleTopic(topic: string) {
    setTopicMap((prev) => ({ ...prev, [topic]: !isTopicActive(topic) }));
  }

  async function handleExtractFromText() {
    if (!rawQuestionText.trim()) return;
    setAiLoading(true);
    setError('');
    try {
      const res = await fetch('/api/ai/extract-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseName: courseName || 'Mata Kuliah',
          rawText: rawQuestionText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        setQuestions(
          data.questions.map(
            (
              q: {
                questionNumber: string;
                topic: string;
                questionText: string;
                answerKey?: string;
              },
              i: number
            ) => ({
              id: `q_ai_${i}_${Date.now()}`,
              questionNumber: q.questionNumber || String(i + 1),
              topic: q.topic || courseName || 'Materi Umum',
              questionText: q.questionText || '',
              answerKey: q.answerKey || '',
            })
          )
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengekstrak soal.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleExtractFromFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAiLoading(true);
    setError('');
    setQuestionNotice('');
    try {
      const processed = await preprocessAnswerFile(file);
      const res = await fetch('/api/ai/extract-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseName: courseName || 'Mata Kuliah',
          imageBase64: processed.enhancedBase64,
          imageMimeType: processed.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        setQuestions(
          data.questions.map(
            (
              q: {
                questionNumber: string;
                topic: string;
                questionText: string;
                answerKey?: string;
              },
              i: number
            ) => ({
              id: `q_file_${i}_${Date.now()}`,
              questionNumber: q.questionNumber || String(i + 1),
              topic: q.topic || courseName || 'Materi Umum',
              questionText: q.questionText || '',
              answerKey: q.answerKey || '',
            })
          )
        );
        setQuestionNotice(
          `Berhasil mengekstrak ${data.questions.length} soal dari "${file.name}". Silakan periksa atau edit di bawah.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekstrak soal dari file.');
    } finally {
      setAiLoading(false);
    }
  }

  function applyExtractedAnswerKeys(
    extracted: Array<{ questionNumber: string; answerKey: string }>
  ) {
    if (!Array.isArray(extracted) || extracted.length === 0) return;
    setQuestions((prev) =>
      prev.map((q, idx) => {
        const match =
          extracted.find(
            (k) =>
              k.questionNumber.trim().toLowerCase() ===
              q.questionNumber.trim().toLowerCase()
          ) || extracted[idx];
        return match ? { ...q, answerKey: match.answerKey } : q;
      })
    );
  }

  async function handleExtractAnswerKeysFromText() {
    if (!rawAnswerKeyText.trim()) return;
    setAiLoading(true);
    setError('');
    setAnswerKeyNotice('');
    try {
      const res = await fetch('/api/ai/extract-answer-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseName: courseName || 'Mata Kuliah',
          rawText: rawAnswerKeyText,
          questions: questions.map((q) => ({
            questionNumber: q.questionNumber,
            topic: q.topic || courseName || 'Materi Umum',
            questionText: q.questionText,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      applyExtractedAnswerKeys(data.answerKeys || []);
      setAnswerKeyNotice('Kunci jawaban berhasil dipetakan ke masing-masing soal.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengekstrak kunci jawaban.'
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleExtractAnswerKeysFromFile(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAiLoading(true);
    setError('');
    setAnswerKeyNotice('');
    try {
      const processed = await preprocessAnswerFile(file);
      const res = await fetch('/api/ai/extract-answer-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseName: courseName || 'Mata Kuliah',
          imageBase64: processed.enhancedBase64,
          imageMimeType: processed.mimeType,
          questions: questions.map((q) => ({
            questionNumber: q.questionNumber,
            topic: q.topic || courseName || 'Materi Umum',
            questionText: q.questionText,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      applyExtractedAnswerKeys(data.answerKeys || []);
      setAnswerKeyNotice(
        `Kunci jawaban dari "${file.name}" berhasil dianalisa & diisi otomatis.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file kunci jawaban.'
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleGenerateRubrics() {
    setAiLoading(true);
    setError('');
    try {
      const activeQuestions = questions.map((q) => ({
        ...q,
        examId: 'draft',
        topic: q.topic.trim() || courseName.trim() || 'Materi Umum',
        activeForGrading: isTopicActive(
          q.topic.trim() || courseName.trim() || 'Materi Umum'
        ),
      }));

      const res = await fetch('/api/ai/generate-rubrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseName: courseName || 'Mata Kuliah',
          questions: activeQuestions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (Array.isArray(data.rubrics)) {
        setRubrics(
          data.rubrics.map(
            (
              r: {
                questionLabel: string;
                criterion: string;
                weight: number;
                expectedAnswer: string;
              },
              i: number
            ) => ({
              id: `rub_ai_${i}_${Date.now()}`,
              questionLabel: r.questionLabel || `Soal ${i + 1}`,
              criterion: r.criterion || '',
              weight: Number(r.weight) || 0,
              expectedAnswer: r.expectedAnswer || '',
            })
          )
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat rubrik otomatis.');
    } finally {
      setAiLoading(false);
    }
  }

  const totalWeight = rubrics.reduce((acc, r) => acc + (Number(r.weight) || 0), 0);

  async function handleCreateExam() {
    setError('');
    if (!courseName.trim() || !examName.trim()) {
      setError('Nama mata kuliah dan nama ujian wajib diisi.');
      setStep(0);
      return;
    }
    const topicsPayload = uniqueTopics.map((name) => ({
      name,
      activeForGrading: isTopicActive(name),
    }));
    if (!topicsPayload.some((t) => t.activeForGrading)) {
      setError('Minimal satu materi harus dipilih untuk dinilai.');
      setStep(3);
      return;
    }

    const finalRubrics =
      rubrics.length > 0
        ? rubrics
        : [
            {
              id: 'rub_default_1',
              questionLabel: 'Umum',
              criterion: 'Ketepatan konsep & kesesuaian kunci jawaban',
              weight: 100,
              expectedAnswer: 'Jawaban tepat sesuai kunci jawaban.',
            },
          ];

    setSubmitting(true);
    try {
      const res = await fetch('/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseName,
          examName,
          semester,
          className: className || 'Kelas A',
          lecturer: lecturer || 'Dosen Pengampu',
          minScore,
          maxScore,
          scoringMode,
          strictness,
          scopeInstruction,
          topics: topicsPayload,
          questions: questions
            .filter((q) => q.questionText.trim() !== '')
            .map((q) => {
              const t = q.topic.trim() || courseName.trim() || 'Materi Umum';
              return {
                questionNumber: q.questionNumber,
                topic: t,
                questionText: q.questionText,
                answerKey: q.answerKey,
                activeForGrading: isTopicActive(t),
              };
            }),
          rubrics: finalRubrics.map((r) => ({
            questionLabel: r.questionLabel,
            criterion: r.criterion,
            weight: Number(r.weight) || 0,
            expectedAnswer: r.expectedAnswer,
          })),
          standardLocked,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push(`/exams/${data.exam.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat sesi ujian.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Dashboard
          </Link>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Buat Sesi Penilaian Baru
          </h1>
        </div>
      </div>

      {/* Mobile Clean Stepper + Progress Bar (never truncated!) */}
      <div className="sm:hidden space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900">
            Langkah {step + 1} dari {STEPS.length} — {STEPS[step]}
          </span>
          <span className="text-slate-400 font-mono">
            {Math.round(((step + 1) / STEPS.length) * 100)}%
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
          <div
            className="h-full bg-slate-900 rounded-full transition-all duration-300"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {STEPS.map((label, idx) => {
            const active = idx === step;
            const done = idx < step;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : done
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-white text-slate-500 border border-slate-200'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-black/10 flex items-center justify-center text-[10px]">
                  {done ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                </span>
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop 5-Column Stepper */}
      <div className="hidden sm:grid sm:grid-cols-5 gap-2">
        {STEPS.map((label, idx) => {
          const active = idx === step;
          const done = idx < step;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : done
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <span className="w-4 h-4 rounded-full bg-black/10 flex items-center justify-center text-[10px] shrink-0">
                  {done ? <Check className="w-3 h-3" /> : idx + 1}
                </span>
                <span className="truncate">{label}</span>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* STEP 1: Exam Info */}
      {step === 0 && (
        <div className="card-minimal p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Step 1 — Informasi Sesi & Skala Nilai
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tentukan identitas ujian, rentang nilai, dan tingkat ketegasan rubrik.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Nama Mata Kuliah *</label>
              <input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Contoh: Keamanan Pangan"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Nama Ujian *</label>
              <input
                type="text"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="Contoh: UAS Keamanan Pangan"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Kelas</label>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Contoh: Gizi 4B"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Semester</label>
              <input
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="Genap 2025/2026"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-slate-700">Nama Dosen Pengampu</label>
              <input
                type="text"
                value={lecturer}
                onChange={(e) => setLecturer(e.target.value)}
                placeholder="Contoh: Dr. Rina Kusuma, M.Gz"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 grid sm:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Minimum Nilai</label>
              <input
                type="number"
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Maksimum Nilai</label>
              <input
                type="number"
                value={maxScore}
                onChange={(e) => setMaxScore(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Mode Konversi</label>
              <select
                value={scoringMode}
                onChange={(e) => setScoringMode(e.target.value as ScoringMode)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
              >
                <option value="rubric_conversion">Rubric Conversion (Default)</option>
                <option value="direct_score">Direct Score Mode</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Strictness</label>
              <select
                value={strictness}
                onChange={(e) => setStrictness(e.target.value as StrictnessLevel)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
              >
                <option value="lenient">Lenient</option>
                <option value="balanced">Balanced (Default)</option>
                <option value="strict">Strict</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 text-xs text-slate-600">
            Rumus Rubric Conversion: <code className="font-mono text-slate-900">Final = {minScore} + (RawScore / 100 × {maxScore - minScore})</code>. Contoh RawScore 70 → <strong>{Math.round((minScore + 0.7 * (maxScore - minScore)) * 10) / 10}</strong>.
          </div>
        </div>
      )}

      {/* STEP 2: Input Soal */}
      {step === 1 && (
        <div className="card-minimal p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Step 2 — Input Soal Ujian
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Paste teks soal atau upload foto/PDF soal agar AI mengekstrak nomor soal & materi secara otomatis, lalu edit jika perlu.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <textarea
              rows={4}
              value={rawQuestionText}
              onChange={(e) => setRawQuestionText(e.target.value)}
              placeholder="Paste teks soal di sini... contoh:&#10;1. Jelaskan 7 prinsip HACCP...&#10;2. Sebutkan minimal tiga aspek Good Hygiene Practices..."
              className="w-full p-3 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer">
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                Potret Soal (Kamera HP)
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={aiLoading}
                  onChange={handleExtractFromFile}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Foto / PDF Soal
                <input
                  type="file"
                  accept="image/*,application/pdf,.heic"
                  disabled={aiLoading}
                  onChange={handleExtractFromFile}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleExtractFromText}
                disabled={aiLoading || !rawQuestionText.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-medium cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiLoading ? 'Menganalisa...' : 'Ekstrak dari Teks (AI)'}
              </button>
            </div>
            {questionNotice && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {questionNotice}
              </div>
            )}
          </div>

          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div key={q.id} className="p-4 rounded-xl border border-slate-200 space-y-3 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={q.questionNumber}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, questionNumber: e.target.value } : item
                          )
                        )
                      }
                      placeholder="No"
                      className="w-16 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200"
                    />
                    <input
                      type="text"
                      value={q.topic}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, topic: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Nama Materi / Bagian (misal: HACCP atau Higiene dan Sanitasi Makanan)"
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200"
                    />
                  </div>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setQuestions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={q.questionText}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, questionText: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Isi pertanyaan soal..."
                  className="w-full p-2.5 text-sm rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setQuestions((prev) => [
                  ...prev,
                  {
                    id: `q_${Date.now()}`,
                    questionNumber: String(prev.length + 1),
                    topic: courseName || '',
                    questionText: '',
                    answerKey: '',
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-slate-900 text-xs font-medium text-slate-600 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Soal Manual
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Kunci Jawaban */}
      {step === 2 && (
        <div className="card-minimal p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Step 3 — Input Kunci Jawaban
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload file foto/PDF kunci jawaban, potret langsung dari kamera HP, atau ketik manual per soal. AI akan otomatis mengisi kunci ke tiap nomor soal.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <textarea
              rows={3}
              value={rawAnswerKeyText}
              onChange={(e) => setRawAnswerKeyText(e.target.value)}
              placeholder="Opsional: Paste seluruh teks kunci jawaban di sini (atau langsung upload foto/PDF kunci di tombol bawah)..."
              className="w-full p-3 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer">
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                Upload File Kunci (Foto / PDF)
                <input
                  type="file"
                  accept="image/*,application/pdf,.heic"
                  disabled={aiLoading}
                  onChange={handleExtractAnswerKeysFromFile}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                Potret Kunci (Kamera HP)
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={aiLoading}
                  onChange={handleExtractAnswerKeysFromFile}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleExtractAnswerKeysFromText}
                disabled={aiLoading || !rawAnswerKeyText.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-medium cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiLoading ? 'Menganalisa...' : 'Ekstrak Kunci dari Teks (AI)'}
              </button>
            </div>
            {answerKeyNotice && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {answerKeyNotice}
              </div>
            )}
          </div>

          <div className="space-y-4">
            {questions.map((q, idx) => (
              <div key={q.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900">Soal {q.questionNumber}</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                    {q.topic || courseName || 'Materi Umum'}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{q.questionText || '(Belum ada teks soal)'}</p>
                <textarea
                  rows={3}
                  value={q.answerKey}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, answerKey: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Tulis kunci jawaban atau poin-poin yang diharapkan..."
                  className="w-full p-2.5 text-sm rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 4: Section-Aware Scope Filtering (PRD §9 - FITUR WAJIB) */}
      {step === 3 && (
        <div className="card-minimal p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-slate-900 text-white shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Step 4 — Tentukan Bagian yang Dinilai (Section-Aware Scope)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Centang hanya materi yang ingin Anda koreksi. Materi yang tidak dicentang akan ditandai <code className="font-mono">IGNORED_FROM_SCORING = TRUE</code> dan tidak boleh memengaruhi nilai mahasiswa.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {uniqueTopics.map((topic) => {
              const checked = isTopicActive(topic);
              return (
                <label
                  key={topic}
                  className={`flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer ${
                    checked
                      ? 'border-slate-900 bg-slate-900/[0.03]'
                      : 'border-slate-200 bg-slate-50/70 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTopic(topic)}
                      className="w-4 h-4 accent-slate-900 rounded"
                    />
                    <span className="text-sm font-medium text-slate-900">{topic}</span>
                  </div>
                  <span
                    className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
                      checked
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {checked ? 'DINILAI' : 'DIABAIKAN'}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">
              Instruksi Scope Tambahan untuk AI
            </label>
            <textarea
              rows={3}
              value={scopeInstruction}
              onChange={(e) => setScopeInstruction(e.target.value)}
              placeholder="Contoh: Abaikan seluruh jawaban HACCP walaupun tertulis di foto. Nilai hanya bagian Higiene dan Sanitasi Makanan."
              className="w-full p-3 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* STEP 5: Rubrik Penilaian */}
      {step === 4 && (
        <div className="card-minimal p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Step 5 — Rubrik Penilaian (Total Bobot = 100)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Minta AI menyusun rubrik otomatis dari soal & kunci, atau susun manual.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateRubrics}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {aiLoading ? 'Menyusun...' : 'Susun Rubrik dengan AI'}
            </button>
          </div>

          <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <span className="text-slate-600">Total Bobot Komponen Rubrik</span>
            <span
              className={`font-semibold font-mono ${
                totalWeight === 100 ? 'text-emerald-700' : 'text-amber-600'
              }`}
            >
              {totalWeight} / 100
            </span>
          </div>

          <div className="space-y-3">
            {rubrics.map((r, idx) => (
              <div key={r.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5 bg-white">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={r.questionLabel}
                    onChange={(e) =>
                      setRubrics((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, questionLabel: e.target.value } : item
                        )
                      )
                    }
                    placeholder="Soal 1"
                    className="w-24 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200"
                  />
                  <input
                    type="text"
                    value={r.criterion}
                    onChange={(e) =>
                      setRubrics((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, criterion: e.target.value } : item
                        )
                      )
                    }
                    placeholder="Komponen / Kriteria penilaian"
                    className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200"
                  />
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-slate-400">Bobot:</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={r.weight}
                      onChange={(e) =>
                        setRubrics((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, weight: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-16 px-2 py-1.5 text-xs font-mono font-semibold text-right rounded-lg border border-slate-200"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setRubrics((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <input
                  type="text"
                  value={r.expectedAnswer}
                  onChange={(e) =>
                    setRubrics((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, expectedAnswer: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Ekspektasi jawaban yang dianggap benar..."
                  className="w-full px-3 py-1.5 text-xs text-slate-600 rounded-lg border border-slate-200"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setRubrics((prev) => [
                  ...prev,
                  {
                    id: `rub_man_${Date.now()}`,
                    questionLabel: 'Soal 1',
                    criterion: '',
                    weight: Math.max(0, 100 - totalWeight),
                    expectedAnswer: '',
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-slate-900 text-xs font-medium text-slate-600 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Komponen Rubrik
            </button>
          </div>

          <label className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
            <input
              type="checkbox"
              checked={standardLocked}
              onChange={(e) => setStandardLocked(e.target.checked)}
              className="w-4 h-4 accent-emerald-700"
            />
            <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="text-xs text-emerald-900">
              <strong>Lock Grading Standard</strong> — Kunci policy & rubrik agar konsisten untuk seluruh mahasiswa dalam sesi ini.
            </span>
          </label>
        </div>
      )}

      {/* Wizard Footer Controls */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-sm font-medium text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Sebelumnya
        </button>

        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium cursor-pointer"
          >
            Lanjut <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={handleCreateExam}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
          >
            {submitting ? 'Menyimpan Sesi...' : 'Simpan & Mulai Koreksi'}
            <Check className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
