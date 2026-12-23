import type { AISettings } from '@/types/zangrade';
import { MockGradingProvider } from './mock-provider';
import { ClaudeProvider, GeminiProvider, OpenAIProvider } from './providers';
import type { GradingAIProvider } from './types';

export function resolveAIProvider(settings: AISettings): {
  provider: GradingAIProvider;
  fallbackUsed: boolean;
} {
  const temperature = Math.max(0, Math.min(0.2, settings.temperature ?? 0.1));

  if (settings.provider === 'gemini') {
    const apiKey = settings.geminiApiKey || process.env.GEMINI_API_KEY || '';
    if (apiKey) {
      return {
        provider: new GeminiProvider({
          apiKey,
          model: settings.model || 'gemini-2.5-flash',
          temperature,
        }),
        fallbackUsed: false,
      };
    }
  }

  if (settings.provider === 'openai') {
    const apiKey = settings.openaiApiKey || process.env.OPENAI_API_KEY || '';
    if (apiKey) {
      return {
        provider: new OpenAIProvider({
          apiKey,
          model: settings.model || 'gpt-4o-mini',
          temperature,
        }),
        fallbackUsed: false,
      };
    }
  }

  if (settings.provider === 'claude') {
    const apiKey = settings.claudeApiKey || process.env.ANTHROPIC_API_KEY || '';
    if (apiKey) {
      return {
        provider: new ClaudeProvider({
          apiKey,
          model: settings.model || 'claude-3-5-sonnet-latest',
          temperature,
        }),
        fallbackUsed: false,
      };
    }
  }

  return {
    provider: new MockGradingProvider(),
    fallbackUsed: settings.provider !== 'mock',
  };
}
