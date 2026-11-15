import { describe, expect, it } from 'vitest';
import { createClaudeClient } from '../src/brain/claude';
import { OPENAI_URL, createOpenAiClient } from '../src/brain/openai';
import { FakeLlm, chainLlm, configuredProviders, createLlm, providerOrder } from '../src/brain/llm';
import { SYSTEM_PROMPT } from '../src/brain/prompt';
import type { ChatContext } from '../src/types';

const ctx: ChatContext = {
  profile: {
    userId: 'u_1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  },
  week: {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0, buffer: 2469,
    budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [],
    billsThisWeek: [{ label: 'Rent', amount: 85000, due: '2026-11-12' }], tight: false, shortfall: false,
  },
  day: {
    date: '2026-11-09', spentBeforeToday: 0, spentToday: 1200, allowanceToday: 3200, remainingWeek: 21800,
    daysLeftIncludingToday: 7, overToday: false, overWeek: false,
  },
  goals: [],
  allowedNumbers: ['£230', '£32'],
  recent: [],
};

const KEY = 'test-key-abc123';

interface Seen { url: string; headers: Headers; body: any }

function fakeFetch(respond: (seen: Seen) => Response | Promise<Response>) {
  const calls: Seen[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
    const raw = init?.body ?? (input instanceof Request ? await input.text() : '{}');
    const seen: Seen = { url, headers, body: JSON.parse(String(raw)) };
    calls.push(seen);
    return respond(seen);
  }) as typeof fetch;
  return { fn, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function claudeMessage(text: string, stop_reason = 'end_turn') {
  return {
    id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason, stop_sequence: null,
    content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text }],
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}

const openAiBody = (content: string | null, extra: Record<string, unknown> = {}) =>
  ({ choices: [{ message: { content, ...extra }, finish_reason: 'stop' }] });

describe('claude client', () => {
  it('posts a Messages request with the key, model, effort, fallbacks and the guarded prompt', async () => {
    const { fn, calls } = fakeFetch(() => json(claudeMessage('You have £230 this week.')));
    const llm = createClaudeClient({ apiKey: KEY, model: 'claude-opus-5-5', fetchImpl: fn });
    expect(await llm.reply('how much have I got?', ctx)).toBe('You have £230 this week.');

    const { url, headers, body } = calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(url).not.toContain(KEY);
    expect(headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(body.model).toBe('claude-opus-5-5');
    expect(body.output_config).toEqual({ effort: 'low' });
    expect(body.fallbacks).toBe('default');
    expect(body.thinking).toBeUndefined();
    expect(body.temperature).toBeUndefined();
    expect(body.system.startsWith(SYSTEM_PROMPT)).toBe(true);
    expect(body.system).toContain('"canSpendThisWeek":"£230"');
    expect(body.messages).toEqual([{ role: 'user', content: 'how much have I got?' }]);
  });

  it('classifies from JSON text', async () => {
    const { fn } = fakeFetch(() => json(claudeMessage('{"intent":{"type":"week_status"},"confidence":0.9}')));
    const llm = createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: fn });
    expect(await llm.classify('how is my week', ctx)).toEqual({ intent: { type: 'week_status' }, confidence: 0.9, source: 'llm' });
  });

  it('returns null on a refusal, an API error or a network error', async () => {
    const refusal = fakeFetch(() => json(claudeMessage('', 'refusal')));
    expect(await createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: refusal.fn }).reply('x', ctx)).toBeNull();
    const credit = fakeFetch(() => json({ type: 'error', error: { type: 'invalid_request_error', message: 'credit balance is too low' } }, 400));
    expect(await createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: credit.fn }).reply('x', ctx)).toBeNull();
    expect(credit.calls).toHaveLength(1); // no retries
    const down = fakeFetch(() => { throw new Error('offline'); });
    expect(await createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: down.fn }).reply('x', ctx)).toBeNull();
  });
});

describe('openai client', () => {
  it('posts a chat completion with the key as a bearer header', async () => {
    const { fn, calls } = fakeFetch(() => json(openAiBody('You have £230 this week.')));
    const llm = createOpenAiClient({ apiKey: KEY, model: 'gpt-5-mini', fetchImpl: fn });
    expect(await llm.reply('how much?', ctx)).toBe('You have £230 this week.');
    const { url, headers, body } = calls[0];
    expect(url).toBe(OPENAI_URL);
    expect(headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(body.model).toBe('gpt-5-mini');
    expect(body.reasoning_effort).toBe('low');
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[0].content.startsWith(SYSTEM_PROMPT)).toBe(true);
    expect(body.response_format).toBeUndefined();
  });

  it('asks for a JSON object when classifying, and can leave reasoning_effort out', async () => {
    const { fn, calls } = fakeFetch(() => json(openAiBody('{"intent":{"type":"help"},"confidence":0.8}')));
    const llm = createOpenAiClient({ apiKey: KEY, model: 'm', reasoningEffort: '', fetchImpl: fn });
    expect(await llm.classify('help', ctx)).toMatchObject({ intent: { type: 'help' }, source: 'llm' });
    expect(calls[0].body.response_format).toEqual({ type: 'json_object' });
    expect('reasoning_effort' in calls[0].body).toBe(false);
  });

  it('returns null on non-2xx, refusal, empty content or network failure', async () => {
    for (const r of [
      () => json({ error: { message: 'insufficient_quota' } }, 429),
      () => json(openAiBody(null, { refusal: 'no' })),
      () => json(openAiBody('  ')),
      () => { throw new Error('offline'); },
    ]) {
      const { fn } = fakeFetch(r);
      expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: fn }).reply('x', ctx)).toBeNull();
    }
  });
});

describe('createLlm provider chain', () => {
  it('orders providers from LLM_PROVIDERS and only counts ones with a key', () => {
    // Product branch precedence: OpenAI first by default (prototype default was claude first).
    expect(providerOrder({})).toEqual(['openai', 'claude', 'gemini', 'xai']);
    expect(providerOrder({ LLM_PROVIDERS: 'Claude, openai, bogus, claude' })).toEqual(['claude', 'openai']);
    // LLM_PROVIDERS unset = ONE provider (as at 2bec2e46); only an explicit list chains.
    expect(configuredProviders({ OPENAI_API_KEY: 'k', ANTHROPIC_API_KEY: 'k' })).toEqual(['openai']);
    expect(configuredProviders({ OPENAI_API_KEY: 'k', ANTHROPIC_API_KEY: 'k', LLM_PROVIDERS: 'openai,claude' })).toEqual(['openai', 'claude']);
    expect(configuredProviders({ OPENAI_API_KEY: 'k', ANTHROPIC_API_KEY: 'k', LLM_PROVIDERS: 'claude,openai' })).toEqual(['claude', 'openai']);
    expect(configuredProviders({ OPENAI_API_KEY: 'k', ANTHROPIC_API_KEY: 'k', LLM_PROVIDERS: 'openai' })).toEqual(['openai']);
    expect(createLlm({ ANTHROPIC_API_KEY: ' ', OPENAI_API_KEY: '' })).toBeNull();
  });

  it('uses Claude first and falls through to OpenAI when Claude fails', async () => {
    const { fn, calls } = fakeFetch((s) => s.url.startsWith('https://api.anthropic.com')
      ? json({ type: 'error', error: { type: 'invalid_request_error', message: 'credit balance is too low' } }, 400)
      : json(openAiBody('From OpenAI')));
    const llm = createLlm({ ANTHROPIC_API_KEY: KEY, OPENAI_API_KEY: KEY, LLM_PROVIDERS: 'claude,openai' }, fn);
    expect(await llm?.reply('x', ctx)).toBe('From OpenAI');
    expect(calls.map((c) => new URL(c.url).host)).toEqual(['api.anthropic.com', 'api.openai.com']);
  });

  it('stops at the first provider that answers', async () => {
    const { fn, calls } = fakeFetch(() => json(claudeMessage('From Claude')));
    const llm = createLlm({ ANTHROPIC_API_KEY: KEY, OPENAI_API_KEY: KEY, LLM_PROVIDERS: 'claude,openai', ANTHROPIC_MODEL: 'claude-sonnet-5-5' }, fn);
    expect(await llm?.reply('x', ctx)).toBe('From Claude');
    expect(calls).toHaveLength(1);
    expect(calls[0].body.model).toBe('claude-sonnet-5-5');
  });

  it('chainLlm returns null when every client gives nothing', async () => {
    const a = new FakeLlm();
    const b = new FakeLlm();
    expect(await chainLlm([a, b]).classify('x', ctx)).toBeNull();
    expect(a.classifyCalls).toHaveLength(1);
    expect(b.classifyCalls).toHaveLength(1);
  });
});
