import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { getDefaultAISettings, readDb } from '@/lib/db';
import { resolveAIProvider } from '@/lib/ai';
import type { Question } from '@/types/zangrade';

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      courseName?: string;
      questions?: Question[];
    };

    const db = await readDb();
    const settings = db.settingsByUser[userId] || getDefaultAISettings();
    const { provider } = resolveAIProvider(settings);

    const rubrics = await provider.generateRubrics({
      courseName: body.courseName || 'Mata Kuliah',
      questions: body.questions || [],
    });

    return NextResponse.json({ rubrics, provider: provider.providerName });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menyusun rubrik AI.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
