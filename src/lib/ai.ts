/**
 * Centralized Free-Tier AI Client for ZodiacSense.
 * Supports task-tier routing across Groq (Llama / GPT-OSS), Google Gemini Flash,
 * and xAI Grok with exponential retry and cross-provider fallback.
 */

export type AiTaskTier = 'reasoning' | 'fast' | 'verification' | 'vision';

export interface GrokMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
}

export interface GrokResponse {
  text: string;
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

export interface AiOptions {
  contextId?: string;
  temperature?: number;
  topP?: number;
  responseFormat?: 'json' | 'text';
}

export interface VisionImageInput {
  label?: string;
  url: string;
}

interface ProviderConfig {
  provider: 'groq' | 'xai' | 'gemini';
  key: string;
  url: string;
  models: Record<AiTaskTier, string | null>;
}

const KNOWN_TIERS = new Set<string>(['reasoning', 'fast', 'verification', 'vision']);

export function resolveProviderConfig(): ProviderConfig {
  const grokKey = process.env.GROK_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (grokKey && grokKey !== 'your_grok_key_here') {
    const isGroq = grokKey.startsWith('gsk_');
    if (isGroq) {
      return {
        provider: 'groq',
        key: grokKey,
        url: 'https://api.groq.com/openai/v1/chat/completions',
        models: {
          reasoning: 'openai/gpt-oss-120b',
          fast: 'llama-3.3-70b-versatile',
          verification: 'llama-3.3-70b-versatile',
          vision: null,
        },
      };
    }
    return {
      provider: 'xai',
      key: grokKey,
      url: 'https://api.x.ai/v1/chat/completions',
      models: {
        reasoning: 'grok-2-latest',
        fast: 'grok-2-latest',
        verification: 'grok-2-latest',
        vision: 'grok-2-vision-latest',
      },
    };
  }

  if (geminiKey) {
    return {
      provider: 'gemini',
      key: geminiKey,
      url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      models: {
        reasoning: 'gemini-2.5-flash',
        fast: 'gemini-2.5-flash',
        verification: 'gemini-2.5-flash',
        vision: 'gemini-2.5-flash',
      },
    };
  }

  throw new Error('No AI API key configured. Set GROK_API_KEY or GEMINI_API_KEY in .env.local');
}

/**
 * Resolve either a logical tier ('reasoning' | 'fast' | 'verification' | 'vision')
 * or a raw model name safely for the active provider.
 */
export function resolveModelForProvider(modelOrTier: string | undefined, config: ProviderConfig): string {
  const trimmed = (modelOrTier || '').trim();
  if (KNOWN_TIERS.has(trimmed)) {
    return config.models[trimmed as AiTaskTier] || config.models.reasoning || 'grok-2-latest';
  }
  // Guard against legacy hardcoded Groq model names when running on xAI or Gemini
  if (config.provider === 'xai' && trimmed.includes('/')) {
    return config.models.reasoning || 'grok-2-latest';
  }
  if (config.provider === 'gemini') {
    return config.models.reasoning || 'gemini-2.5-flash';
  }
  return trimmed || config.models.reasoning || 'openai/gpt-oss-120b';
}

export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    const value = vars[key];
    return value !== undefined ? String(value) : match;
  });
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callOpenAICompatible(
  config: ProviderConfig,
  model: string,
  messages: GrokMessage[],
  maxTokens: number,
  options?: AiOptions,
): Promise<GrokResponse> {
  const bodyPayload: Record<string, unknown> = {
    model,
    messages,
    max_tokens: maxTokens,
  };

  if (options?.contextId) bodyPayload.context_id = options.contextId;
  if (options?.temperature !== undefined) bodyPayload.temperature = options.temperature;
  if (options?.topP !== undefined) bodyPayload.top_p = options.topP;
  if (options?.responseFormat === 'json') {
    bodyPayload.response_format = { type: 'json_object' };
  }

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.key}`,
      },
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(90000),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        model?: string;
        usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
      };
      const text = json.choices?.[0]?.message?.content ?? '';
      if (!text) throw new Error('API returned empty response');
      return {
        text,
        model: json.model || model,
        usage: json.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      };
    }

    const errBody = await res.text();
    lastError = new Error(`API error ${res.status}: ${errBody}`);
    if ((res.status === 429 || res.status >= 500) && attempt === 0) {
      await sleep(800);
      continue;
    }
    break;
  }

  throw lastError ?? new Error('Unknown AI API error');
}

async function callGeminiText(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
  options?: AiOptions,
): Promise<GrokResponse> {
  const generationConfig: Record<string, unknown> = { maxOutputTokens: maxTokens };
  if (options?.temperature !== undefined) generationConfig.temperature = options.temperature;
  if (options?.topP !== undefined) generationConfig.topP = options.topP;
  if (options?.responseFormat === 'json') generationConfig.responseMimeType = 'application/json';

  const payload: Record<string, unknown> = {
    systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
    contents: [{ parts: [{ text: userPrompt }] }],
    generationConfig,
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(90000),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${errBody}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!text) throw new Error('Gemini API returned empty response');

  return {
    text,
    model: 'gemini-2.5-flash',
    usage: {
      prompt_tokens: json.usageMetadata?.promptTokenCount ?? 0,
      completion_tokens: json.usageMetadata?.candidatesTokenCount ?? 0,
      total_tokens: json.usageMetadata?.totalTokenCount ?? 0,
    },
  };
}

export async function callGrokText(
  modelOrTier: string,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
  options?: AiOptions,
): Promise<GrokResponse> {
  const config = resolveProviderConfig();

  if (config.provider === 'gemini') {
    return callGeminiText(config.key, systemPrompt, userPrompt, maxTokens, options);
  }

  const primaryModel = resolveModelForProvider(modelOrTier, config);
  const messages: GrokMessage[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  try {
    return await callOpenAICompatible(config, primaryModel, messages, maxTokens, options);
  } catch (primaryErr) {
    // Free-tier fallback 1: Groq secondary fast model if reasoning model is rate-limited
    const fallbackGroq = config.models.fast;
    if (config.provider === 'groq' && fallbackGroq && fallbackGroq !== primaryModel) {
      try {
        return await callOpenAICompatible(config, fallbackGroq, messages, maxTokens, options);
      } catch {
        // Continue to Gemini fallback
      }
    }

    // Free-tier fallback 2: Gemini Flash if GEMINI_API_KEY is configured
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      return await callGeminiText(geminiKey, systemPrompt, userPrompt, maxTokens, options);
    }

    throw primaryErr;
  }
}

export async function callGrokVision(
  modelOrTier: string,
  systemPrompt: string,
  userText: string,
  imageInputs: Array<string | VisionImageInput>,
  maxTokens: number,
  options?: AiOptions,
): Promise<GrokResponse> {
  const config = resolveProviderConfig();
  const normalizedImages: VisionImageInput[] = imageInputs.map((item) =>
    typeof item === 'string' ? { url: item } : item,
  );

  if (config.provider === 'groq' || config.provider === 'gemini') {
    const geminiKey = config.provider === 'gemini' ? config.key : process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) {
      throw new Error(
        'Vision reading requires GEMINI_API_KEY (free tier) or an xAI GROK_API_KEY in .env.local.',
      );
    }
    return callGeminiVision(geminiKey, systemPrompt, userText, normalizedImages, maxTokens, options);
  }

  const finalModel = resolveModelForProvider(modelOrTier === 'vision' ? 'vision' : config.models.vision || 'grok-2-vision-latest', config);
  const userContent: Array<{ type: string; text?: string; image_url?: { url: string } }> = [
    { type: 'text', text: userText },
  ];
  for (const img of normalizedImages) {
    if (img.label) userContent.push({ type: 'text', text: `[${img.label}]` });
    userContent.push({ type: 'image_url', image_url: { url: img.url } });
  }

  const messages: GrokMessage[] = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: userContent });

  try {
    return await callOpenAICompatible(config, finalModel, messages, maxTokens, options);
  } catch (err) {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      return callGeminiVision(geminiKey, systemPrompt, userText, normalizedImages, maxTokens, options);
    }
    throw err;
  }
}

async function callGeminiVision(
  apiKey: string,
  systemPrompt: string,
  userText: string,
  imageInputs: VisionImageInput[],
  maxTokens: number,
  options?: AiOptions,
): Promise<GrokResponse> {
  const parts: Array<Record<string, unknown>> = [];

  if (systemPrompt) {
    parts.push({ text: `System Instruction: ${systemPrompt}\n\n` });
  }
  parts.push({ text: userText });

  for (const item of imageInputs) {
    if (item.label) {
      parts.push({ text: `\n[${item.label}]:` });
    }
    if (item.url.startsWith('data:')) {
      const mimeType = item.url.split(';')[0].split(':')[1];
      const base64Data = item.url.split(',')[1];
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: base64Data,
        },
      });
    } else {
      throw new Error('Gemini vision only accepts base64 data URLs for palm images.');
    }
  }

  const generationConfig: Record<string, unknown> = { maxOutputTokens: maxTokens };
  if (options?.temperature !== undefined) generationConfig.temperature = options.temperature;
  if (options?.topP !== undefined) generationConfig.topP = options.topP;
  if (options?.responseFormat === 'json') generationConfig.responseMimeType = 'application/json';

  const payload: Record<string, unknown> = {
    contents: [{ parts }],
    generationConfig,
  };
  if (options?.contextId) payload.cachedContent = options.contextId;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(90000),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${errBody}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!text) throw new Error('Gemini API returned empty response');

  return {
    text,
    model: 'gemini-2.5-flash',
    usage: {
      prompt_tokens: json.usageMetadata?.promptTokenCount ?? 0,
      completion_tokens: json.usageMetadata?.candidatesTokenCount ?? 0,
      total_tokens: json.usageMetadata?.totalTokenCount ?? 0,
    },
  };
}
