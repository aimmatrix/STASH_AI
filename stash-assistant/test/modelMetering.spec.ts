// Gemini move (19 Nov 2026): token and cost metering. usageMetadata is read on every Gemini answer, told to the per-call log line and to
// today's totals per kind (store meta, so they survive a restart), priced from brain/modelPrices.ts, and shown on the detailed health
// view. Metering never changes an answer and never throws into a turn. Mocked fetch only.
import { describe, expect, it } from 'vitest';
import { createGeminiClient, geminiUsage } from '../src/brain/gemini';
import { createLlm } from '../src/brain/llm';
import { loggedLlm, modelLabel, usageText } from '../src/brain/llmUsage';
import { createModelGuard, modelMetaFor, modelUsageToday, type ModelStore } from '../src/brain/modelQuota';
import { GEMINI_PRICES, estimateNanoUsd, priceFor } from '../src/brain/modelPrices';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createWaitlist } from '../src/server/waitlist';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import type { ChatContext, LlmUsage, ModelMeta, UserState, VisionImage } from '../src/types';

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
const USAGE = { promptTokenCount: 1500, cachedContentTokenCount: 200, candidatesTokenCount: 40, thoughtsTokenCount: 3, totalTokenCount: 1543 };
const answer = (text: string, extra: Record<string, unknown> = {}) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: USAGE, ...extra });
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const fetchOf = (body: unknown) => (async () => ok(body)) as typeof fetch;

const T0 = Date.parse('2026-11-19T10:00:00Z');

function memoryStore(): ModelStore & { failSet?: boolean } {
  const users = new Map<string, UserState>();
  let meta: { model?: ModelMeta } = {};
  const store = {
    failSet: false,
    get: (id: string) => users.get(id),
    put(s: UserState) { users.set(s.profile.userId, s); },
    getMeta: () => ({ ...meta }),
    setMeta(patch: { model: ModelMeta }) { if (store.failSet) throw new Error('disk full'); meta = { ...meta, ...patch }; },
  };
  return store;
}

describe('reading usageMetadata', () => {
  it('maps the four counts; missing or bad counts are 0; no usageMetadata is null', () => {
    expect(geminiUsage({ usageMetadata: USAGE })).toEqual({ input: 1500, cached: 200, output: 40, thought: 3 });
    expect(geminiUsage({ usageMetadata: { promptTokenCount: 12, candidatesTokenCount: -1, thoughtsTokenCount: 'x' } })).toEqual({ input: 12, cached: 0, output: 0, thought: 0 });
    expect(geminiUsage({})).toBeNull();
    expect(geminiUsage(null)).toBeNull();
  });

  it('the adapter tells every kind its counts and model; nothing without usageMetadata; also for an answer it then refuses', async () => {
    const seen: LlmUsage[] = [];
    const llm = createGeminiClient({ apiKey: 'k', model: 'gemini-3.1-flash-lite', replyModel: 'gemini-3.5-flash-lite', fetchImpl: fetchOf(answer('{"intent":{"type":"help"},"confidence":0.9}')), onUsage: (u) => seen.push(u) });
    await llm.classify('x', ctx);
    await llm.reply('x', ctx);
    await llm.categorise!([{ key: 'a', example: 'A', direction: 'out', country: 'GB' }]);
    await llm.structured!('S', 'u');
    await llm.vision!([JPEG], 'S');
    expect(seen.map((u) => [u.kind, u.model])).toEqual([
      ['classify', 'gemini-3.1-flash-lite'], ['reply', 'gemini-3.5-flash-lite'], ['categorise', 'gemini-3.1-flash-lite'],
      ['structured', 'gemini-3.1-flash-lite'], ['vision', 'gemini-3.1-flash-lite'],
    ]);
    expect(seen[0]).toMatchObject({ input: 1500, cached: 200, output: 40, thought: 3 });

    const none: LlmUsage[] = [];
    await createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: fetchOf({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] }), onUsage: (u) => none.push(u) }).reply('x', ctx);
    expect(none).toEqual([]);

    const cut: LlmUsage[] = [];
    const cutLlm = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: fetchOf(answer('half', { candidates: [{ content: { parts: [{ text: 'half' }] }, finishReason: 'MAX_TOKENS' }] })), onUsage: (u) => cut.push(u) });
    expect(await cutLlm.reply('x', ctx)).toBeNull();
    expect(cut).toHaveLength(1); // billed, so counted, though not used
  });

  it('a listener that throws never changes the answer', async () => {
    const llm = createGeminiClient({ apiKey: 'k', model: 'm', fetchImpl: fetchOf(answer('Hello')), onUsage: () => { throw new Error('boom'); } });
    expect(await llm.reply('x', ctx)).toBe('Hello');
  });
});

describe('prices (brain/modelPrices.ts)', () => {
  it('estimates in nano-dollars: input less cached, cached at its own rate, output and thought at the output rate', () => {
    // 3.1-flash-lite: $0.25 in, $0.025 cached, $1.50 out per 1M tokens.
    expect(estimateNanoUsd({ model: 'gemini-3.1-flash-lite', input: 1_000_000, cached: 0, output: 0, thought: 0 }, '2026-11-19')).toBe(250_000_000);
    expect(estimateNanoUsd({ model: 'models/gemini-3.1-flash-lite', input: 1500, cached: 200, output: 40, thought: 3 }, '2026-11-19'))
      .toBe(Math.round((1300 * 0.25 + 200 * 0.025 + 43 * 1.5) * 1000));
    // No cached price known: the full input price (an upper bound).
    expect(estimateNanoUsd({ model: 'gemini-3.5-flash-lite', input: 1000, cached: 1000, output: 0, thought: 0 }, '2026-11-19')).toBe(300_000);
  });

  it('3.6 and 3.8 flash double on 1 Jan 2027', () => {
    for (const m of ['gemini-3.6-flash', 'gemini-3.8-flash']) {
      expect(priceFor(m, '2026-12-31')).toMatchObject({ input: 0.75, output: 3.75 });
      expect(priceFor(m, '2027-01-01')).toMatchObject({ input: 1.5, output: 7.5 });
    }
  });

  it('an unknown model has no estimate rather than a wrong one', () => {
    for (const m of ['gemini-flash-latest', 'gemini-2.5-flash', 'gpt-4o-mini', 'gemini-3.1-flash-lite-preview-09-2026', '']) {
      expect(estimateNanoUsd({ model: m, input: 10, cached: 0, output: 10, thought: 0 }, '2026-11-19'), m).toBeNull();
    }
    expect(Object.keys(GEMINI_PRICES).sort()).toEqual(['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash']);
  });
});

describe('per-call log line (llmUsage.ts loggedLlm)', () => {
  it('adds the tokens and the model id when the adapter reports them', async () => {
    const lines: string[] = [];
    const llm = loggedLlm(createLlm({ GEMINI_API_KEY: 'k' }, fetchOf(answer('Hello')), () => {})!, 'u_123456', (l) => lines.push(l), () => 0);
    expect(await llm.reply('x', ctx)).toBe('Hello');
    expect(lines).toEqual(['model call: reply 0 ms, answered, for u_•••456, 1500 in (200 cached), 40 out, 3 thought, gemini-3.1-flash-lite']);
  });

  it('a model id that is not a Gemini model name is never logged', () => {
    expect(modelLabel('models/gemini-3.6-flash')).toBe('gemini-3.6-flash');
    expect(modelLabel('AIzaSyD-not-a-model-0123456789')).toBe('unnamed model');
    expect(usageText([])).toBe('');
    expect(usageText([{ kind: 'reply', model: 'sk-secret', input: 1, cached: 0, output: 2, thought: 0 }])).toBe(', 1 in (0 cached), 2 out, 0 thought, unnamed model');
  });
});

describe('daily totals per kind (store meta, via the gate)', () => {
  it('adds each answer to its kind, prices it, keeps it through gate.allow, and starts again the next UTC day', async () => {
    const store = memoryStore();
    let t = T0;
    const guard = createModelGuard({ store, env: {}, now: () => t });
    const llm = guard.wrap(createLlm({ GEMINI_API_KEY: 'k', MEDIA_ENABLED: '1' }, fetchOf(answer('{"kind":"other"}')), () => {}, guard.gate))!;
    await llm.reply('x', ctx);
    await llm.reply('y', ctx);
    await llm.vision!([JPEG], 'S');
    const meta = store.getMeta().model!;
    expect(meta.requests).toBe(3);
    expect(meta.usage?.reply).toEqual({
      calls: 2, input: 3000, cached: 400, output: 80, thought: 6,
      costNanoUsd: 2 * estimateNanoUsd({ model: 'gemini-3.1-flash-lite', input: 1500, cached: 200, output: 40, thought: 3 }, '2026-11-19')!, unpricedCalls: 0,
    });
    expect(meta.usage?.vision?.calls).toBe(1);

    const today = guard.usageToday();
    expect(today).toMatchObject({ day: '2026-11-19', requests: 3, calls: 3, inputTokens: 4500, cachedTokens: 600, outputTokens: 120, thoughtTokens: 9, unpricedCalls: 0 });
    expect(today.estimatedUsd).toBeCloseTo(3 * (1300 * 0.25 + 200 * 0.025 + 43 * 1.5) / 1e6, 6);
    expect(today.byKind.reply?.calls).toBe(2);
    expect(today.summary).toMatch(/^today \(UTC 2026-11-19\): 3 calls, 4500 input tokens \(600 cached\), 120 output tokens \(9 thought\), about \$0\.\d{4}; by kind: reply 2, vision 1$/);

    t = Date.parse('2026-11-20T00:00:01Z');
    expect(guard.usageToday()).toMatchObject({ day: '2026-11-20', calls: 0, estimatedUsd: null });
    await llm.reply('z', ctx);
    expect(store.getMeta().model!.usage?.reply?.calls).toBe(1);
  });

  it('a model with no price counts its calls as unpriced, with no cost estimate', async () => {
    const store = memoryStore();
    const guard = createModelGuard({ store, env: {}, now: () => T0 });
    const llm = createLlm({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-flash-latest' }, fetchOf(answer('hi')), () => {}, guard.gate)!;
    await llm.reply('x', ctx);
    const today = guard.usageToday();
    expect(today).toMatchObject({ calls: 1, unpricedCalls: 1, estimatedUsd: null });
    expect(today.summary).toContain('no cost estimate (1 calls on a model with no price)');
  });

  it('a total that cannot be saved is skipped: the answer is unchanged and nothing throws', async () => {
    const store = memoryStore();
    const guard = createModelGuard({ store, env: {}, now: () => T0 });
    const llm = createLlm({ GEMINI_API_KEY: 'k' }, fetchOf(answer('Hello')), () => {}, guard.gate)!;
    await llm.reply('x', ctx);
    store.failSet = true;
    expect(() => guard.gate.usage!('gemini', { kind: 'reply', model: 'gemini-3.1-flash-lite', input: 1, cached: 0, output: 1, thought: 0 })).not.toThrow();
    expect(() => guard.gate.usage!('gemini', null as unknown as LlmUsage)).not.toThrow();
  });

  it('stored totals that are not whole numbers read as 0; an unknown kind is ignored', () => {
    const meta = { day: '2026-11-19', requests: 4, usage: { reply: { calls: 2, input: -5, cached: 'x', output: 1.5, thought: 3, costNanoUsd: 10, unpricedCalls: 0 }, weird: { calls: 9 } } } as unknown as ModelMeta;
    const g = modelMetaFor(meta, T0);
    expect(g.usage).toEqual({ reply: { calls: 2, input: 0, cached: 0, output: 0, thought: 3, costNanoUsd: 10, unpricedCalls: 0 } });
    expect(modelUsageToday(meta, T0).calls).toBe(2);
    expect(modelUsageToday(undefined, T0)).toMatchObject({ calls: 0, estimatedUsd: null, byKind: {} });
  });
});

describe('the detailed health view shows today\'s model use', () => {
  const HEALTH_SECRET = 'health-secret-0123456789';
  it('with HEALTH_SECRET only; a reader that throws leaves the view as it was', async () => {
    const store = memoryStore();
    const guard = createModelGuard({ store, env: {}, now: () => T0 });
    await createLlm({ GEMINI_API_KEY: 'k' }, fetchOf(answer('Hello')), () => {}, guard.gate)!.reply('x', ctx);
    const app = await buildServer({
      store: createStore(), clock: createClock('2026-11-19T10:00:00Z'), webDir: '/nonexistent', waitlist: createWaitlist(), handlers: {} as AppHandlers,
      env: { HEALTH_SECRET }, health: { modelToday: () => guard.usageToday() },
    });
    const pub = (await app.inject({ method: 'GET', url: '/api/health' })).json();
    expect(pub).not.toHaveProperty('modelToday');
    const detail = (await app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } })).json() as { modelToday: { calls: number; summary: string } };
    expect(detail.modelToday.calls).toBe(1);
    expect(detail.modelToday.summary).toContain('1 calls');
    await app.close();

    const broken = await buildServer({
      store: createStore(), clock: createClock('2026-11-19T10:00:00Z'), webDir: '/nonexistent', waitlist: createWaitlist(), handlers: {} as AppHandlers,
      env: { HEALTH_SECRET }, health: { modelToday: () => { throw new Error('meta unreadable'); } },
    });
    const res = await broken.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).not.toHaveProperty('modelToday');
    await broken.close();
  });
});
