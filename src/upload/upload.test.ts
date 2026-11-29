import { describe, expect, it } from 'vitest';
import { parseDeck } from '../content/schema';
import { decodeDeck, encodeDeck } from './deckLink';
import { extractJson, generateDeck, quoteInNotes, tidy } from './generate';
import { complete, getProvider, listModels, ProviderError } from './providers';

type Call = { url: string; init: RequestInit & { headers: Record<string, string> } };

/** A fake fetch that records requests and replays canned responses in order. */
function fakeFetch(...responses: (Response | (() => Response))[]) {
  const calls: Call[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    const h = init?.headers as { forEach?: (cb: (v: string, k: string) => void) => void } | Record<string, string> | undefined;
    if (h && typeof h.forEach === 'function') h.forEach((v: string, k: string) => (headers[k.toLowerCase()] = v));
    else if (h) for (const [k, v] of Object.entries(h)) headers[k.toLowerCase()] = String(v);
    calls.push({ url: String(url instanceof Request ? url.url : url), init: { ...init, headers } });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    return typeof r === 'function' ? r() : r.clone();
  }) as typeof fetch;
  return { f, calls };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const body = (c: Call) => JSON.parse(String(c.init.body));

const sys = 'SYSTEM';
const user = 'USER';

describe('OpenAI-compatible providers', () => {
  it('sends the chat-completions shape with the key and JSON mode', async () => {
    const { f, calls } = fakeFetch(json({ choices: [{ message: { content: '{"ok":1}' }, finish_reason: 'stop' }] }));
    const out = await complete({ provider: getProvider('mistral'), apiKey: 'k1', model: 'm', system: sys, user, fetch: f });
    expect(out).toBe('{"ok":1}');
    expect(calls[0].url).toBe('https://api.mistral.ai/v1/chat/completions');
    expect(calls[0].init.headers.authorization).toBe('Bearer k1');
    expect(body(calls[0]).response_format).toEqual({ type: 'json_object' });
    expect(body(calls[0]).messages).toEqual([
      { role: 'system', content: sys },
      { role: 'user', content: user },
    ]);
  });

  it('retries without JSON mode when a model rejects it', async () => {
    const { f, calls } = fakeFetch(json({ error: { message: 'response_format is not supported' } }, 400), json({ choices: [{ message: { content: 'x' } }] }));
    await complete({ provider: getProvider('groq'), apiKey: 'k', model: 'm', system: sys, user, fetch: f });
    expect(calls).toHaveLength(2);
    expect(body(calls[1]).response_format).toBeUndefined();
  });

  it('turns a bad key into a readable error', async () => {
    const { f } = fakeFetch(json({ error: { message: 'Incorrect API key' } }, 401));
    await expect(complete({ provider: getProvider('openai'), apiKey: 'bad', model: 'm', system: sys, user, fetch: f })).rejects.toThrow(/rejected the key/);
  });

  it('uses a custom base URL and sends no key for local servers', async () => {
    const { f, calls } = fakeFetch(json({ choices: [{ message: { content: 'x' } }] }));
    await complete({ provider: getProvider('ollama'), apiKey: '', model: 'llama3.1', baseUrl: 'http://localhost:11434/v1/', system: sys, user, fetch: f });
    expect(calls[0].url).toBe('http://localhost:11434/v1/chat/completions');
    expect(calls[0].init.headers.authorization).toBeUndefined();
  });

  it('reports a cut-off answer', async () => {
    const { f } = fakeFetch(json({ choices: [{ message: { content: '{"a":' }, finish_reason: 'length' }] }));
    await expect(complete({ provider: getProvider('xai'), apiKey: 'k', model: 'm', system: sys, user, fetch: f })).rejects.toBeInstanceOf(ProviderError);
  });

  it('lists models', async () => {
    const { f, calls } = fakeFetch(json({ data: [{ id: 'b' }, { id: 'a' }] }));
    expect(await listModels({ provider: getProvider('deepseek'), apiKey: 'k', fetch: f })).toEqual(['a', 'b']);
    expect(calls[0].url).toBe('https://api.deepseek.com/models');
  });

  it('has a provider entry for every major API', () => {
    for (const id of ['anthropic', 'openai', 'gemini', 'mistral', 'xai', 'deepseek', 'groq', 'openrouter', 'together', 'cohere', 'ollama', 'custom']) expect(getProvider(id).id).toBe(id);
  });
});

describe('Gemini', () => {
  it('calls generateContent with the key header and JSON output', async () => {
    const { f, calls } = fakeFetch(json({ candidates: [{ content: { parts: [{ text: '{"x":' }, { text: '1}' }] }, finishReason: 'STOP' }] }));
    const out = await complete({ provider: getProvider('gemini'), apiKey: 'g1', model: 'gemini-2.5-pro', system: sys, user, fetch: f });
    expect(out).toBe('{"x":1}');
    expect(calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent');
    expect(calls[0].init.headers['x-goog-api-key']).toBe('g1');
    expect(body(calls[0]).systemInstruction.parts[0].text).toBe(sys);
    expect(body(calls[0]).generationConfig.responseMimeType).toBe('application/json');
  });

  it('lists only models that can generate content', async () => {
    const { f } = fakeFetch(json({ models: [{ name: 'models/gemini-x', supportedGenerationMethods: ['generateContent'] }, { name: 'models/embed', supportedGenerationMethods: ['embedContent'] }] }));
    expect(await listModels({ provider: getProvider('gemini'), apiKey: 'g', fetch: f })).toEqual(['gemini-x']);
  });
});

describe('Anthropic (official SDK)', () => {
  const sse = (text: string, stop = 'end_turn') => {
    const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
    const s =
      ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 } } }) +
      ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) +
      ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }) +
      ev('content_block_stop', { index: 0 }) +
      ev('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } }) +
      ev('message_stop', {});
    return () => new Response(s, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };

  it('streams from the Messages API with browser access, the key, and refusal fallbacks on Opus 5', async () => {
    const { f, calls } = fakeFetch(sse('{"deck":1}'));
    const out = await complete({ provider: getProvider('anthropic'), apiKey: 'sk-ant-x', model: 'claude-opus-5', system: sys, user, fetch: f });
    expect(out).toBe('{"deck":1}');
    expect(calls[0].url).toMatch(/api\.anthropic\.com\/v1\/messages/);
    // SDK 1.x sends the API key as a bearer token.
    expect(calls[0].init.headers.authorization).toBe('Bearer sk-ant-x');
    expect(calls[0].init.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(calls[0].init.headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01');
    const b = body(calls[0]);
    expect(b.fallbacks).toBe('default');
    expect(b.stream).toBe(true);
    expect(b.system).toBe(sys);
  });

  it('leaves fallbacks off for models that do not support them', async () => {
    const { f, calls } = fakeFetch(sse('x'));
    await complete({ provider: getProvider('anthropic'), apiKey: 'k', model: 'claude-haiku-4-5', system: sys, user, fetch: f });
    expect(body(calls[0]).fallbacks).toBeUndefined();
  });

  it('reports a refusal instead of returning empty text', async () => {
    const { f } = fakeFetch(sse('', 'refusal'));
    await expect(complete({ provider: getProvider('anthropic'), apiKey: 'k', model: 'claude-opus-5', system: sys, user, fetch: f })).rejects.toThrow(/declined/);
  });
});

// ---------------------------------------------------------------- generation pipeline

const NOTES = `Photosynthesis happens in the chloroplast. The light reactions take place in the thylakoid membranes and make ATP and NADPH.
The Calvin cycle takes place in the stroma and uses ATP and NADPH to fix carbon dioxide into sugar.
Cellular respiration happens in the mitochondria. Glycolysis happens in the cytoplasm and splits glucose into two pyruvate molecules.
The Krebs cycle happens in the mitochondrial matrix. The electron transport chain on the inner membrane makes most of the ATP.
${'Plants and animals both depend on these processes to move energy through living things. '.repeat(12)}`;

function draftDeck(opts: { badPassage?: boolean; broken?: boolean } = {}) {
  const mc = (id: string, concept: string, extra: object = {}) => ({
    id, concept, type: 'recall', bloom: 'Remember', games: ['lane-runner', 'code-lock'], passage: 'p-light', pretest: true,
    prompt: `Question ${id}?`, answer: `Answer ${id}`, distractors: [{ text: `Wrong ${id} 1`, misconception: 'm', feedback: 'f' }, { text: `Wrong ${id} 2`, misconception: 'm', feedback: 'f' }],
    explanation: 'Because.', ...extra,
  });
  return {
    title: 'Bio',
    topics: [
      { id: 'photo', title: 'Photosynthesis', concepts: [{ id: 'light', name: 'Light reactions' }, { id: 'calvin', name: 'Calvin cycle' }] },
      { id: 'resp', title: 'Respiration', concepts: [{ id: 'glyco', name: 'Glycolysis' }] },
    ],
    passages: [
      { id: 'p-light', lesson: 'Photosynthesis', section: 'Light', text: 'The light reactions take place in the thylakoid membranes and make ATP and NADPH.' },
      { id: 'p-calvin', lesson: 'Photosynthesis', section: 'Calvin', text: opts.badPassage ? 'The Calvin cycle was discovered on the moon.' : 'The Calvin cycle takes place in the stroma and uses ATP and NADPH to fix carbon dioxide into sugar.' },
    ],
    questions: [
      ...['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((x) => mc(`q-${x}`, x < 'e' ? 'light' : 'glyco')),
      mc('q-calvin', 'calvin', { passage: 'p-calvin' }),
      opts.broken ? { id: 'q-broken', concept: 'light', type: 'recall', bloom: 'Remember', games: ['lane-runner'], passage: 'p-light', prompt: 'Broken', answer: 'x', distractors: [], explanation: 'e' } : mc('q-ok', 'light'),
      { id: 'q-sort', concept: 'light', type: 'sort', bloom: 'Understand', games: ['fruit-slice'], passage: 'p-light', prompt: 'Slice every light-reaction product', explanation: 'e',
        items: [{ text: 'ATP', match: true, why: 'w' }, { text: 'NADPH', match: true, why: 'w' }, { text: 'Glucose', match: false, why: 'w' }, { text: 'Pyruvate', match: false, why: 'w' }] },
      { id: 'q-exit', concept: 'calvin', type: 'scenario', bloom: 'Apply', games: ['exit-run', 'lane-runner'], passage: 'p-light', prompt: 'Exit?', answer: 'A',
        distractors: [{ text: 'B', misconception: 'm', feedback: 'f' }, { text: 'C', misconception: 'm', feedback: 'f' }, { text: 'D', misconception: 'm', feedback: 'f' }], explanation: 'e' },
    ],
  };
}

const reply = (deck: object, fenced = false) => {
  const text = fenced ? `Here you go:\n\`\`\`json\n${JSON.stringify(deck)}\n\`\`\`` : JSON.stringify(deck);
  return json({ choices: [{ message: { content: text }, finish_reason: 'stop' }] });
};
const call = (f: typeof fetch) => ({ provider: getProvider('openai'), apiKey: 'k', model: 'm', fetch: f });

describe('deck generation', () => {
  it('makes a valid deck, held-out exit questions, and 10 pretest questions', async () => {
    const { f, calls } = fakeFetch(reply(draftDeck(), true));
    const { deck, unverified } = await generateDeck({ title: 'Biology', notes: NOTES, call: call(f) });
    expect(calls).toHaveLength(1);
    expect('deck' in parseDeck(deck)).toBe(true);
    expect(deck.generated).toBe(true);
    expect(unverified).toEqual([]);
    const exit = deck.questions.find((q) => q.id === 'q-exit')!;
    expect(exit.games).toEqual(['exit-run']);
    expect(deck.questions.filter((q) => q.pretest)).toHaveLength(10);
    expect(deck.rooms).toBeUndefined(); // one room per topic by default
  });

  it('flags questions whose passage is not in the notes', async () => {
    const { f } = fakeFetch(reply(draftDeck({ badPassage: true })));
    const { deck, unverified } = await generateDeck({ title: 'B', notes: NOTES, call: call(f) });
    expect(unverified).toHaveLength(1);
    expect(deck.questions.find((q) => q.id === 'q-calvin')?.flagged).toBe(true);
    // Flagged questions never reach a game.
    const parsed = parseDeck(deck);
    expect('deck' in parsed && parsed.deck.questions.some((q) => q.id === 'q-calvin')).toBe(false);
  });

  it('asks the model to repair errors, then drops what still fails', async () => {
    const { f, calls } = fakeFetch(reply(draftDeck({ broken: true })), reply(draftDeck({ broken: true })));
    const { deck, dropped } = await generateDeck({ title: 'B', notes: NOTES, call: call(f) });
    expect(calls).toHaveLength(2);
    expect(body(calls[1]).messages[1].content).toContain('It has these problems');
    expect(dropped).toBe(1);
    expect(deck.questions.some((q) => q.id === 'q-broken')).toBe(false);
  });

  it('refuses notes that are too short, without calling the provider', async () => {
    const { f, calls } = fakeFetch(reply(draftDeck()));
    await expect(generateDeck({ title: 'B', notes: 'too short', call: call(f) })).rejects.toThrow(/at least/);
    expect(calls).toHaveLength(0);
  });

  it('tidies ids and drops questions that point at nothing', () => {
    const topics = [{ id: 'T 1', title: 'T', concepts: ['Big Idea'] }];
    const ok = { type: 'recall', concept: 'Big Idea', passage: 'P', prompt: 'q', answer: 'a', distractors: ['b', 'c'] };
    const t = tidy({ topics, passages: [{ id: 'P', text: 'x' }], questions: [{ ...ok, id: 'Q!' }, { ...ok, id: 'Q2', passage: 'nope' }] }, 'X', 'my-x');
    expect((t.topics as { id: string; concepts: { id: string }[] }[])[0]).toMatchObject({ id: 't-1', concepts: [{ id: 'big-idea' }] });
    expect((t.questions as { id: string }[]).map((q) => q.id)).toEqual(['q']);
  });

  it('finds quotes despite curly quotes, dashes, spacing and ellipses', () => {
    const notes = 'He said “spacing works” — and   it does.\nThen more text here about memory and forgetting curves.';
    expect(quoteInNotes('He said "spacing works" - and it does.', notes)).toBe(true);
    expect(quoteInNotes('He said "spacing works" … about memory and forgetting curves', notes)).toBe(true);
    expect(quoteInNotes('Something the notes never said at all.', notes)).toBe(false);
  });

  it('pulls JSON out of prose', () => {
    expect(extractJson('Sure! {"a": 1} hope that helps')).toEqual({ a: 1 });
    expect(() => extractJson('no json here')).toThrow();
  });
});

describe('deck links', () => {
  it('round-trips a deck through the URL fragment', async () => {
    const { f } = fakeFetch(reply(draftDeck()));
    const { deck } = await generateDeck({ title: 'B', notes: NOTES, call: call(f) });
    const code = await encodeDeck(deck);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = await decodeDeck(code);
    expect('deck' in back && back.deck.title).toBe('B');
    expect('error' in (await decodeDeck('garbage'))).toBe(true);
  });
});
