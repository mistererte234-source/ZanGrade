import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUserId } from '@/lib/auth';

async function RootRedirect(): Promise<React.ReactNode> {
  const uid = await getSessionUserId();
  if (uid) {
    redirect('/dashboard');
  }
  redirect('/login');
  return null;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] text-sm text-slate-400">
          Memuat ZanGrade...
        </div>
      }
    >
      <RootRedirect />
    </Suspense>
  );
}
