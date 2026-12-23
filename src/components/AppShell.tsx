'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  FileText,
  BarChart3,
  Settings,
  Plus,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import type { SafeUser } from '@/types/zangrade';
import { ZandevFooter } from './ZandevFooter';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/exams', label: 'Exams', icon: FileText },
  { href: '/reports', label: 'Reports', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SafeUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (!data?.user) {
          router.replace('/login');
        } else {
          setUser(data.user);
        }
      })
      .catch(() => {
        if (active) router.replace('/login');
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <div className="w-4 h-4 rounded-full border-2 border-slate-900 border-t-transparent animate-spin" />
          Memuat sesi ZanGrade...
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#FAFAFA] text-slate-900">
      {/* Desktop Sidebar (PRD §43) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200/80 bg-white/90 backdrop-blur-xl z-30">
        <div className="px-5 h-16 flex items-center justify-between border-b border-slate-100">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-sm tracking-tight shadow-xs">
              Z
            </div>
            <div>
              <span className="font-semibold text-[15px] tracking-tight text-slate-900 block leading-none">
                ZanGrade
              </span>
              <span className="text-[11px] text-slate-400">Academic AI Grader</span>
            </div>
          </Link>
        </div>

        <div className="p-4">
          <Link
            href="/exams/new"
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-all shadow-xs active:scale-[0.99]"
          >
            <Plus className="w-4 h-4" />
            Penilaian Baru
          </Link>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-slate-900' : 'text-slate-400'}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/60">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 mb-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Private Storage Active
            </div>
            <p className="text-xs font-medium text-slate-800 truncate">{user.name}</p>
            <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-500 hover:text-red-600 hover:bg-red-50/70 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
          <ZandevFooter compact />
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 glass-surface border-b border-slate-200/80 px-4 h-14 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs shadow-xs">
            Z
          </div>
          <span className="font-semibold text-[15px] tracking-tight text-slate-900">
            ZanGrade
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {pathname !== '/exams/new' && (
            <Link
              href="/exams/new"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-medium shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Baru
            </Link>
          )}
          <button
            onClick={handleLogout}
            aria-label="Keluar"
            className="p-2 rounded-full text-slate-500 hover:bg-slate-100"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-24 lg:pb-0">
        <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6">
          {children}
        </main>
        <div className="lg:hidden">
          <ZandevFooter />
        </div>
      </div>

      {/* Mobile Bottom Nav (PRD §44) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 glass-surface border-t border-slate-200/80 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== '/dashboard' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-3.5 py-1.5 rounded-2xl text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-slate-900/5 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
