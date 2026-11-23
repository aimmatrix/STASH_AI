// Production readiness (23 Nov 2026): review R3-8 (one retry on 429 / 5xx / no answer, inside the call's own wait, through the gate),
// R3-16 (a call cut off by our timeout is charged once at the estimate) and the failed-or-not signal (brain/modelOutcome.ts).
// Every request is a mocked fetch; no key, no network.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGeminiClient } from '../src/brain/gemini';
import { createLlm } from '../src/brain/llm';
import type { ProviderGate } from '../src/brain/modelQuota';
import { watchModelFailures } from '../src/brain/modelOutcome';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import type { ChatContext, LlmUsage } from '../src/types';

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

const answer = (text: string, finishReason = 'STOP') => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2 } }), { status: 200 });
const status = (s: number) => new Response('{"error":{"message":"busy"}}', { status: s });

function fakeFetch(respond: (n: number, signal: AbortSignal) => Response | Promise<Response>) {
  let n = 0;
  const fn = (async (_url: string | URL | Request, init?: RequestInit) => { n += 1; return respond(n, init?.signal as AbortSignal); }) as typeof fetch;
  return { fn, count: () => n };
}

beforeEach(() => resetOpsCounts());

describe('R3-8: a 429, a 5xx or no answer is sent once more, inside the same wait', () => {
  it('503 then an answer: the person gets the answer; the gate hears one status, the 200', async () => {
    for (const first of [503, 500, 429]) {
      const t = fakeFetch((n) => (n === 1 ? status(first) : answer('Here you go.')));
      const told: number[] = [];
      const out = await createGeminiClient({ apiKey: 'k', model: 'gemini-3.1-flash-lite', fetchImpl: t.fn, retryDelayMs: 0, onStatus: (s) => told.push(s) }).reply('hi', ctx);
      expect(out).toBe('Here you go.');
      expect(t.count()).toBe(2);
      expect(told).toEqual([200]);
    }
    expect(opsCounts().modelRetriesTransient).toBe(3);
  });

  it('a network failure then an answer: the answer', async () => {
    const t = fakeFetch((n) => { if (n === 1) throw new Error('ECONNRESET'); return answer('ok'); });
    expect(await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, retryDelayMs: 0 }).reply('hi', ctx)).toBe('ok');
    expect(t.count()).toBe(2);
  });

  it('twice busy: null after exactly two requests, the last status told once', async () => {
    const t = fakeFetch(() => status(503));
    const told: number[] = [];
    expect(await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, retryDelayMs: 0, onStatus: (s) => told.push(s) }).reply('hi', ctx)).toBeNull();
    expect(t.count()).toBe(2);
    expect(told).toEqual([503]);
  });

  it('a 401, 403 or an answer the model refused is never retried', async () => {
    for (const s of [401, 403]) {
      const t = fakeFetch(() => status(s));
      expect(await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, retryDelayMs: 0 }).reply('hi', ctx)).toBeNull();
      expect(t.count()).toBe(1);
    }
    const blocked = fakeFetch(() => answer('half', 'SAFETY'));
    expect(await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: blocked.fn, retryDelayMs: 0 }).reply('hi', ctx)).toBeNull();
    expect(blocked.count()).toBe(1);
  });

  it('the retry passes the gate: refused (paused, day used up) means no second request', async () => {
    const t = fakeFetch(() => status(503));
    const told: number[] = [];
    const llm = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, retryDelayMs: 0, allowRetry: () => false, onStatus: (s) => told.push(s) });
    expect(await llm.reply('hi', ctx)).toBeNull();
    expect(t.count()).toBe(1);
    expect(told).toEqual([503]);
  });

  it('through createLlm and a gate: allow is asked for the first request and for the retry, the usage of the answer is counted', async () => {
    const t = fakeFetch((n) => (n === 1 ? status(429) : answer('fine')));
    let allows = 0;
    const statuses: number[] = [];
    const usage: LlmUsage[] = [];
    const gate: ProviderGate = { allow: () => { allows += 1; return true; }, status: (_p, s) => statuses.push(s), usage: (_p, u) => usage.push(u) };
    const llm = createLlm({ GEMINI_API_KEY: 'k', LLM_PROVIDERS: 'gemini' }, t.fn, () => {}, gate);
    // createLlm builds the default pause; the request still answers well inside the 8 s wait.
    expect(await llm!.reply('hi', ctx)).toBe('fine');
    expect(allows).toBe(2);
    expect(statuses).toEqual([200]);
    expect(usage).toHaveLength(1);
    expect(usage[0].estimated).toBeUndefined();
  });

  it('never retries after our own timeout: one request, null, quickly', async () => {
    const t = fakeFetch((_n, signal) => new Promise<Response>((_r, reject) => { signal.addEventListener('abort', () => reject(new Error('aborted'))); }));
    const started = Date.now();
    expect(await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, timeoutMs: 40, retryDelayMs: 0 }).reply('hi', ctx)).toBeNull();
    await new Promise((r) => setTimeout(r, 60));
    expect(t.count()).toBe(1);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('a busy answer that leaves no time: the retry is cut off by the same wait, never a second full wait', async () => {
    const t = fakeFetch((n, signal) => (n === 1 ? status(503) : new Promise<Response>((_r, reject) => { signal.addEventListener('abort', () => reject(new Error('aborted'))); })));
    const started = Date.now();
    expect(await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, timeoutMs: 60, retryDelayMs: 0 }).reply('hi', ctx)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
    expect(t.count()).toBe(2);
  });
});

describe('R3-16: a call cut off by our timeout is charged once, at the estimate', () => {
  it('one estimated usage for the abandoned request; none when nothing was out', async () => {
    const t = fakeFetch((_n, signal) => new Promise<Response>((_r, reject) => { signal.addEventListener('abort', () => reject(new Error('aborted'))); }));
    const usage: LlmUsage[] = [];
    expect(await createGeminiClient({ apiKey: 'k', model: 'gemini-3.1-flash-lite', fetchImpl: t.fn, timeoutMs: 30, onUsage: (u) => usage.push(u) }).reply('hello there', ctx)).toBeNull();
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ kind: 'reply', model: 'gemini-3.1-flash-lite', estimated: true, output: 300 });
    expect(usage[0].input).toBeGreaterThan(0);

    // An answer that came back (even an unusable one) is charged from its own usage block, never twice.
    const answered: LlmUsage[] = [];
    const ok = fakeFetch(() => answer('x', 'MAX_TOKENS'));
    await createGeminiClient({ apiKey: 'k', model: 'gemini-3.1-flash-lite', fetchImpl: ok.fn, onUsage: (u) => answered.push(u) }).reply('hi', ctx);
    expect(answered).toHaveLength(1);
    expect(answered[0].estimated).toBeUndefined();
  });
});

describe('the failed-or-not signal (brain/modelOutcome.ts watchModelFailures)', () => {
  it('a provider in trouble is a failure; an answer the model gave but we could not use is not', async () => {
    const down = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch(() => status(503)).fn, retryDelayMs: 0 });
    const r1 = await watchModelFailures(() => down.reply('hi', ctx));
    expect(r1.value).toBeNull();
    expect(r1.failed).toBeGreaterThan(0);

    const cut = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch(() => answer('half', 'MAX_TOKENS')).fn });
    const r2 = await watchModelFailures(() => cut.reply('hi', ctx));
    expect(r2).toEqual({ value: null, failed: 0 });

    const fine = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch(() => answer('yes')).fn });
    expect(await watchModelFailures(() => fine.reply('hi', ctx))).toEqual({ value: 'yes', failed: 0 });
  });

  it('two turns at once never see each other\'s failures', async () => {
    const down = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch(() => status(500)).fn, retryDelayMs: 5 });
    const fine = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch(async () => { await new Promise((r) => setTimeout(r, 20)); return answer('ok'); }).fn });
    const [a, b] = await Promise.all([watchModelFailures(() => down.reply('a', ctx)), watchModelFailures(() => fine.reply('b', ctx))]);
    expect(a.failed).toBeGreaterThan(0);
    expect(b).toEqual({ value: 'ok', failed: 0 });
  });
});
