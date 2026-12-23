import type { Question } from '@/types/zangrade';
import {
  buildGradingUserPrompt,
  CORE_GRADING_SYSTEM_PROMPT,
  extractJsonFromModelText,
} from './prompts';
import type {
  AIGradingOutput,
  ExtractedAnswerKeyDraft,
  ExtractedQuestionDraft,
  GeneratedRubricDraft,
  GradeSubmissionInput,
  GradingAIProvider,
  ImagePayload,
} from './types';

interface ProviderConfig {
  apiKey: string;
  model: string;
  temperature: number;
}

export class GeminiProvider implements GradingAIProvider {
  readonly providerName = 'gemini' as const;
  constructor(private readonly cfg: ProviderConfig) {}

  private async callGemini(
    systemInstruction: string,
    promptText: string,
    images: ImagePayload[] = []
  ): Promise<unknown> {
    const model = this.cfg.model || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.cfg.apiKey)}`;

    const parts: Array<Record<string, unknown>> = [{ text: promptText }];
    for (const img of images) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64,
        },
      });
    }

    const bodyPayload = JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: Math.max(0, Math.min(0.2, this.cfg.temperature)),
        responseMimeType: 'application/json',
      },
    });

    let res: Response | null = null;
    const maxAttempts = 4;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyPayload,
      });
      if (res.ok || (res.status !== 429 && res.status !== 503) || attempt === maxAttempts) {
        break;
      }
      // Respect Gemini Free Tier RPM limit with progressive backoff (4s, 8s, 14s)
      const delayMs = attempt === 1 ? 4000 : attempt === 2 ? 8000 : 14000;
      await new Promise((r) => setTimeout(r, delayMs));
    }

    if (!res || !res.ok) {
      const errText = res ? await res.text() : 'No response';
      throw new Error(`Gemini API error (${res?.status ?? 0}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Gemini tidak mengembalikan respons teks.');
    }
    return extractJsonFromModelText(text);
  }

  async extractQuestions(params: {
    rawText?: string;
    image?: ImagePayload;
    courseName: string;
  }): Promise<ExtractedQuestionDraft[]> {
    const prompt = `Ekstrak daftar soal ujian dari input berikut untuk mata kuliah "${params.courseName}".
Kembalikan JSON array dengan format:
[{ "questionNumber": "1", "topic": "Nama Materi", "questionText": "Isi soal", "answerKey": "" }]
Input teks:
${params.rawText || '(Lihat gambar terlampir)'}`;
    const result = await this.callGemini(
      'Anda adalah asisten akademik yang mengekstrak struktur soal ujian menjadi JSON valid.',
      prompt,
      params.image ? [params.image] : []
    );
    return Array.isArray(result) ? (result as ExtractedQuestionDraft[]) : [];
  }

  async extractAnswerKeys(params: {
    rawText?: string;
    image?: ImagePayload;
    courseName: string;
    questions: Array<{ questionNumber: string; topic: string; questionText: string }>;
  }): Promise<ExtractedAnswerKeyDraft[]> {
    const prompt = `Ekstrak kunci jawaban untuk mata kuliah "${params.courseName}" dari dokumen/foto/teks berikut dan petakan ke nomor soal yang sesuai.
Daftar soal:
${params.questions.map((q) => `- Soal ${q.questionNumber} (${q.topic}): ${q.questionText}`).join('\n')}

Kembalikan HANYA JSON array:
[{ "questionNumber": "1", "answerKey": "Isi kunci jawaban lengkap" }]

Input teks (jika ada):
${params.rawText || '(Lihat gambar/dokumen terlampir)'}`;
    const result = await this.callGemini(
      'Anda adalah asisten akademik yang mengekstrak kunci jawaban dari foto/PDF/teks menjadi JSON array valid.',
      prompt,
      params.image ? [params.image] : []
    );
    return Array.isArray(result) ? (result as ExtractedAnswerKeyDraft[]) : [];
  }

  async generateRubrics(params: {
    courseName: string;
    questions: Question[];
  }): Promise<GeneratedRubricDraft[]> {
    const prompt = `Susun rubrik penilaian objektif untuk mata kuliah "${params.courseName}" dari soal dan kunci jawaban berikut. Total bobot (weight) seluruh rubrik WAJIB tepat 100.
Kembalikan JSON array:
[{ "questionLabel": "Soal 1", "criterion": "Kriteria", "weight": 30, "expectedAnswer": "Ekspektasi" }]

Soal & Kunci:
${params.questions
  .filter((q) => q.activeForGrading)
  .map((q) => `Soal ${q.questionNumber} (${q.topic}): ${q.questionText}\nKunci: ${q.answerKey}`)
  .join('\n\n')}`;
    const result = await this.callGemini(
      'Anda adalah ahli asesmen akademik. Kembalikan hanya JSON array rubrik dengan total bobot 100.',
      prompt
    );
    return Array.isArray(result) ? (result as GeneratedRubricDraft[]) : [];
  }

  async gradeSubmission(input: GradeSubmissionInput): Promise<AIGradingOutput> {
    const strictness = input.strictnessOverride || input.exam.strictness;
    const prompt = buildGradingUserPrompt({
      exam: input.exam,
      strictness,
      questionFilterId: input.questionFilterId,
    });
    const parsed = (await this.callGemini(
      CORE_GRADING_SYSTEM_PROMPT,
      prompt,
      input.images
    )) as AIGradingOutput;
    return {
      ...parsed,
      model_name: this.cfg.model || 'gemini-2.5-flash',
    };
  }
}

export class OpenAIProvider implements GradingAIProvider {
  readonly providerName = 'openai' as const;
  constructor(private readonly cfg: ProviderConfig) {}

  private async callOpenAI(
    systemInstruction: string,
    promptText: string,
    images: ImagePayload[] = []
  ): Promise<unknown> {
    const model = this.cfg.model || 'gpt-4o-mini';
    const content: Array<Record<string, unknown>> = [{ type: 'text', text: promptText }];
    for (const img of images) {
      content.push({
        type: 'image_url',
        image_url: {
          url: `data:${img.mimeType};base64,${img.base64}`,
          detail: 'high',
        },
      });
    }

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.cfg.apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: Math.max(0, Math.min(0.2, this.cfg.temperature)),
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('OpenAI tidak mengembalikan respons.');
    return extractJsonFromModelText(text);
  }

  async extractQuestions(params: {
    rawText?: string;
    image?: ImagePayload;
    courseName: string;
  }): Promise<ExtractedQuestionDraft[]> {
    const prompt = `Ekstrak daftar soal ujian untuk "${params.courseName}". Kembalikan JSON object: { "questions": [{ "questionNumber": "1", "topic": "Materi", "questionText": "...", "answerKey": "" }] }\nInput:\n${params.rawText || '(Lihat gambar)'}`;
    const res = (await this.callOpenAI(
      'Ekstrak soal ujian menjadi JSON valid.',
      prompt,
      params.image ? [params.image] : []
    )) as { questions?: ExtractedQuestionDraft[] };
    return res.questions || [];
  }

  async extractAnswerKeys(params: {
    rawText?: string;
    image?: ImagePayload;
    courseName: string;
    questions: Array<{ questionNumber: string; topic: string; questionText: string }>;
  }): Promise<ExtractedAnswerKeyDraft[]> {
    const prompt = `Ekstrak kunci jawaban untuk "${params.courseName}" dan petakan ke nomor soal berikut:
${params.questions.map((q) => `- Soal ${q.questionNumber}: ${q.questionText}`).join('\n')}
Kembalikan JSON object: { "answerKeys": [{ "questionNumber": "1", "answerKey": "..." }] }
Input:\n${params.rawText || '(Lihat gambar)'}`;
    const res = (await this.callOpenAI(
      'Ekstrak kunci jawaban menjadi JSON valid.',
      prompt,
      params.image ? [params.image] : []
    )) as { answerKeys?: ExtractedAnswerKeyDraft[] };
    return res.answerKeys || [];
  }

  async generateRubrics(params: {
    courseName: string;
    questions: Question[];
  }): Promise<GeneratedRubricDraft[]> {
    const prompt = `Susun rubrik penilaian (total weight = 100) untuk "${params.courseName}". Kembalikan JSON object: { "rubrics": [{ "questionLabel": "Soal 1", "criterion": "...", "weight": 30, "expectedAnswer": "..." }] }\n\n${params.questions
      .filter((q) => q.activeForGrading)
      .map((q) => `Soal ${q.questionNumber} (${q.topic}): ${q.questionText}\nKunci: ${q.answerKey}`)
      .join('\n\n')}`;
    const res = (await this.callOpenAI('Susun rubrik objektif dalam JSON valid.', prompt)) as {
      rubrics?: GeneratedRubricDraft[];
    };
    return res.rubrics || [];
  }

  async gradeSubmission(input: GradeSubmissionInput): Promise<AIGradingOutput> {
    const strictness = input.strictnessOverride || input.exam.strictness;
    const prompt = buildGradingUserPrompt({
      exam: input.exam,
      strictness,
      questionFilterId: input.questionFilterId,
    });
    const parsed = (await this.callOpenAI(
      CORE_GRADING_SYSTEM_PROMPT,
      prompt,
      input.images
    )) as AIGradingOutput;
    return {
      ...parsed,
      model_name: this.cfg.model || 'gpt-4o-mini',
    };
  }
}

export class ClaudeProvider implements GradingAIProvider {
  readonly providerName = 'claude' as const;
  constructor(private readonly cfg: ProviderConfig) {}

  private async callClaude(
    systemInstruction: string,
    promptText: string,
    images: ImagePayload[] = []
  ): Promise<unknown> {
    const model = this.cfg.model || 'claude-3-5-sonnet-latest';
    const content: Array<Record<string, unknown>> = [];
    for (const img of images) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: img.mimeType,
          data: img.base64,
        },
      });
    }
    content.push({ type: 'text', text: promptText });

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: Math.max(0, Math.min(0.2, this.cfg.temperature)),
        system: systemInstruction,
        messages: [{ role: 'user', content }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Claude API error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = data.content?.find((c) => c.type === 'text')?.text;
    if (!text) throw new Error('Claude tidak mengembalikan respons teks.');
    return extractJsonFromModelText(text);
  }

  async extractQuestions(params: {
    rawText?: string;
    image?: ImagePayload;
    courseName: string;
  }): Promise<ExtractedQuestionDraft[]> {
    const prompt = `Ekstrak daftar soal ujian untuk "${params.courseName}". Kembalikan HANYA JSON array: [{ "questionNumber": "1", "topic": "Materi", "questionText": "...", "answerKey": "" }]\nInput:\n${params.rawText || '(Lihat gambar)'}`;
    const res = await this.callClaude(
      'Ekstrak soal ujian menjadi JSON array valid.',
      prompt,
      params.image ? [params.image] : []
    );
    return Array.isArray(res) ? (res as ExtractedQuestionDraft[]) : [];
  }

  async extractAnswerKeys(params: {
    rawText?: string;
    image?: ImagePayload;
    courseName: string;
    questions: Array<{ questionNumber: string; topic: string; questionText: string }>;
  }): Promise<ExtractedAnswerKeyDraft[]> {
    const prompt = `Ekstrak kunci jawaban untuk "${params.courseName}" dan petakan ke nomor soal berikut:
${params.questions.map((q) => `- Soal ${q.questionNumber}: ${q.questionText}`).join('\n')}
Kembalikan HANYA JSON array: [{ "questionNumber": "1", "answerKey": "..." }]
Input:\n${params.rawText || '(Lihat gambar)'}`;
    const res = await this.callClaude(
      'Ekstrak kunci jawaban menjadi JSON array valid.',
      prompt,
      params.image ? [params.image] : []
    );
    return Array.isArray(res) ? (res as ExtractedAnswerKeyDraft[]) : [];
  }

  async generateRubrics(params: {
    courseName: string;
    questions: Question[];
  }): Promise<GeneratedRubricDraft[]> {
    const prompt = `Susun rubrik penilaian (total weight = 100) untuk "${params.courseName}". Kembalikan HANYA JSON array: [{ "questionLabel": "Soal 1", "criterion": "...", "weight": 30, "expectedAnswer": "..." }]\n\n${params.questions
      .filter((q) => q.activeForGrading)
      .map((q) => `Soal ${q.questionNumber} (${q.topic}): ${q.questionText}\nKunci: ${q.answerKey}`)
      .join('\n\n')}`;
    const res = await this.callClaude('Susun rubrik objektif dalam JSON array valid.', prompt);
    return Array.isArray(res) ? (res as GeneratedRubricDraft[]) : [];
  }

  async gradeSubmission(input: GradeSubmissionInput): Promise<AIGradingOutput> {
    const strictness = input.strictnessOverride || input.exam.strictness;
    const prompt = buildGradingUserPrompt({
      exam: input.exam,
      strictness,
      questionFilterId: input.questionFilterId,
    });
    const parsed = (await this.callClaude(
      CORE_GRADING_SYSTEM_PROMPT,
      prompt,
      input.images
    )) as AIGradingOutput;
    return {
      ...parsed,
      model_name: this.cfg.model || 'claude-3-5-sonnet-latest',
    };
  }
}
