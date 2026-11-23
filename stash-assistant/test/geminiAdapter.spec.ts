// Gemini move (19 Nov 2026): the adapter's model-dependent settings, the 400 safety net, the answer reading rules, store:false on every
// request and the per-kind models. Every request is a mocked fetch; no key, no network.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_MODEL, PLAIN_RETRY_EXTRA_TOKENS, createGeminiClient, geminiAnswerText, geminiTemperatureFor, geminiThinkingFor,
} from '../src/brain/gemini';
import { createLlm } from '../src/brain/llm';
import type { ProviderGate } from '../src/brain/modelQuota';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import type { ChatContext, VisionImage } from '../src/types';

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

const JPEG: VisionImage = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), contentType: 'image/jpeg' };

const answer = (text: string, extra: Record<string, unknown> = { finishReason: 'STOP' }) => ({ candidates: [{ content: { parts: [{ text }] }, ...extra }] });
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const bad = (status = 400) => new Response('{"error":{"message":"Request contains an invalid argument."}}', { status });

interface Seen { url: string; body: any; signal: AbortSignal }
function fakeFetch(respond: (seen: Seen, n: number) => Response | Promise<Response>) {
  const calls: Seen[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    const seen: Seen = { url: String(url), body: JSON.parse(String(init?.body ?? '{}')), signal: init?.signal as AbortSignal };
    calls.push(seen);
    return respond(seen, calls.length);
  }) as typeof fetch;
  return { fn, calls };
}

beforeEach(() => resetOpsCounts());

describe('geminiThinkingFor: one setting per model id, never both fields', () => {
  const cases: [string, unknown][] = [
    ['gemini-2.5-flash', { thinkingBudget: 0 }],
    ['gemini-2.5-flash-lite', { thinkingBudget: 0 }],
    ['models/Gemini-2.5-Flash', { thinkingBudget: 0 }],
    ['gemini-2.5', { thinkingBudget: 0 }],
    ['gemini-3.1-flash-lite', { thinkingLevel: 'minimal' }],
    ['gemini-3.5-flash-lite', { thinkingLevel: 'minimal' }],
    ['gemini-3.6-flash', { thinkingLevel: 'minimal' }],
    ['gemini-3.8-flash', { thinkingLevel: 'low' }],
    ['gemini-flash-latest', { thinkingLevel: 'minimal' }],
    ['gemini-flash-lite-latest', { thinkingLevel: 'minimal' }],
    ['gemini-4.0-flash', { thinkingLevel: 'minimal' }],
    ['gemini-2.50-flash', { thinkingLevel: 'minimal' }],
    ['something-else', { thinkingLevel: 'minimal' }],
  ];
  it.each(cases)('%s', (model, want) => {
    const got = geminiThinkingFor(model);
    expect(got).toEqual(want);
    expect(got && 'thinkingBudget' in got && 'thinkingLevel' in got).toBe(false);
  });

  it('GEMINI_THINKING overrides: off, none, a level; anything else is the automatic choice', () => {
    expect(geminiThinkingFor('gemini-3.5-flash-lite', 'off')).toEqual({ thinkingBudget: 0 });
    expect(geminiThinkingFor('gemini-2.5-flash', 'none')).toBeNull();
    expect(geminiThinkingFor('gemini-2.5-flash', ' LOW ')).toEqual({ thinkingLevel: 'low' });
    for (const l of ['minimal', 'low', 'medium', 'high']) expect(geminiThinkingFor('gemini-3.8-flash', l)).toEqual({ thinkingLevel: l });
    for (const v of [undefined, '', 'max', '0', 'true']) expect(geminiThinkingFor('gemini-3.8-flash', v)).toEqual({ thinkingLevel: 'low' });
  });

  it('temperature 0.3 only for 2.5.x and 3.1.x', () => {
    expect(geminiTemperatureFor('gemini-2.5-flash')).toBe(0.3);
    expect(geminiTemperatureFor('gemini-3.1-flash-lite')).toBe(0.3);
    for (const m of ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.10-flash']) {
      expect(geminiTemperatureFor(m), m).toBeUndefined();
    }
  });
});

describe('gemini request body by model', () => {
  it('the default model is gemini-3.1-flash-lite: thinkingLevel minimal, temperature 0.3, store false', async () => {
    expect(DEFAULT_MODEL).toBe('gemini-3.1-flash-lite');
    const t = fakeFetch(() => ok(answer('hi')));
    await createGeminiClient({ apiKey: 'k', model: DEFAULT_MODEL, fetchImpl: t.fn }).reply('x', ctx);
    expect(t.calls[0].body.generationConfig).toEqual({ temperature: 0.3, maxOutputTokens: 300, thinkingConfig: { thinkingLevel: 'minimal' } });
    expect(t.calls[0].body.store).toBe(false);
  });

  it('gemini-2.5-flash: thinkingBudget 0 and temperature 0.3', async () => {
    const t = fakeFetch(() => ok(answer('hi')));
    await createGeminiClient({ apiKey: 'k', model: 'gemini-2.5-flash', fetchImpl: t.fn }).reply('x', ctx);
    expect(t.calls[0].body.generationConfig).toEqual({ temperature: 0.3, maxOutputTokens: 300, thinkingConfig: { thinkingBudget: 0 } });
  });

  it('gemini-3.5-flash-lite: thinkingLevel minimal and no temperature; 3.8: low', async () => {
    const t = fakeFetch(() => ok(answer('{"a":1}')));
    await createGeminiClient({ apiKey: 'k', model: 'gemini-3.5-flash-lite', fetchImpl: t.fn }).structured!('S', 'u');
    expect(t.calls[0].body.generationConfig).toEqual({ maxOutputTokens: 1200, thinkingConfig: { thinkingLevel: 'minimal' }, responseMimeType: 'application/json' });
    await createGeminiClient({ apiKey: 'k', model: 'gemini-3.8-flash', fetchImpl: t.fn }).reply('x', ctx);
    expect(t.calls[1].body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    expect('temperature' in t.calls[1].body.generationConfig).toBe(false);
  });

  it('thinking "none" sends no thinkingConfig at all', async () => {
    const t = fakeFetch(() => ok(answer('hi')));
    await createGeminiClient({ apiKey: 'k', model: 'gemini-3.6-flash', thinking: 'none', fetchImpl: t.fn }).reply('x', ctx);
    expect('thinkingConfig' in t.calls[0].body.generationConfig).toBe(false);
  });

  it('store false on every kind of call: classify, reply, categorise, structured, vision', async () => {
    const t = fakeFetch(() => ok(answer('{"intent":{"type":"help"},"confidence":0.9}')));
    const llm = createGeminiClient({ apiKey: 'k', model: 'gemini-3.1-flash-lite', fetchImpl: t.fn });
    await llm.classify('x', ctx);
    await llm.reply('x', ctx);
    await llm.categorise!([{ key: 'tesco', example: 'TESCO', direction: 'out', country: 'GB' }]);
    await llm.structured!('S', 'u');
    await llm.vision!([JPEG], 'S');
    expect(t.calls).toHaveLength(5);
    for (const c of t.calls) expect(c.body.store).toBe(false);
  });
});

describe('gemini safety net: a 400 is retried once, plain', () => {
  it('400 then 200: the answer is used, the retry has no thinkingConfig or temperature and 1024 more tokens; only 200 is told', async () => {
    const t = fakeFetch((_s, n) => (n === 1 ? bad() : ok(answer('fine'))));
    const statuses: number[] = [];
    const llm = createGeminiClient({ apiKey: 'k', model: 'gemini-3.1-flash-lite', fetchImpl: t.fn, onStatus: (s) => statuses.push(s) });
    expect(await llm.reply('x', ctx)).toBe('fine');
    expect(t.calls).toHaveLength(2);
    expect(t.calls[0].body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
    expect(t.calls[1].body.generationConfig).toEqual({ maxOutputTokens: 300 + PLAIN_RETRY_EXTRA_TOKENS });
    expect(t.calls[1].body.store).toBe(false);
    expect(statuses).toEqual([200]);
    expect(opsCounts().modelRetries).toBe(1);
    // Remembered for this model on this client: the next call is sent plain at once, one request.
    expect(await llm.reply('y', ctx)).toBe('fine');
    expect(t.calls).toHaveLength(3);
    expect(t.calls[2].body.generationConfig).toEqual({ maxOutputTokens: 300 + PLAIN_RETRY_EXTRA_TOKENS });
  });

  it('remembered per model: another model on the same client still gets its settings', async () => {
    const t = fakeFetch((s) => (s.url.includes('gemini-3.5') && s.body.generationConfig.thinkingConfig ? bad() : ok(answer('ok'))));
    const llm = createGeminiClient({ apiKey: 'k', model: 'gemini-3.1-flash-lite', replyModel: 'gemini-3.5-flash-lite', fetchImpl: t.fn });
    await llm.reply('x', ctx);
    await llm.structured!('S', 'u');
    const last = t.calls[t.calls.length - 1];
    expect(last.url).toContain('gemini-3.1-flash-lite');
    expect(last.body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
  });

  it('400 then 400: null, the 400 is told once, nothing remembered', async () => {
    const t = fakeFetch(() => bad());
    const statuses: number[] = [];
    const llm = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, onStatus: (s) => statuses.push(s) });
    expect(await llm.reply('x', ctx)).toBeNull();
    expect(t.calls).toHaveLength(2);
    expect(statuses).toEqual([400]);
    await llm.reply('y', ctx);
    expect(t.calls).toHaveLength(4); // still tries the full settings first
  });

  // Production readiness (R3-8) changed this: a 429 or a 5xx is now sent once more (prodReadyGemini.spec.ts); a 403 still never is.
  it('the plain safety net is for a 400 only; a 403 is never retried, a 429 or 500 once (not plain)', async () => {
    const t403 = fakeFetch(() => bad(403));
    expect(await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t403.fn, retryDelayMs: 0 }).reply('x', ctx)).toBeNull();
    expect(t403.calls).toHaveLength(1);
    for (const status of [429, 500]) {
      const t = fakeFetch(() => bad(status));
      expect(await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, retryDelayMs: 0 }).reply('x', ctx)).toBeNull();
      expect(t.calls).toHaveLength(2);
      expect(t.calls[1].body.generationConfig.thinkingConfig).toEqual(t.calls[0].body.generationConfig.thinkingConfig);
    }
  });

  it('the retry shares the first request\'s timeout: no second full wait, and the gate hears no answer (0)', async () => {
    const t = fakeFetch((s, n) => (n === 1 ? bad() : new Promise<Response>((_r, reject) => { s.signal.addEventListener('abort', () => reject(new Error('aborted'))); })));
    const statuses: number[] = [];
    const started = Date.now();
    const out = await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, timeoutMs: 60, onStatus: (s) => statuses.push(s) }).reply('x', ctx);
    expect(out).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
    expect(t.calls).toHaveLength(2);
    expect(statuses).toEqual([0]);
  });

  it('allowRetry refusing (paused provider, day used up): no second request, null, the 400 is told', async () => {
    const t = fakeFetch(() => bad());
    const statuses: number[] = [];
    const llm = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn, allowRetry: () => false, onStatus: (s) => statuses.push(s) });
    expect(await llm.reply('x', ctx)).toBeNull();
    expect(t.calls).toHaveLength(1);
    expect(statuses).toEqual([400]);
  });

  it('through createLlm and a gate: the retry takes one more from the service (allow twice), one status for the call', async () => {
    const t = fakeFetch((_s, n) => (n === 1 ? bad() : ok(answer('fine'))));
    const allows: string[] = []; const statuses: number[] = [];
    const gate: ProviderGate = { allow: (p) => { allows.push(p); return true; }, status: (_p, s) => { statuses.push(s); } };
    const llm = createLlm({ GEMINI_API_KEY: 'k' }, t.fn, () => {}, gate)!;
    expect(await llm.reply('x', ctx)).toBe('fine');
    expect(allows).toEqual(['gemini', 'gemini']);
    expect(statuses).toEqual([200]);
    // Remembered: the next call is one request and one allow.
    await llm.reply('y', ctx);
    expect(allows).toHaveLength(3);
    expect(t.calls).toHaveLength(3);
  });
});

describe('gemini answer reading', () => {
  it('joins every text part that is not a thought', () => {
    expect(geminiAnswerText({ candidates: [{ content: { parts: [{ text: 'thinking...', thought: true }, { text: 'Hello ' }, { text: 'Sam' }] }, finishReason: 'STOP' }] })).toBe('Hello Sam');
    expect(geminiAnswerText({ candidates: [{ content: { parts: [{ text: 'only a thought', thought: true }] }, finishReason: 'STOP' }] })).toBeNull();
    expect(geminiAnswerText({ candidates: [{ content: { parts: [{ inlineData: {} }, { text: '{"a":1}' }] }, finishReason: 'STOP' }] })).toBe('{"a":1}');
  });

  it('a blocked prompt or no candidate is null and counted', () => {
    expect(geminiAnswerText({ promptFeedback: { blockReason: 'SAFETY' } })).toBeNull();
    expect(geminiAnswerText({ promptFeedback: { blockReason: 'OTHER' }, candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'STOP' }] })).toBeNull();
    expect(geminiAnswerText({ candidates: [] })).toBeNull();
    expect(geminiAnswerText({})).toBeNull();
    expect(geminiAnswerText(null)).toBeNull();
    expect(opsCounts().modelBlocked).toBe(5);
  });

  it('finishReason other than STOP is null for every kind: a cut-off answer is never sent or parsed', async () => {
    const t = fakeFetch(() => ok({ candidates: [{ content: { parts: [{ text: '{"intent":{"type":"help"},"confidence":0.9}' }] }, finishReason: 'MAX_TOKENS' }] }));
    const llm = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: t.fn });
    expect(await llm.classify('x', ctx)).toBeNull();
    expect(await llm.reply('x', ctx)).toBeNull();
    expect(await llm.categorise!([{ key: 'a', example: 'A', direction: 'out', country: 'GB' }])).toBeNull();
    expect(await llm.structured!('S', 'u')).toBeNull();
    expect(await llm.vision!([JPEG], 'S')).toBeNull();
    expect(opsCounts().modelCutOff).toBe(5);
    for (const reason of ['SAFETY', 'RECITATION', 'OTHER', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'MALFORMED_FUNCTION_CALL']) {
      expect(geminiAnswerText(answer('half a sente', { finishReason: reason })), reason).toBeNull();
    }
    expect(opsCounts().modelStopped).toBe(6);
  });

  it('a candidate with no finishReason is read as finished', () => {
    expect(geminiAnswerText({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })).toBe('ok');
  });
});

describe('per-kind models: GEMINI_REPLY_MODEL and GEMINI_VISION_MODEL', () => {
  it('unset: GEMINI_MODEL (or the default) for every kind', async () => {
    const t = fakeFetch(() => ok(answer('{"kind":"other"}')));
    const llm = createLlm({ GEMINI_API_KEY: 'k', MEDIA_ENABLED: '1' }, t.fn, () => {})!;
    await llm.reply('x', ctx);
    await llm.vision!([JPEG], 'S');
    for (const c of t.calls) expect(c.url).toContain('/models/gemini-3.1-flash-lite:generateContent');
  });

  it('set: reply and vision go to their own model, with that model\'s settings; the rest stay on GEMINI_MODEL', async () => {
    const t = fakeFetch(() => ok(answer('{"intent":{"type":"help"},"confidence":0.9}')));
    const llm = createLlm({
      GEMINI_API_KEY: 'k', MEDIA_ENABLED: '1', GEMINI_MODEL: 'gemini-3.1-flash-lite', GEMINI_REPLY_MODEL: 'gemini-3.6-flash', GEMINI_VISION_MODEL: 'gemini-2.5-flash',
    }, t.fn, () => {})!;
    await llm.classify('x', ctx);
    await llm.reply('x', ctx);
    await llm.structured!('S', 'u');
    await llm.vision!([JPEG], 'S');
    const [classify, reply, structured, vision] = t.calls;
    expect(classify.url).toContain('/models/gemini-3.1-flash-lite:');
    expect(classify.body.generationConfig.temperature).toBe(0.3);
    expect(reply.url).toContain('/models/gemini-3.6-flash:');
    expect('temperature' in reply.body.generationConfig).toBe(false);
    expect(reply.body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
    expect(structured.url).toContain('/models/gemini-3.1-flash-lite:');
    expect(vision.url).toContain('/models/gemini-2.5-flash:');
    expect(vision.body.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
  });

  it('GEMINI_THINKING reaches the request; an invalid value is the automatic choice', async () => {
    const a = fakeFetch(() => ok(answer('hi')));
    await createLlm({ GEMINI_API_KEY: 'k', GEMINI_THINKING: 'off' }, a.fn, () => {})!.reply('x', ctx);
    expect(a.calls[0].body.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
    const b = fakeFetch(() => ok(answer('hi')));
    await createLlm({ GEMINI_API_KEY: 'k', GEMINI_THINKING: 'lots' }, b.fn, () => {})!.reply('x', ctx);
    expect(b.calls[0].body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
  });
});
