import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { getDefaultAISettings, readDb } from '@/lib/db';
import { resolveAIProvider } from '@/lib/ai';

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      courseName?: string;
      rawText?: string;
      imageBase64?: string;
      imageMimeType?: string;
      questions?: Array<{
        questionNumber: string;
        topic: string;
        questionText: string;
      }>;
    };

    const db = await readDb();
    const settings = db.settingsByUser[userId] || getDefaultAISettings();
    const { provider } = resolveAIProvider(settings);

    const answerKeys = await provider.extractAnswerKeys({
      courseName: body.courseName || 'Mata Kuliah',
      rawText: body.rawText,
      questions: body.questions || [],
      image:
        body.imageBase64 && body.imageMimeType
          ? { base64: body.imageBase64, mimeType: body.imageMimeType }
          : undefined,
    });

    return NextResponse.json({ answerKeys, provider: provider.providerName });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal mengekstrak kunci jawaban.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
