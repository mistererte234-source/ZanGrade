import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { getDefaultAISettings, mutateDb, readDb } from '@/lib/db';
import type { AIProviderType, AISettings } from '@/types/zangrade';

function maskKey(key?: string): string {
  if (!key || key.length < 8) return key ? '••••••••' : '';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await readDb();
  const settings = db.settingsByUser[userId] || getDefaultAISettings();

  return NextResponse.json({
    settings: {
      provider: settings.provider,
      model: settings.model,
      temperature: settings.temperature,
      hasGeminiKey: Boolean(settings.geminiApiKey || process.env.GEMINI_API_KEY),
      hasOpenaiKey: Boolean(settings.openaiApiKey || process.env.OPENAI_API_KEY),
      hasClaudeKey: Boolean(settings.claudeApiKey || process.env.ANTHROPIC_API_KEY),
      geminiKeyMasked: maskKey(settings.geminiApiKey || process.env.GEMINI_API_KEY),
      openaiKeyMasked: maskKey(settings.openaiApiKey || process.env.OPENAI_API_KEY),
      claudeKeyMasked: maskKey(settings.claudeApiKey || process.env.ANTHROPIC_API_KEY),
    },
  });
}

export async function PATCH(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Partial<AISettings>;
    const updated = await mutateDb((db) => {
      const current = db.settingsByUser[userId] || getDefaultAISettings();
      const nextProvider = (body.provider as AIProviderType) || current.provider;
      const next: AISettings = {
        provider: nextProvider,
        model: body.model ?? current.model,
        temperature:
          typeof body.temperature === 'number'
            ? Math.max(0, Math.min(0.2, body.temperature))
            : current.temperature,
        geminiApiKey:
          typeof body.geminiApiKey === 'string' && body.geminiApiKey.trim() !== ''
            ? body.geminiApiKey.trim()
            : current.geminiApiKey,
        openaiApiKey:
          typeof body.openaiApiKey === 'string' && body.openaiApiKey.trim() !== ''
            ? body.openaiApiKey.trim()
            : current.openaiApiKey,
        claudeApiKey:
          typeof body.claudeApiKey === 'string' && body.claudeApiKey.trim() !== ''
            ? body.claudeApiKey.trim()
            : current.claudeApiKey,
      };
      db.settingsByUser[userId] = next;
      return next;
    });

    return NextResponse.json({
      settings: {
        provider: updated.provider,
        model: updated.model,
        temperature: updated.temperature,
        hasGeminiKey: Boolean(updated.geminiApiKey || process.env.GEMINI_API_KEY),
        hasOpenaiKey: Boolean(updated.openaiApiKey || process.env.OPENAI_API_KEY),
        hasClaudeKey: Boolean(updated.claudeApiKey || process.env.ANTHROPIC_API_KEY),
        geminiKeyMasked: maskKey(updated.geminiApiKey || process.env.GEMINI_API_KEY),
        openaiKeyMasked: maskKey(updated.openaiApiKey || process.env.OPENAI_API_KEY),
        claudeKeyMasked: maskKey(updated.claudeApiKey || process.env.ANTHROPIC_API_KEY),
      },
    });
  } catch (err) {
    console.error('Update settings error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan pengaturan AI.' }, { status: 500 });
  }
}
