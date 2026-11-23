// Phase 0 merge: the three providers (Gemini, OpenAI, Claude) are selectable, and every one
// sends the SAME system prompt text, built once in brain/prompt.ts. Mocked transports only.
import { describe, expect, it } from 'vitest';
import { BANNED_WORDS } from '../src/copy/format';
import { createClaudeClient } from '../src/brain/claude';
import { createGeminiClient } from '../src/brain/gemini';
import { DEFAULT_OPENAI_MODEL, createOpenAiClient } from '../src/brain/openai';
import { FakeLlm, chainLlm, configuredProviders, createLlm } from '../src/brain/llm';
import * as gemini from '../src/brain/gemini';
import {
  CATEGORISE_PROMPT, CLASSIFY_PROMPT, SYSTEM_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt,
} from '../src/brain/prompt';
import type { CategoriseItem, ChatContext } from '../src/types';

const ctx: ChatContext = {
  profile: {
    userId: 'u_1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  },
  week: {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0, buffer: 2469,
    budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [],
    billsThisWeek: [], tight: false, shortfall: false,
  },
  day: {
    date: '2026-11-09', spentBeforeToday: 0, spentToday: 1200, allowanceToday: 3200, remainingWeek: 21800,
    daysLeftIncludingToday: 7, overToday: false, overWeek: false,
  },
  goals: [],
  allowedNumbers: ['£230'],
  recent: [],
};

const KEY = 'k-test';
const items: CategoriseItem[] = [{ key: 'tesco', example: 'TESCO STORES 1', direction: 'out', country: 'GB' }];
const itemsJson = '{"items":[{"key":"tesco","category":"Food","kind":"merchant","confidence":0.9}]}';
const intentJson = '{"intent":{"type":"help"},"confidence":0.8}';

interface Seen { url: string; body: any; headers: Headers }
type Reply = { claude: string; openai: string; gemini: string };

/** One mocked transport that answers like whichever API the URL belongs to, and records what was sent. */
function transport(text: Reply | ((url: string) => Response)) {
  const calls: Seen[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
    const raw = init?.body ?? (input instanceof Request ? await input.text() : '{}');
    calls.push({ url, headers, body: JSON.parse(String(raw)) });
    if (typeof text === 'function') return text(url);
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.includes('anthropic')) {
      return ok({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text: text.claude }], usage: { input_tokens: 1, output_tokens: 1 } });
    }
    if (url.includes('openai')) return ok({ choices: [{ message: { content: text.openai }, finish_reason: 'stop' }] });
    return ok({ candidates: [{ content: { parts: [{ text: text.gemini }] } }] });
  }) as typeof fetch;
  return { fn, calls };
}

const systemOf = (s: Seen): string =>
  s.url.includes('anthropic') ? s.body.system : s.url.includes('openai') ? s.body.messages[0].content : s.body.systemInstruction.parts[0].text;

const hostOf = (s: Seen) => new URL(s.url).host;

describe('shared prompt across providers', () => {
  const same = (t: Reply) => transport(t);

  it('Gemini, OpenAI and Claude send byte-identical reply system prompts', async () => {
    const t = same({ claude: 'a', openai: 'a', gemini: 'a' });
    await createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: t.fn }).reply('hi', ctx);
    await createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: t.fn }).reply('hi', ctx);
    await createGeminiClient({ apiKey: KEY, model: 'g', fetchImpl: t.fn }).reply('hi', ctx);
    expect(t.calls.map(hostOf)).toEqual(['api.anthropic.com', 'api.openai.com', 'generativelanguage.googleapis.com']);
    const prompts = t.calls.map(systemOf);
    expect(new Set(prompts).size).toBe(1);
    expect(prompts[0]).toBe(buildReplySystemPrompt(ctx));
  });

  it('every provider sends the product wording: WhatsApp or iMessage, £ or ₦, and the banned-words suffix', async () => {
    const t = same({ claude: 'a', openai: 'a', gemini: 'a' });
    await createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: t.fn }).reply('hi', ctx);
    await createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: t.fn }).reply('hi', ctx);
    await createGeminiClient({ apiKey: KEY, model: 'g', fetchImpl: t.fn }).reply('hi', ctx);
    expect(SYSTEM_PROMPT).toContain('WhatsApp or iMessage');
    expect(SYSTEM_PROMPT).toContain('(£ or ₦)');
    for (const s of t.calls) {
      const p = systemOf(s);
      expect(p.startsWith(SYSTEM_PROMPT)).toBe(true);
      expect(p).toContain(`Never use these words: ${BANNED_WORDS.join(', ')}.`);
      expect(p).toContain('CONTEXT:');
    }
  });

  it('every provider sends the same classify prompt and the same categorise prompt', async () => {
    const t = same({ claude: intentJson, openai: intentJson, gemini: intentJson });
    for (const c of [
      createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: t.fn }),
      createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: t.fn }),
      createGeminiClient({ apiKey: KEY, model: 'g', fetchImpl: t.fn }),
    ]) expect(await c.classify('help', ctx)).toMatchObject({ intent: { type: 'help' }, source: 'llm' });
    expect(new Set(t.calls.map(systemOf))).toEqual(new Set([buildClassifySystemPrompt(ctx)]));
    expect(buildClassifySystemPrompt(ctx).startsWith(CLASSIFY_PROMPT)).toBe(true);

    const u = same({ claude: itemsJson, openai: itemsJson, gemini: itemsJson });
    const expected = [{ key: 'tesco', category: 'Food', kind: 'merchant', confidence: 0.9 }];
    for (const c of [
      createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: u.fn }),
      createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: u.fn }),
      createGeminiClient({ apiKey: KEY, model: 'g', fetchImpl: u.fn }),
    ]) expect(await c.categorise?.(items)).toEqual(expected);
    expect(u.calls.map(systemOf)).toEqual([CATEGORISE_PROMPT, CATEGORISE_PROMPT, CATEGORISE_PROMPT]);
  });

  it('createLlm built from each single key sends that same prompt through its own provider', async () => {
    const prompts: string[] = [];
    const hosts: string[] = [];
    for (const env of [{ ANTHROPIC_API_KEY: KEY }, { OPENAI_API_KEY: KEY }, { GEMINI_API_KEY: KEY }]) {
      const t = same({ claude: 'a', openai: 'a', gemini: 'a' });
      expect(await createLlm(env, t.fn)?.reply('hi', ctx)).toBe('a');
      prompts.push(systemOf(t.calls[0]));
      hosts.push(hostOf(t.calls[0]));
    }
    expect(hosts).toEqual(['api.anthropic.com', 'api.openai.com', 'generativelanguage.googleapis.com']);
    expect(new Set(prompts)).toEqual(new Set([buildReplySystemPrompt(ctx)]));
  });

  it('gemini.ts still re-exports the shared prompt pieces (old import path)', () => {
    expect(gemini.SYSTEM_PROMPT).toBe(SYSTEM_PROMPT);
    expect(gemini.CLASSIFY_PROMPT).toBe(CLASSIFY_PROMPT);
    expect(gemini.CATEGORISE_PROMPT).toBe(CATEGORISE_PROMPT);
    expect(gemini.buildReplySystemPrompt).toBe(buildReplySystemPrompt);
  });
});

describe('provider selection', () => {
  it('a lone key picks its own provider, exactly as before the merge', async () => {
    for (const [env, host] of [
      [{ OPENAI_API_KEY: KEY }, 'api.openai.com'],
      [{ GEMINI_API_KEY: KEY }, 'generativelanguage.googleapis.com'],
      [{ ANTHROPIC_API_KEY: KEY }, 'api.anthropic.com'],
    ] as const) {
      const t = transport({ claude: 'x', openai: 'x', gemini: 'x' });
      await createLlm(env, t.fn)?.reply('hi', ctx);
      expect(t.calls.map(hostOf)).toEqual([host]);
    }
    expect(createLlm({})).toBeNull();
  });

  it('with LLM_PROVIDERS unset the first of openai, claude, gemini that has a key answers alone, as on the product branch', async () => {
    const t = transport({ claude: 'C', openai: 'O', gemini: 'G' });
    const env = { OPENAI_API_KEY: KEY, GEMINI_API_KEY: KEY };
    expect(configuredProviders(env)).toEqual(['openai']);
    expect(await createLlm(env, t.fn)?.reply('hi', ctx)).toBe('O');
    expect(t.calls.map(hostOf)).toEqual(['api.openai.com']);
    expect(t.calls[0].body.model).toBe(DEFAULT_OPENAI_MODEL);
    expect(DEFAULT_OPENAI_MODEL).toBe('gpt-4o-mini');
  });

  it('an explicit LLM_PROVIDERS list falls OpenAI -> Claude -> Gemini, and can reorder or narrow it', async () => {
    const all = { OPENAI_API_KEY: KEY, ANTHROPIC_API_KEY: KEY, GEMINI_API_KEY: KEY };
    const down = () => new Response('{}', { status: 500 });
    const chain = transport(down);
    expect(await createLlm({ ...all, LLM_PROVIDERS: 'openai,claude,gemini' }, chain.fn)?.reply('hi', ctx)).toBeNull();
    // Production readiness (R3-8): Gemini sends a 5xx once more inside its own wait, so it is called twice; the others once.
    expect(chain.calls.map(hostOf)).toEqual(['api.openai.com', 'api.anthropic.com', 'generativelanguage.googleapis.com', 'generativelanguage.googleapis.com']);

    const first = transport({ claude: 'C', openai: 'O', gemini: 'G' });
    expect(await createLlm({ ...all, LLM_PROVIDERS: 'gemini,claude' }, first.fn)?.reply('hi', ctx)).toBe('G');
    expect(first.calls.map(hostOf)).toEqual(['generativelanguage.googleapis.com']);

    const only = transport(down);
    await createLlm({ ...all, LLM_PROVIDERS: 'claude' }, only.fn)?.reply('hi', ctx);
    expect(only.calls.map(hostOf)).toEqual(['api.anthropic.com']);
  });

  it('categorise follows the same chain and is offered only when a provider has it', async () => {
    const calls: string[] = [];
    const t = transport((url) => {
      calls.push(new URL(url).host);
      return url.includes('openai') ? new Response('{}', { status: 500 })
        : new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text: itemsJson }], usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const llm = createLlm({ OPENAI_API_KEY: KEY, ANTHROPIC_API_KEY: KEY, LLM_PROVIDERS: 'openai,claude' }, t.fn);
    expect(await llm?.categorise?.(items)).toEqual([{ key: 'tesco', category: 'Food', kind: 'merchant', confidence: 0.9 }]);
    expect(calls).toEqual(['api.openai.com', 'api.anthropic.com']);
    expect(await llm?.categorise?.([])).toEqual([]);

    expect(chainLlm([new FakeLlm(), new FakeLlm()]).categorise).toBeUndefined();
  });
});

describe('claude categorise', () => {
  it('budgets tokens for the batch and returns null on failure', async () => {
    const ok = transport({ claude: itemsJson, openai: '', gemini: '' });
    const llm = createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: ok.fn });
    expect(await llm.categorise?.(items)).toHaveLength(1);
    expect(ok.calls[0].body.max_tokens).toBe(2000 + 60 * items.length);
    expect(ok.calls[0].body.messages).toEqual([{ role: 'user', content: JSON.stringify({ items }) }]);
    const bad = transport({ claude: 'not json', openai: '', gemini: '' });
    expect(await createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: bad.fn }).categorise?.(items)).toBeNull();
    const down = transport(() => new Response('{}', { status: 529 }));
    expect(await createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: down.fn }).categorise?.(items)).toBeNull();
  });
});

describe('openai chat vs reasoning models', () => {
  it('a chat model keeps temperature and gets no reasoning_effort; a reasoning model is the other way round', async () => {
    const chat = transport({ claude: '', openai: 'ok', gemini: '' });
    await createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: chat.fn }).reply('hi', ctx);
    expect(chat.calls[0].body.temperature).toBe(0.3);
    expect(chat.calls[0].body.max_completion_tokens).toBe(300);
    expect('reasoning_effort' in chat.calls[0].body).toBe(false);

    const think = transport({ claude: '', openai: 'ok', gemini: '' });
    await createOpenAiClient({ apiKey: KEY, model: 'gpt-5-mini', fetchImpl: think.fn }).reply('hi', ctx);
    expect('temperature' in think.calls[0].body).toBe(false);
    expect(think.calls[0].body.reasoning_effort).toBe('low');
    expect(think.calls[0].body.max_completion_tokens).toBeGreaterThan(1000);
  });

  it('a cut-off (finish_reason length) or refused answer gives null', async () => {
    for (const choice of [{ message: { content: 'half an ans' }, finish_reason: 'length' }, { message: { content: null, refusal: 'no' }, finish_reason: 'stop' }]) {
      const t = transport(() => new Response(JSON.stringify({ choices: [choice] }), { status: 200 }));
      expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: t.fn }).reply('hi', ctx)).toBeNull();
    }
  });
});

describe('live-setup safety: unset LLM_PROVIDERS behaves like 2bec2e46', () => {
  const down = () => new Response('{}', { status: 500 });

  it('OpenAI + Gemini keys, LLM_PROVIDERS unset, OpenAI 500: only OpenAI is called and the answer is null', async () => {
    const t = transport(down);
    const llm = createLlm({ OPENAI_API_KEY: KEY, GEMINI_API_KEY: KEY }, t.fn);
    expect(await llm?.reply('hi', ctx)).toBeNull();
    expect(await llm?.classify('hi', ctx)).toBeNull();
    expect(await llm?.categorise?.(items)).toBeNull();
    expect(t.calls.map(hostOf)).toEqual(['api.openai.com', 'api.openai.com', 'api.openai.com']);
  });

  it('all three keys, LLM_PROVIDERS unset, OpenAI 500: still only OpenAI', async () => {
    const t = transport(down);
    await createLlm({ OPENAI_API_KEY: KEY, ANTHROPIC_API_KEY: KEY, GEMINI_API_KEY: KEY }, t.fn)?.reply('hi', ctx);
    expect(t.calls.map(hostOf)).toEqual(['api.openai.com']);
  });

  it('without an OpenAI key the order is Claude, then Gemini: one provider, no chain', async () => {
    const t = transport(down);
    await createLlm({ ANTHROPIC_API_KEY: KEY, GEMINI_API_KEY: KEY }, t.fn)?.reply('hi', ctx);
    expect(t.calls.map(hostOf)).toEqual(['api.anthropic.com']);
  });

  it('LLM_PROVIDERS=openai,gemini turns fallback on: the same OpenAI failure falls through to Gemini', async () => {
    const t = transport((url) => url.includes('openai')
      ? down()
      : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'From Gemini' }] } }] }), { status: 200 }));
    const llm = createLlm({ OPENAI_API_KEY: KEY, GEMINI_API_KEY: KEY, LLM_PROVIDERS: 'openai,gemini' }, t.fn);
    expect(await llm?.reply('hi', ctx)).toBe('From Gemini');
    expect(t.calls.map(hostOf)).toEqual(['api.openai.com', 'generativelanguage.googleapis.com']);
  });
});

describe('LLM_PROVIDERS with no valid names', () => {
  it.each(['nope', 'openai;gemini', ',,', '   x  '])('%j warns once and behaves as if unset', (bad) => {
    const warnings: string[] = [];
    const t = transport({ claude: 'C', openai: 'O', gemini: 'G' });
    const llm = createLlm({ OPENAI_API_KEY: KEY, GEMINI_API_KEY: KEY, LLM_PROVIDERS: bad }, t.fn, (m) => warnings.push(m));
    expect(llm).not.toBeNull();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('LLM_PROVIDERS');
    expect(warnings[0]).toContain(bad.trim());
    expect(warnings[0]).not.toContain(KEY);
    expect(warnings[0]).not.toContain('\n');
    expect(configuredProviders({ OPENAI_API_KEY: KEY, GEMINI_API_KEY: KEY, LLM_PROVIDERS: bad })).toEqual(['openai']);
  });

  it('a valid list, or no list, does not warn', () => {
    const warnings: string[] = [];
    createLlm({ OPENAI_API_KEY: KEY, LLM_PROVIDERS: 'openai' }, undefined, (m) => warnings.push(m));
    createLlm({ OPENAI_API_KEY: KEY }, undefined, (m) => warnings.push(m));
    createLlm({ OPENAI_API_KEY: KEY, LLM_PROVIDERS: '' }, undefined, (m) => warnings.push(m));
    expect(warnings).toEqual([]);
  });
});

describe('chainLlm survives a provider that throws', () => {
  const boom = new FakeLlm({ classify: () => { throw new Error('boom'); }, reply: () => { throw new Error('boom'); } });
  const throwingCategorise = { ...boom, classify: boom.classify.bind(boom), reply: boom.reply.bind(boom), categorise: async () => { throw new Error('boom'); } };
  const good = {
    classify: async () => ({ intent: { type: 'help' as const }, confidence: 0.9, source: 'llm' as const }),
    reply: async () => 'works',
    categorise: async () => [{ key: 'tesco', category: 'Food' as const, kind: 'merchant' as const, confidence: 0.9 }],
  };

  it('falls through on a throw for reply, classify and categorise', async () => {
    const chain = chainLlm([throwingCategorise, good]);
    expect(await chain.reply('x', ctx)).toBe('works');
    expect(await chain.classify('x', ctx)).toMatchObject({ intent: { type: 'help' } });
    expect(await chain.categorise?.(items)).toHaveLength(1);
  });

  it('returns null when every provider throws', async () => {
    const chain = chainLlm([throwingCategorise, throwingCategorise]);
    expect(await chain.reply('x', ctx)).toBeNull();
    expect(await chain.classify('x', ctx)).toBeNull();
    expect(await chain.categorise?.(items)).toBeNull();
  });
});

describe('OPENAI_REASONING_EFFORT', () => {
  const seen = async (model: string, env: Record<string, string>) => {
    const t = transport({ claude: '', openai: 'ok', gemini: '' });
    await createLlm({ OPENAI_API_KEY: KEY, OPENAI_MODEL: model, ...env }, t.fn)?.reply('hi', ctx);
    return t.calls[0].body;
  };

  it('is ignored for a chat model: no reasoning_effort, temperature kept', async () => {
    const body = await seen('gpt-4o-mini', { OPENAI_REASONING_EFFORT: 'low' });
    expect('reasoning_effort' in body).toBe(false);
    expect(body.temperature).toBe(0.3);
  });

  it('only the API values minimal, low, medium, high are sent; anything else falls back to low', async () => {
    expect((await seen('gpt-5-mini', { OPENAI_REASONING_EFFORT: 'bogus' })).reasoning_effort).toBe('low');
    expect((await seen('gpt-5-mini', { OPENAI_REASONING_EFFORT: 'xhigh' })).reasoning_effort).toBe('low');
    expect((await seen('gpt-5-mini', { OPENAI_REASONING_EFFORT: ' High ' })).reasoning_effort).toBe('high');
    expect((await seen('gpt-5-mini', { OPENAI_REASONING_EFFORT: 'minimal' })).reasoning_effort).toBe('minimal');
    expect('reasoning_effort' in (await seen('gpt-5-mini', { OPENAI_REASONING_EFFORT: '' }))).toBe(false);
  });
});


describe('Grok fallback', () => {
  it('uses only xAI credentials at the xAI endpoint after OpenAI fails', async () => {
    const calls: {url: string; auth: string | null; body: any}[] = [];
    const fetchImpl = (async (input: any, init: any) => {
      calls.push({url: String(input), auth: new Headers(init.headers).get('authorization'), body: JSON.parse(init.body)});
      return String(input).includes('api.openai.com')
        ? new Response('{}', {status: 503})
        : new Response(JSON.stringify({choices:[{message:{content:'Grok fallback answer'},finish_reason:'stop'}]}), {status:200});
    }) as typeof fetch;
    const env = {OPENAI_API_KEY:'openai-test',XAI_API_KEY:'xai-test',LLM_PROVIDERS:'openai,xai'};
    expect(configuredProviders(env)).toEqual(['openai','xai']);
    expect(await createLlm(env, fetchImpl)!.reply('hello',ctx)).toBe('Grok fallback answer');
    expect(calls.map(c=>c.url)).toEqual(['https://api.openai.com/v1/chat/completions','https://api.x.ai/v1/chat/completions']);
    expect(calls.map(c=>c.auth)).toEqual(['Bearer openai-test','Bearer xai-test']);
    expect(calls[1].body.model).toBe('grok-4.20-0309-non-reasoning');
    expect(calls[1].body.messages[0].content).toBe(buildReplySystemPrompt(ctx));
  });
  it('keeps existing default priority and media gating', () => {
    expect(configuredProviders({OPENAI_API_KEY:'a',XAI_API_KEY:'b'})).toEqual(['openai']);
    const llm=createLlm({XAI_API_KEY:'b',LLM_PROVIDERS:'xai'})!;
    expect(llm.vision).toBeUndefined();
    expect(llm.structured).toBeTypeOf('function');
  });
});
