// Finish build (19 Nov 2026): the dollar spend caps count every provider, not only Gemini. openai.ts (OpenAI and Grok) and claude.ts
// read the `usage` block every answer already carries and report it through the same onUsage seam as gemini.ts; an answer with no usage
// block is still charged (an upper-bound estimate at the fallback rate). Mocked fetch only: no request reaches a real model.
import { describe, expect, it } from 'vitest';
import { createLlm } from '../src/brain/llm';
import { asPerson, createModelGuard, type ModelStore } from '../src/brain/modelQuota';
import { FALLBACK_PRICE, IMAGE_TOKENS_ESTIMATE, estimateNanoUsd, estimateUsage, priceFor, spendNanoUsd } from '../src/brain/modelPrices';
import { claudeUsage, createClaudeClient } from '../src/brain/claude';
import { createOpenAiClient, openAiUsage } from '../src/brain/openai';
import { loggedLlm, modelLabel } from '../src/brain/llmUsage';
import type { ChatContext, LlmUsage, ModelMeta, UserState } from '../src/types';

const ctx: ChatContext = {
  profile: { userId: 'u_1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z' },
  week: { weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0, buffer: 2469, budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [], billsThisWeek: [], tight: false, shortfall: false },
  day: { date: '2026-11-09', spentBeforeToday: 0, spentToday: 1200, allowanceToday: 3200, remainingWeek: 21800, daysLeftIncludingToday: 7, overToday: false, overWeek: false },
  goals: [], allowedNumbers: ['£230'], recent: [],
};
const T0 = Date.parse('2026-11-19T10:00:00Z');
const DAY = '2026-11-19';
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });

/** OpenAI-compatible answers (OpenAI and xAI), with or without a usage block. */
const chatAnswer = (usage: unknown) => json({ choices: [{ message: { content: 'Hello' }, finish_reason: 'stop' }], ...(usage ? { usage } : {}) });
/** Anthropic Messages answers. */
const claudeAnswer = (usage: unknown) => json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text: 'Hello' }], ...(usage ? { usage } : {}) });

function fetcher(make: () => Response) {
  let n = 0;
  return { fetchImpl: (async () => { n += 1; return make(); }) as unknown as typeof fetch, count: () => n };
}

function memoryStore(ids: string[] = ['u_a', 'u_b']) {
  const users = new Map<string, UserState>();
  for (const id of ids) users.set(id, { profile: { userId: id } } as unknown as UserState);
  let meta: { model?: ModelMeta } = {};
  return {
    get: (id: string) => users.get(id), put(s: UserState) { users.set(s.profile.userId, s); },
    getMeta: () => ({ ...meta }), setMeta(patch: { model: ModelMeta }) { meta = { ...meta, ...patch }; },
  } satisfies ModelStore;
}

const PROVIDERS = {
  xai: { env: { XAI_API_KEY: 'k' }, answer: () => chatAnswer({ prompt_tokens: 10_000, completion_tokens: 0 }), nano: 10_000 * 1.25 * 1000 },
  openai: { env: { OPENAI_API_KEY: 'k' }, answer: () => chatAnswer({ prompt_tokens: 10_000, completion_tokens: 0 }), nano: 10_000 * FALLBACK_PRICE.input * 1000 },
  claude: { env: { ANTHROPIC_API_KEY: 'k' }, answer: () => claudeAnswer({ input_tokens: 10_000, output_tokens: 0 }), nano: 10_000 * 4 * 1000 },
} as const;

function world(name: keyof typeof PROVIDERS, env: Record<string, string>) {
  const store = memoryStore();
  const lines: string[] = [];
  const guard = createModelGuard({ store, env, now: () => T0, log: (l) => lines.push(l) });
  const p = fetcher(PROVIDERS[name].answer);
  const llm = guard.wrap(createLlm({ ...PROVIDERS[name].env }, p.fetchImpl, () => {}, guard.gate))!;
  const ask = (who?: string) => (who ? asPerson(who, () => llm.reply('hi', ctx)) : llm.reply('hi', ctx));
  return { store, lines, p, ask };
}

describe('reading the usage block', () => {
  it('OpenAI-compatible: prompt tokens with the cached part inside, completion tokens with reasoning shown as thought', () => {
    expect(openAiUsage({ usage: { prompt_tokens: 1500, completion_tokens: 40, prompt_tokens_details: { cached_tokens: 200 }, completion_tokens_details: { reasoning_tokens: 10 } } }))
      .toEqual({ input: 1500, cached: 200, output: 30, thought: 10 });
    expect(openAiUsage({ usage: { prompt_tokens: 'x', completion_tokens: -3 } })).toEqual({ input: 0, cached: 0, output: 0, thought: 0 });
    expect(openAiUsage({ choices: [] })).toBeNull();
    expect(openAiUsage(null)).toBeNull();
  });
  it('Anthropic: the whole prompt is input + cache read + cache write', () => {
    expect(claudeUsage({ usage: { input_tokens: 100, output_tokens: 40, cache_read_input_tokens: 1000, cache_creation_input_tokens: 400 } }))
      .toEqual({ input: 1500, cached: 1000, output: 40, thought: 0, cacheWrite: 400 });
    expect(claudeUsage({ usage: { input_tokens: 100, output_tokens: 40 } })).toEqual({ input: 100, cached: 0, output: 40, thought: 0 });
    expect(claudeUsage({})).toBeNull();
  });
});

describe('each adapter reports its usage through onUsage', () => {
  it('OpenAI (and Grok through the same client): every kind, with its model; also for an answer it then refuses', async () => {
    const seen: LlmUsage[] = [];
    const usage = { prompt_tokens: 1500, completion_tokens: 40, prompt_tokens_details: { cached_tokens: 200 } };
    const c = createOpenAiClient({ apiKey: 'k', model: 'grok-4.20-0309-non-reasoning', fetchImpl: fetcher(() => chatAnswer(usage)).fetchImpl, onUsage: (u) => seen.push(u) });
    await c.reply('hi', ctx);
    await c.classify('hi', ctx);
    expect(seen).toEqual([
      { kind: 'reply', model: 'grok-4.20-0309-non-reasoning', input: 1500, cached: 200, output: 40, thought: 0 },
      { kind: 'classify', model: 'grok-4.20-0309-non-reasoning', input: 1500, cached: 200, output: 40, thought: 0 },
    ]);
    const cut = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl: fetcher(() => json({ choices: [{ message: { content: 'Hel' }, finish_reason: 'length' }], usage })).fetchImpl, onUsage: (u) => seen.push(u) });
    expect(await cut.reply('hi', ctx)).toBeNull();
    expect(seen.at(-1)).toMatchObject({ kind: 'reply', model: 'gpt-4o-mini', input: 1500 });
  });
  it('Claude: every answer, with its model', async () => {
    const seen: LlmUsage[] = [];
    const c = createClaudeClient({ apiKey: 'k', model: 'claude-opus-5-5', fetchImpl: fetcher(() => claudeAnswer({ input_tokens: 100, output_tokens: 40, cache_read_input_tokens: 1000 })).fetchImpl, onUsage: (u) => seen.push(u) });
    expect(await c.reply('hi', ctx)).toBe('Hello');
    expect(seen).toEqual([{ kind: 'reply', model: 'claude-opus-5-5', input: 1100, cached: 1000, output: 40, thought: 0 }]);
  });
  it('no usage block: an estimate from the characters sent and the most output allowed, marked as estimated', async () => {
    const seen: LlmUsage[] = [];
    const o = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl: fetcher(() => chatAnswer(null)).fetchImpl, onUsage: (u) => seen.push(u) });
    expect(await o.reply('hi', ctx)).toBe('Hello');
    const c = createClaudeClient({ apiKey: 'k', model: 'claude-opus-5-5', fetchImpl: fetcher(() => claudeAnswer(null)).fetchImpl, onUsage: (u) => seen.push(u) });
    expect(await c.reply('hi', ctx)).toBe('Hello');
    expect(seen).toHaveLength(2);
    expect(seen[0]).toMatchObject({ kind: 'reply', model: 'gpt-4o-mini', output: 300, estimated: true });
    expect(seen[1]).toMatchObject({ kind: 'reply', model: 'claude-opus-5-5', output: 2000, estimated: true });
    for (const u of seen) expect(u.input).toBeGreaterThan(500); // the whole system prompt, at 3 characters a token
  });
  it('a failed request (non-2xx) charges nothing, as for Gemini', async () => {
    const seen: LlmUsage[] = [];
    const o = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl: fetcher(() => new Response('no', { status: 500 })).fetchImpl, onUsage: (u) => seen.push(u) });
    expect(await o.reply('hi', ctx)).toBeNull();
    expect(seen).toEqual([]);
  });
  it('a listener that throws never changes the answer', async () => {
    const o = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl: fetcher(() => chatAnswer({ prompt_tokens: 1, completion_tokens: 1 })).fetchImpl, onUsage: () => { throw new Error('x'); } });
    expect(await o.reply('hi', ctx)).toBe('Hello');
    const c = createClaudeClient({ apiKey: 'k', model: 'claude-opus-5-5', fetchImpl: fetcher(() => claudeAnswer({ input_tokens: 1, output_tokens: 1 })).fetchImpl, onUsage: () => { throw new Error('x'); } });
    expect(await c.reply('hi', ctx)).toBe('Hello');
  });
  it('the per-call log line shows the tokens and a known model id; an unknown string is never logged', async () => {
    const lines: string[] = [];
    const llm = loggedLlm(createLlm({ XAI_API_KEY: 'k' }, fetcher(() => chatAnswer({ prompt_tokens: 1500, completion_tokens: 40 })).fetchImpl, () => {})!, 'u_123456', (l) => lines.push(l), () => 0);
    await llm.reply('x', ctx);
    expect(lines).toEqual(['model call: reply 0 ms, answered, for u_•••456, 1500 in (0 cached), 40 out, 0 thought, grok-4.20-0309-non-reasoning']);
    expect(modelLabel('gpt-4o-mini')).toBe('gpt-4o-mini');
    expect(modelLabel('claude-opus-5-5')).toBe('claude-opus-5-5');
    for (const key of ['sk-proj-abc123', 'xai-abc123', 'sk-ant-api03-abc', 'AIzaSyD-not-a-model']) expect(modelLabel(key)).toBe('unnamed model');
  });
});

describe('prices (brain/modelPrices.ts)', () => {
  it('Grok and Claude have their rows; OpenAI has none and is charged at the fallback rate, the dearest row', () => {
    expect(priceFor('grok-4.20-0309-non-reasoning', DAY)).toEqual({ input: 1.25, output: 2.5 });
    expect(priceFor('claude-opus-5-5', DAY)).toMatchObject({ input: 4, output: 20, cachedInput: 0.2 });
    expect(priceFor('gpt-4o-mini', DAY)).toBeNull();
    expect(FALLBACK_PRICE).toEqual({ input: 4, output: 20 });
    const u = { model: 'gpt-4o-mini', input: 1000, cached: 0, output: 100, thought: 0 };
    expect(estimateNanoUsd(u, DAY)).toBeNull();
    expect(spendNanoUsd(u, DAY)).toBe(1000 * 4 * 1000 + 100 * 20 * 1000);
    // Claude: cached at $0.20, cache writes at $5.
    expect(estimateNanoUsd({ model: 'claude-opus-5-5', input: 1500, cached: 1000, cacheWrite: 400, output: 40, thought: 0 }, DAY)).toBe(100 * 4000 + 1000 * 200 + 400 * 5000 + 40 * 20_000);
  });
  it('an estimated answer is unpriced for the operator and charged at the fallback rate, even for a priced model', () => {
    const e = estimateUsage({ kind: 'vision', model: 'gemini-3.1-flash-lite', chars: 3000, images: 2, maxOutput: 500 });
    expect(e).toEqual({ kind: 'vision', model: 'gemini-3.1-flash-lite', input: 1000 + 2 * IMAGE_TOKENS_ESTIMATE, cached: 0, output: 500, thought: 0, estimated: true });
    expect(estimateNanoUsd(e, DAY)).toBeNull();
    expect(spendNanoUsd(e, DAY)).toBe((7000 * 4 + 500 * 20) * 1000);
  });
});

describe('the caps trip on a provider other than Gemini', () => {
  it.each(Object.keys(PROVIDERS) as (keyof typeof PROVIDERS)[])('%s: MODEL_SPEND_PER_PERSON_DAY_USD stops that person, not another', async (name) => {
    const one = PROVIDERS[name].nano;
    // Room for two answers, not three: the second crosses it and is delivered; the third is not made.
    const w = world(name, { MODEL_SPEND_PER_PERSON_DAY_USD: String(Number(((one * 1.5) / 1e9).toFixed(6))) });
    expect(await w.ask('u_a')).toBe('Hello');
    expect(await w.ask('u_a')).toBe('Hello');
    expect(await w.ask('u_a')).toBeNull();
    expect(w.p.count()).toBe(2);
    expect(w.store.get('u_a')!.modelUse).toMatchObject({ day: DAY, calls: 2, nanoUsd: 2 * one });
    expect(await w.ask('u_b')).toBe('Hello');
    expect(w.lines.some((l) => l.includes('a person reached the daily limit'))).toBe(true);
  });
  it.each(Object.keys(PROVIDERS) as (keyof typeof PROVIDERS)[])('%s: MODEL_DAILY_SPEND_USD stops the whole service', async (name) => {
    const one = PROVIDERS[name].nano;
    const w = world(name, { MODEL_DAILY_SPEND_USD: String(Number(((one * 1.5) / 1e9).toFixed(6))) });
    expect(await w.ask()).toBe('Hello');
    expect(await w.ask()).toBe('Hello');
    expect(await w.ask()).toBeNull();
    expect(await w.ask('u_b')).toBeNull();
    expect(w.p.count()).toBe(2);
    expect(w.store.getMeta().model).toMatchObject({ spendNanoUsd: 2 * one });
  });
  it('an answer with no usage block still counts toward the caps', async () => {
    const store = memoryStore();
    const guard = createModelGuard({ store, env: { MODEL_SPEND_PER_PERSON_DAY_USD: '0.0001' }, now: () => T0, log: () => {} });
    const p = fetcher(() => chatAnswer(null));
    const llm = guard.wrap(createLlm({ OPENAI_API_KEY: 'k' }, p.fetchImpl, () => {}, guard.gate))!;
    expect(await asPerson('u_a', () => llm.reply('hi', ctx))).toBe('Hello');
    expect(store.get('u_a')!.modelUse!.nanoUsd).toBeGreaterThan(300 * 20 * 1000); // at least the 300 output tokens at $20
    expect(await asPerson('u_a', () => llm.reply('hi', ctx))).toBeNull();
    expect(p.count()).toBe(1);
    expect(store.getMeta().model?.usage?.reply).toMatchObject({ calls: 1, unpricedCalls: 1, costNanoUsd: 0 });
  });
});
