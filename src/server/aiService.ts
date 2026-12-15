import { GoogleGenAI } from '@google/genai';

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
]);

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured in server environment Secrets.',
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface AttachmentInput {
  name: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
}

export function getAiProvidersStatus() {
  return {
    gemini: {
      configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      models: Array.from(ALLOWED_GEMINI_MODELS),
      defaultModel: DEFAULT_MODEL,
    },
    openai: {
      configured: Boolean(process.env.OPENAI_API_KEY),
      models: ['gpt-4o-mini', 'gpt-4.1-mini'],
    },
    anthropic: {
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
      models: ['claude-3-5-haiku-latest'],
    },
  };
}

export async function generateAiResponse(params: {
  prompt: string;
  history?: ChatTurnInput[];
  systemInstruction?: string;
  provider?: string;
  model?: string;
  language?: string;
  attachment?: AttachmentInput;
}) {
  const provider = (params.provider || 'gemini').toLowerCase();

  if (provider === 'openai') {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      const err = new Error('OPENAI_API_KEY is not configured on the server.') as Error & { statusCode?: number };
      err.statusCode = 503;
      throw err;
    }
    const messages = [
      ...(params.systemInstruction ? [{ role: 'system', content: params.systemInstruction }] : []),
      ...(params.history || []).map((h) => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: h.content,
      })),
      { role: 'user', content: params.prompt },
    ];
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: params.model || 'gpt-4o-mini',
        messages,
      }),
      signal: AbortSignal.timeout(30000),
    });
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    if (!resp.ok) {
      throw new Error(data.error?.message || `OpenAI API error (${resp.status})`);
    }
    return {
      text: data.choices?.[0]?.message?.content || '',
      provider: 'openai',
      model: params.model || 'gpt-4o-mini',
    };
  }

  if (provider === 'anthropic') {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) {
      const err = new Error('ANTHROPIC_API_KEY is not configured on the server.') as Error & { statusCode?: number };
      err.statusCode = 503;
      throw err;
    }
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: params.model || 'claude-3-5-haiku-latest',
        max_tokens: 2048,
        system: params.systemInstruction,
        messages: [
          ...(params.history || []).map((h) => ({
            role: h.role === 'assistant' ? 'assistant' : 'user',
            content: h.content,
          })),
          { role: 'user', content: params.prompt },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });
    const data = (await resp.json()) as {
      content?: Array<{ text?: string }>;
      error?: { message?: string };
    };
    if (!resp.ok) {
      throw new Error(data.error?.message || `Anthropic API error (${resp.status})`);
    }
    return {
      text: data.content?.[0]?.text || '',
      provider: 'anthropic',
      model: params.model || 'claude-3-5-haiku-latest',
    };
  }

  // Default: Gemini via @google/genai
  const ai = getGeminiClient();
  const model = ALLOWED_GEMINI_MODELS.has(params.model || '') ? params.model! : DEFAULT_MODEL;

  const languageNote =
    params.language && params.language !== 'en'
      ? ` Always respond in language code "${params.language}" unless the user writes in another language.`
      : '';

  const fullSystemInstruction =
    (params.systemInstruction ||
      'You are BUSH BRAIN, the flagship intelligent AI core of the BWD-XMD Official digital ecosystem powered by Bush. Provide accurate, structured, technical, coding, business, research, education, and multilingual assistance.') +
    languageNote;

  const historyText = (params.history || [])
    .slice(-12)
    .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
    .join('\n\n');

  const combinedPrompt = historyText
    ? `Conversation history:\n${historyText}\n\nCurrent User Message:\n${params.prompt}`
    : params.prompt;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (params.attachment) {
    if (params.attachment.base64Data && params.attachment.mimeType) {
      parts.push({
        inlineData: {
          mimeType: params.attachment.mimeType,
          data: params.attachment.base64Data,
        },
      });
    } else if (params.attachment.textContent) {
      parts.push({
        text: `Attached file (${params.attachment.name}):\n\`\`\`\n${params.attachment.textContent.slice(0, 24000)}\n\`\`\``,
      });
    }
  }

  parts.push({ text: combinedPrompt });

  const candidateModels = Array.from(
    new Set([model, 'gemini-3.5-flash-lite', 'gemini-4-hydrogen']),
  );

  let lastError: unknown = null;
  for (const candidate of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model: candidate,
        contents: { parts },
        config: {
          systemInstruction: fullSystemInstruction,
        },
      });
      return {
        text: response.text || '',
        provider: 'gemini',
        model: candidate,
      };
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransientModelIssue =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('429') ||
        msg.includes('404');
      if (!isTransientModelIssue) {
        break;
      }
    }
  }

  let cleanMsg = 'BUSH BRAIN AI is temporarily busy. Please try again in a moment.';
  if (lastError instanceof Error && lastError.message) {
    try {
      const parsed = JSON.parse(lastError.message) as { error?: { message?: string } };
      cleanMsg = parsed.error?.message || lastError.message;
    } catch {
      cleanMsg = lastError.message;
    }
  }
  const finalErr = new Error(cleanMsg) as Error & { statusCode?: number };
  finalErr.statusCode = 503;
  throw finalErr;
}
