import React, { Suspense } from 'react';
import { AppShell } from '@/components/AppShell';

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] text-sm text-slate-400">
          Memuat ZanGrade...
        </div>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
