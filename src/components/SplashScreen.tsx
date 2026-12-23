'use client';

import React, { useEffect, useState } from 'react';

export function SplashScreen() {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  useEffect(() => {
    try {
      if (sessionStorage.getItem('zangrade_splash_seen') === '1') {
        setPhase('hidden');
        return;
      }
      sessionStorage.setItem('zangrade_splash_seen', '1');
    } catch {
      // ignore storage restrictions
    }

    const t1 = setTimeout(() => setPhase('fading'), 950);
    const t2 = setTimeout(() => setPhase('hidden'), 1400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (phase === 'hidden') return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#FAFAFA] transition-opacity duration-450 ease-out ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle ambient glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-slate-900/10 blur-3xl" />
      </div>

      <div className="relative flex flex-col items-center gap-5 px-6 animate-[splashPop_0.65s_cubic-bezier(0.16,1,0.3,1)_both]">
        <div className="px-7 py-5 rounded-3xl bg-white/90 backdrop-blur-xl border border-slate-200/80 shadow-[0_12px_40px_rgba(15,23,42,0.08)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="ZanGrade"
            className="h-12 sm:h-14 w-auto object-contain select-none"
          />
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <p className="text-xs font-medium tracking-wide text-slate-500">
            AI Academic Grading Assistant
          </p>
          <div className="w-32 h-1 rounded-full bg-slate-200/90 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-slate-900 via-emerald-600 to-slate-900 rounded-full animate-[splashBar_0.95s_ease-in-out_forwards]" />
          </div>
        </div>
      </div>

      <span className="absolute bottom-7 text-[11px] font-medium text-slate-400 tracking-wide">
        by Zandev
      </span>
    </div>
  );
}
