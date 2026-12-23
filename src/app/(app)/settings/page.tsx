'use client';

import React, { useEffect, useState } from 'react';
import { Save, Cpu, KeyRound, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { AIProviderType } from '@/types/zangrade';

const MODEL_PRESETS: Record<AIProviderType, string[]> = {
  mock: ['zangrade-mock-vision-v1'],
  gemini: [
    'gemini-3.8-flash',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
  ],
  openai: ['gpt-4o-mini', 'gpt-4o'],
  claude: ['claude-3-5-sonnet-latest', 'claude-3-7-sonnet-latest'],
};

export default function SettingsPage() {
  const [provider, setProvider] = useState<AIProviderType>('mock');
  const [model, setModel] = useState('zangrade-mock-vision-v1');
  const [temperature, setTemperature] = useState(0.1);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [claudeApiKey, setClaudeApiKey] = useState('');
  const [masked, setMasked] = useState({
    gemini: '',
    openai: '',
    claude: '',
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    fetch('/api/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.settings) return;
        setProvider(data.settings.provider);
        setModel(data.settings.model);
        setTemperature(data.settings.temperature ?? 0.1);
        setMasked({
          gemini: data.settings.geminiKeyMasked || '',
          openai: data.settings.openaiKeyMasked || '',
          claude: data.settings.claudeKeyMasked || '',
        });
      });
  }, []);

  function handleProviderChange(next: AIProviderType) {
    setProvider(next);
    setModel(MODEL_PRESETS[next][0]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model,
          temperature,
          geminiApiKey: geminiApiKey || undefined,
          openaiApiKey: openaiApiKey || undefined,
          claudeApiKey: claudeApiKey || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        setMasked({
          gemini: data.settings.geminiKeyMasked || '',
          openai: data.settings.openaiKeyMasked || '',
          claude: data.settings.claudeKeyMasked || '',
        });
        setGeminiApiKey('');
        setOpenaiApiKey('');
        setClaudeApiKey('');
        setSavedMsg('Pengaturan AI Grading Engine tersimpan.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Settings — AI Grading Engine
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Pilih provider AI multimodal (Gemini Vision, OpenAI Vision, Claude Vision, atau Mock offline) serta atur parameter konsistensi grading.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <div className="card-minimal p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-slate-500" /> Pilih AI Provider & Model
          </h2>

          <div className="grid sm:grid-cols-4 gap-2.5">
            {(
              [
                { id: 'mock', name: 'Mock AI', desc: 'Demo / Offline' },
                { id: 'gemini', name: 'Gemini Vision', desc: 'Google AI' },
                { id: 'openai', name: 'OpenAI Vision', desc: 'GPT-4o' },
                { id: 'claude', name: 'Claude Vision', desc: 'Anthropic' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleProviderChange(item.id)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  provider === item.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-semibold">{item.name}</div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    provider === item.id ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {item.desc}
                </div>
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Model Vision</label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
              >
                {MODEL_PRESETS[provider].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Temperature (PRD §39: 0.0 – 0.2 untuk konsistensi)
              </label>
              <div className="flex items-center gap-3 pt-1.5">
                <input
                  type="range"
                  min={0}
                  max={0.2}
                  step={0.05}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="flex-1 accent-slate-900"
                />
                <span className="font-mono text-sm font-semibold text-slate-900 w-10 text-right">
                  {temperature.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="card-minimal p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-500" /> API Keys (Disimpan Lokal di Server)
          </h2>
          <p className="text-xs text-slate-500">
            Kosongkan jika sudah diset di <code className="font-mono">.env.local</code> atau belum ingin mengganti key yang tersimpan. Jika provider terpilih belum punya API key, sistem otomatis fallback aman ke Mock AI.
          </p>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 flex items-center justify-between">
                <span>Google Gemini API Key</span>
                {masked.gemini && (
                  <span className="text-[11px] font-mono text-emerald-700">
                    Tersimpan: {masked.gemini}
                  </span>
                )}
              </label>
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIza..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 flex items-center justify-between">
                <span>OpenAI API Key</span>
                {masked.openai && (
                  <span className="text-[11px] font-mono text-emerald-700">
                    Tersimpan: {masked.openai}
                  </span>
                )}
              </label>
              <input
                type="password"
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 flex items-center justify-between">
                <span>Anthropic Claude API Key</span>
                {masked.claude && (
                  <span className="text-[11px] font-mono text-emerald-700">
                    Tersimpan: {masked.claude}
                  </span>
                )}
              </label>
              <input
                type="password"
                value={claudeApiKey}
                onChange={(e) => setClaudeApiKey(e.target.value)}
                placeholder="sk-ant-..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Key tidak pernah diekspos kembali ke browser.
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>

          {savedMsg && (
            <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
              <CheckCircle2 className="w-4 h-4" />
              {savedMsg}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
