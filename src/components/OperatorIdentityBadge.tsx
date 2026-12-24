'use client';

import React, { useEffect, useState } from 'react';
import { Check, Edit3, Users } from 'lucide-react';
import {
  getOperatorName,
  hasCustomOperatorName,
  OPERATOR_CHANGED_EVENT,
  setOperatorName,
} from '@/lib/operator';

export function OperatorIdentityBadge({ compact = false }: { compact?: boolean }) {
  const [name, setName] = useState('Penilai');
  const [isCustom, setIsCustom] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const sync = () => {
      setName(getOperatorName());
      setIsCustom(hasCustomOperatorName());
    };
    sync();
    window.addEventListener(OPERATOR_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(OPERATOR_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function startEdit() {
    setDraft(isCustom ? name : '');
    setEditing(true);
  }

  function saveEdit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const updated = setOperatorName(draft);
    setName(updated);
    setIsCustom(hasCustomOperatorName());
    setEditing(false);
  }

  if (compact) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => (editing ? setEditing(false) : startEdit())}
          title="Nama penilai di perangkat ini (Mode Keroyokan)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-[11px] font-medium transition-colors cursor-pointer max-w-[130px]"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span className="truncate">{name}</span>
        </button>

        {editing && (
          <form
            onSubmit={saveEdit}
            className="absolute right-0 mt-2 w-60 p-3 rounded-2xl bg-white border border-slate-200 shadow-lg z-50 space-y-2"
          >
            <label className="block text-[11px] font-semibold text-slate-700">
              Nama Penilai (HP/Laptop Ini)
            </label>
            <input
              type="text"
              autoFocus
              maxLength={36}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Misal: Asisten Budi"
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">Tercatat di Audit Trail</span>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium cursor-pointer"
              >
                <Check className="w-3 h-3" /> Simpan
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="px-3 py-2.5 rounded-xl bg-indigo-50/60 border border-indigo-200/70 space-y-1.5">
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-900">
          <Users className="w-3.5 h-3.5 text-indigo-600" />
          Mode Tim / Penilai Ini
        </span>
        {!editing && (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1 text-[10px] font-medium text-indigo-700 hover:text-indigo-950 cursor-pointer"
          >
            <Edit3 className="w-3 h-3" /> {isCustom ? 'Ubah' : 'Set Nama'}
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={saveEdit} className="flex items-center gap-1.5 pt-0.5">
          <input
            type="text"
            autoFocus
            maxLength={36}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Nama lo (mis: Budi)"
            className="w-full px-2.5 py-1 text-xs rounded-lg border border-indigo-200 bg-white focus:border-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            className="p-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 shrink-0 cursor-pointer"
            title="Simpan nama penilai"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 truncate">{name}</span>
          {!isCustom && (
            <span className="text-[10px] text-slate-400 shrink-0">(klik Set Nama)</span>
          )}
        </div>
      )}
    </div>
  );
}
