/**
 * Bring-your-own-key AI providers for upload mode. Requests go straight from
 * the learner's browser to the provider they pick; Brain Break has no server
 * and never sees the key or the notes.
 *
 * Three request shapes cover the major providers:
 *   anthropic  Claude, through the official Anthropic SDK (browser mode)
 *   gemini     Google's native generateContent API
 *   openai     the OpenAI chat-completions shape, which OpenAI, Mistral,
 *              Groq, OpenRouter, xAI, DeepSeek, Together, Cohere, a local
 *              Ollama and most other providers speak
 */
import Anthropic from '@anthropic-ai/sdk';

export type ProviderKind = 'anthropic' | 'gemini' | 'openai';

export interface Provider {
  id: string;
  name: string;
  kind: ProviderKind;
  /** Base URL for openai-shaped providers. */
  baseUrl?: string;
  /** A sensible starting model. "Load models" fetches the live list. */
  defaultModel: string;
  keyHint: string;
  keyUrl?: string;
  /** No key needed (local servers). */
  noKey?: boolean;
  /** The learner can edit the base URL. */
  customUrl?: boolean;
}

export const PROVIDERS: Provider[] = [
  { id: 'anthropic', name: 'Anthropic (Claude)', kind: 'anthropic', defaultModel: 'claude-opus-5', keyHint: 'sk-ant-…', keyUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'openai', name: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-5', keyHint: 'sk-…', keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'gemini', name: 'Google Gemini', kind: 'gemini', defaultModel: 'gemini-2.5-pro', keyHint: 'AIza…', keyUrl: 'https://aistudio.google.com/apikey' },
  { id: 'mistral', name: 'Mistral', kind: 'openai', baseUrl: 'https://api.mistral.ai/v1', defaultModel: 'mistral-large-latest', keyHint: 'API key', keyUrl: 'https://console.mistral.ai/api-keys' },
  { id: 'xai', name: 'xAI (Grok)', kind: 'openai', baseUrl: 'https://api.x.ai/v1', defaultModel: 'grok-4', keyHint: 'xai-…', keyUrl: 'https://console.x.ai' },
  { id: 'deepseek', name: 'DeepSeek', kind: 'openai', baseUrl: 'https://api.deepseek.com', defaultModel: 'deepseek-chat', keyHint: 'sk-…', keyUrl: 'https://platform.deepseek.com/api_keys' },
  { id: 'groq', name: 'Groq', kind: 'openai', baseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile', keyHint: 'gsk_…', keyUrl: 'https://console.groq.com/keys' },
  { id: 'openrouter', name: 'OpenRouter (any model)', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openrouter/auto', keyHint: 'sk-or-…', keyUrl: 'https://openrouter.ai/keys' },
  { id: 'together', name: 'Together AI', kind: 'openai', baseUrl: 'https://api.together.xyz/v1', defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', keyHint: 'API key', keyUrl: 'https://api.together.ai/settings/api-keys' },
  { id: 'cohere', name: 'Cohere', kind: 'openai', baseUrl: 'https://api.cohere.com/compatibility/v1', defaultModel: 'command-a-03-2025', keyHint: 'API key', keyUrl: 'https://dashboard.cohere.com/api-keys' },
  { id: 'ollama', name: 'Ollama (on this computer)', kind: 'openai', baseUrl: 'http://localhost:11434/v1', defaultModel: 'llama3.1', keyHint: 'not needed', noKey: true, customUrl: true },
  { id: 'custom', name: 'Other (OpenAI-compatible)', kind: 'openai', baseUrl: 'https://', defaultModel: '', keyHint: 'API key', customUrl: true },
];

export function getProvider(id: string): Provider {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];
}

export interface CallOptions {
  provider: Provider;
  apiKey: string;
  model: string;
  /** Overrides the provider's base URL (Ollama, custom). */
  baseUrl?: string;
  system: string;
  user: string;
  signal?: AbortSignal;
  /** For tests. */
  fetch?: typeof fetch;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** Turn an HTTP failure into something a learner can act on. */
function explain(status: number, body: string, provider: Provider): string {
  const detail = (() => {
    try {
      const j = JSON.parse(body);
      return j.error?.message ?? j.message ?? j.detail ?? (typeof j.error === 'string' ? j.error : '');
    } catch {
      return body.slice(0, 200);
    }
  })();
  const badKey = /api[ _-]?key|bearer token|authentication|unauthori[sz]ed/i.test(detail || body);
  if (status === 401 || status === 403 || (status === 400 && badKey)) return `${provider.name} rejected the key (${status}). Check it's copied in full and has credit or access to this model.`;
  if (status === 404) return `${provider.name} couldn't find that model (${status}). Try "Load models" and pick one from the list.${detail ? ` (${detail})` : ''}`;
  if (status === 429) return `${provider.name} says you're rate-limited or out of credit (429). Wait a minute or check your plan.`;
  return `${provider.name} returned an error (${status})${detail ? `: ${detail}` : '.'}`;
}

function base(o: CallOptions): string {
  return (o.baseUrl || o.provider.baseUrl || '').replace(/\/+$/, '');
}

/** Models that support Anthropic's server-side refusal fallbacks. */
function supportsFallbacks(model: string): boolean {
  return model === 'claude-opus-5' || model.startsWith('claude-fable-5');
}

function anthropicClient(o: CallOptions): Anthropic {
  // Only the learner's own key: never fall back to ambient credentials or a base URL from the environment.
  return new Anthropic({ apiKey: o.apiKey, authToken: null, baseURL: 'https://api.anthropic.com', dangerouslyAllowBrowser: true, maxRetries: 1, fetch: o.fetch });
}

/** One prompt in, the model's text out. */
export async function complete(o: CallOptions): Promise<string> {
  const f = o.fetch ?? fetch.bind(globalThis);

  if (o.provider.kind === 'anthropic') {
    const client = anthropicClient(o);
    try {
      // A whole deck is long output: stream it so the request doesn't time out.
      const stream = client.beta.messages.stream(
        {
          model: o.model,
          max_tokens: 64000,
          system: o.system,
          messages: [{ role: 'user', content: o.user }],
          // On models that support it, a declined request is retried on a fallback model server-side.
          ...(supportsFallbacks(o.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
        },
        { signal: o.signal },
      );
      const msg = await stream.finalMessage();
      if (msg.stop_reason === 'refusal') throw new ProviderError('Claude declined to make questions from these notes. Try different notes or another model.');
      if (msg.stop_reason === 'max_tokens') throw new ProviderError('The answer was cut off (too long). Try shorter notes.');
      return msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      if (e instanceof Anthropic.APIError && e.status) throw new ProviderError(explain(e.status, JSON.stringify(e.error ?? {}), o.provider), e.status);
      if (e instanceof Anthropic.APIUserAbortError) throw e;
      throw new ProviderError(`Couldn't reach Anthropic: ${(e as Error).message}`);
    }
  }

  if (o.provider.kind === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(o.model)}:generateContent`;
    const res = await f(url, {
      method: 'POST',
      signal: o.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': o.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: o.system }] },
        contents: [{ role: 'user', parts: [{ text: o.user }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
    const body = await res.text();
    if (!res.ok) throw new ProviderError(explain(res.status, body, o.provider), res.status);
    const j = JSON.parse(body);
    const cand = j.candidates?.[0];
    if (!cand) throw new ProviderError(`Gemini returned no answer${j.promptFeedback?.blockReason ? ` (blocked: ${j.promptFeedback.blockReason})` : ''}.`);
    if (cand.finishReason === 'MAX_TOKENS') throw new ProviderError('The answer was cut off (too long). Try shorter notes.');
    return (cand.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  }

  // OpenAI-compatible chat completions.
  const send = (jsonMode: boolean) =>
    f(`${base(o)}/chat/completions`, {
      method: 'POST',
      signal: o.signal,
      headers: { 'content-type': 'application/json', ...(o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : {}) },
      body: JSON.stringify({
        model: o.model,
        messages: [
          { role: 'system', content: o.system },
          { role: 'user', content: o.user },
        ],
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
  let res: Response;
  try {
    res = await send(true);
    // Some models don't support JSON mode; the prompt asks for JSON anyway, so retry without it.
    if (res.status === 400) {
      const t = await res.clone().text();
      if (/response_format|json_object|json mode/i.test(t)) res = await send(false);
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ProviderError(
      o.provider.id === 'ollama'
        ? 'Couldn’t reach Ollama. Is it running? Start it with OLLAMA_ORIGINS=* so the browser is allowed to connect.'
        : `Couldn't reach ${o.provider.name} at ${base(o)}. Check the address and your connection.`,
    );
  }
  const body = await res.text();
  if (!res.ok) throw new ProviderError(explain(res.status, body, o.provider), res.status);
  const j = JSON.parse(body);
  const choice = j.choices?.[0];
  if (!choice) throw new ProviderError(`${o.provider.name} returned no answer.`);
  if (choice.finish_reason === 'length') throw new ProviderError('The answer was cut off (too long). Try shorter notes or a model with a bigger output limit.');
  const content = choice.message?.content;
  return typeof content === 'string' ? content : Array.isArray(content) ? content.map((c: { text?: string }) => c.text ?? '').join('') : '';
}

/** The provider's live model list, so defaults never go stale. */
export async function listModels(o: Omit<CallOptions, 'system' | 'user' | 'model'>): Promise<string[]> {
  const f = o.fetch ?? fetch.bind(globalThis);
  if (o.provider.kind === 'anthropic') {
    const ids: string[] = [];
    try {
      for await (const m of anthropicClient({ ...o, model: '', system: '', user: '' }).models.list()) ids.push(m.id);
    } catch (e) {
      if (e instanceof Anthropic.APIError && e.status) throw new ProviderError(explain(e.status, JSON.stringify(e.error ?? {}), o.provider), e.status);
      throw new ProviderError(`Couldn't reach Anthropic: ${(e as Error).message}`);
    }
    return ids;
  }
  if (o.provider.kind === 'gemini') {
    const res = await f('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': o.apiKey }, signal: o.signal });
    const body = await res.text();
    if (!res.ok) throw new ProviderError(explain(res.status, body, o.provider), res.status);
    return (JSON.parse(body).models ?? [])
      .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m: { name: string }) => m.name.replace(/^models\//, ''));
  }
  const res = await f(`${base(o as CallOptions)}/models`, { headers: o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : {}, signal: o.signal });
  const body = await res.text();
  if (!res.ok) throw new ProviderError(explain(res.status, body, o.provider), res.status);
  const j = JSON.parse(body);
  return ((j.data ?? j.models ?? []) as { id?: string; name?: string }[]).map((m) => m.id ?? m.name ?? '').filter(Boolean).sort();
}
