// Guardrails stream B5 (model limits, brain/modelQuota.ts) and B6 (nothing undocumented or personal in the xAI request).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store/store';
import { createSqliteStore, type SqliteStore } from '../src/store/sqlite';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { FakeLlm, createLlm, XAI_URL } from '../src/brain/llm';
import { createClaudeClient } from '../src/brain/claude';
import { createOpenAiClient } from '../src/brain/openai';
import { createGeminiClient } from '../src/brain/gemini';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { AUTH_PAUSE_MS, NO_ANSWER_STATUS, RATE_PAUSE_MS, SOFT_FAIL_STREAK, asPerson, createModelGuard, currentPerson, type ModelStore } from '../src/brain/modelQuota';
import { MODEL_LIMIT_DEFAULTS, modelLimits } from '../src/features';
import type { ChatContext, Deps, LlmClient, Store, UserState } from '../src/types';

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
  day: { date: '2026-11-09', spentBeforeToday: 0, spentToday: 1200, allowanceToday: 3200, remainingWeek: 21800, daysLeftIncludingToday: 7, overToday: false, overWeek: false },
  goals: [],
  allowedNumbers: ['£230', '£32'],
  recent: [{ from: 'user', text: 'hi' }, { from: 'stash', text: 'Hi Sam' }],
};

const T0 = Date.parse('2026-11-17T10:00:00Z');

/** A store holding one person, as the real stores do: get() returns the very object put() was given. */
function memoryStore(): { store: ModelStore & { puts: number; failPut?: boolean }; userId: string } {
  const users = new Map<string, UserState>();
  let meta: { model?: import('../src/types').ModelMeta } = {};
  const userId = 'u_quota';
  users.set(userId, { profile: { userId } } as unknown as UserState);
  const store = {
    puts: 0,
    failPut: false,
    get: (id: string) => users.get(id),
    put(s: UserState) { if (store.failPut) throw new Error('disk full'); store.puts += 1; users.set(s.profile.userId, s); },
    getMeta: () => ({ ...meta }),
    setMeta(patch: { model: import('../src/types').ModelMeta }) { meta = { ...meta, ...patch }; },
  };
  return { store, userId };
}

describe('B5: the limits read from the environment (features.ts modelLimits)', () => {
  it('defaults, a plain whole number overrides, 0 allows none, anything else keeps the default', () => {
    expect(modelLimits({})).toEqual({ MODEL_CALLS_PER_PERSON_DAY: 150, MODEL_IMAGES_PER_PERSON_DAY: 10, MODEL_CALLS_PER_PERSON_MINUTE: 50, MODEL_DAILY_CEILING: 10_000 });
    expect(modelLimits({ MODEL_CALLS_PER_PERSON_DAY: '25', MODEL_DAILY_CEILING: '0' })).toMatchObject({ MODEL_CALLS_PER_PERSON_DAY: 25, MODEL_DAILY_CEILING: 0 });
    for (const bad of ['', ' ', '5.5', '-1', '1e3', 'lots', '99999999', ' 2 0']) {
      expect(modelLimits({ MODEL_CALLS_PER_PERSON_DAY: bad }).MODEL_CALLS_PER_PERSON_DAY, bad).toBe(MODEL_LIMIT_DEFAULTS.MODEL_CALLS_PER_PERSON_DAY);
    }
  });
});

describe('B5: per person', () => {
  it('stops at MODEL_CALLS_PER_PERSON_DAY: the next call answers null and the model is never asked', async () => {
    const { store, userId } = memoryStore();
    const fake = new FakeLlm({ reply: 'ok' });
    const llm = createModelGuard({ store, env: { MODEL_CALLS_PER_PERSON_DAY: '2' }, now: () => T0 }).wrap(fake)!;
    const out = await asPerson(userId, async () => [await llm.reply('a', ctx), await llm.reply('b', ctx), await llm.reply('c', ctx)]);
    expect(out).toEqual(['ok', 'ok', null]);
    expect(fake.replyCalls).toHaveLength(2);
    expect(store.get(userId)!.modelUse).toEqual({ day: '2026-11-17', calls: 2, images: 0 });
  });

  it('the count is saved BEFORE the call is made', async () => {
    const { store, userId } = memoryStore();
    const seen: { calls: number; puts: number }[] = [];
    const fake = new FakeLlm({ reply: () => { seen.push({ calls: store.get(userId)!.modelUse!.calls, puts: store.puts }); return 'ok'; } });
    const llm = createModelGuard({ store, now: () => T0 }).wrap(fake)!;
    await asPerson(userId, async () => { await llm.reply('a', ctx); await llm.reply('b', ctx); });
    expect(seen).toEqual([{ calls: 1, puts: 1 }, { calls: 2, puts: 2 }]);
  });

  it('a count that cannot be saved counts as reached: no call (FAIL-SAFE)', async () => {
    const { store, userId } = memoryStore();
    store.failPut = true;
    const fake = new FakeLlm({ reply: 'ok' });
    const llm = createModelGuard({ store, now: () => T0 }).wrap(fake)!;
    expect(await asPerson(userId, () => llm.reply('a', ctx))).toBeNull();
    expect(await asPerson('nobody', () => llm.reply('a', ctx))).toBeNull(); // a person not in the store: nowhere to count
    expect(fake.replyCalls).toHaveLength(0);
  });

  it('a count that does not read as a whole number counts as spent (FAIL-SAFE)', async () => {
    const { store, userId } = memoryStore();
    store.get(userId)!.modelUse = { day: '2026-11-17', calls: 'many' as unknown as number, images: 0 };
    const fake = new FakeLlm({ reply: 'ok' });
    expect(await asPerson(userId, () => createModelGuard({ store, now: () => T0 }).wrap(fake)!.reply('a', ctx))).toBeNull();
    expect(fake.replyCalls).toHaveLength(0);
  });

  it('a new UTC day starts again at zero', async () => {
    const { store, userId } = memoryStore();
    let now = T0;
    const fake = new FakeLlm({ reply: 'ok' });
    const llm = createModelGuard({ store, env: { MODEL_CALLS_PER_PERSON_DAY: '1' }, now: () => now }).wrap(fake)!;
    expect(await asPerson(userId, () => llm.reply('a', ctx))).toBe('ok');
    expect(await asPerson(userId, () => llm.reply('b', ctx))).toBeNull();
    now = Date.parse('2026-11-18T00:00:01Z');
    expect(await asPerson(userId, () => llm.reply('c', ctx))).toBe('ok');
  });

  it('MODEL_CALLS_PER_PERSON_MINUTE: a burst is stopped, and allowed again a minute later', async () => {
    const { store, userId } = memoryStore();
    let now = T0;
    const fake = new FakeLlm({ reply: 'ok' });
    const llm = createModelGuard({ store, env: { MODEL_CALLS_PER_PERSON_MINUTE: '2' }, now: () => now }).wrap(fake)!;
    const burst = await asPerson(userId, async () => [await llm.reply('a', ctx), await llm.reply('b', ctx), await llm.reply('c', ctx)]);
    expect(burst).toEqual(['ok', 'ok', null]);
    expect(store.get(userId)!.modelUse!.calls).toBe(2); // the refused call was not counted for the day
    now += 60_001;
    expect(await asPerson(userId, () => llm.reply('d', ctx))).toBe('ok');
  });

  it('MODEL_IMAGES_PER_PERSON_DAY: photo reads have their own limit; text calls go on', async () => {
    const { store, userId } = memoryStore();
    const fake = new FakeLlm({ reply: 'ok', vision: { kind: 'other' } });
    const llm = createModelGuard({ store, env: { MODEL_IMAGES_PER_PERSON_DAY: '1' }, now: () => T0 }).wrap(fake)!;
    const img = [{ bytes: new Uint8Array([1, 2, 3]), contentType: 'image/jpeg' }];
    const out = await asPerson(userId, async () => [await llm.vision!(img, 'read'), await llm.vision!(img, 'read'), await llm.reply('a', ctx)]);
    expect(out).toEqual([{ kind: 'other' }, null, 'ok']);
    expect(store.get(userId)!.modelUse).toEqual({ day: '2026-11-17', calls: 2, images: 1 });
  });

  it('one operator line a day when a person reaches a limit, with no id, name or text', async () => {
    const { store, userId } = memoryStore();
    const lines: string[] = [];
    const llm = createModelGuard({ store, env: { MODEL_CALLS_PER_PERSON_DAY: '1' }, now: () => T0, log: (l) => lines.push(l) }).wrap(new FakeLlm({ reply: 'ok' }))!;
    await asPerson(userId, async () => { for (let i = 0; i < 5; i++) await llm.reply('secret words', ctx); });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/a person reached the daily limit of 1 model calls/);
    expect(lines[0]).not.toMatch(/u_quota|secret|Sam/);
  });

  it('calls made for no person (the scheduler, bank sync) are not counted to anyone', async () => {
    const { store, userId } = memoryStore();
    const fake = new FakeLlm({ reply: 'ok' });
    const llm = createModelGuard({ store, env: { MODEL_CALLS_PER_PERSON_DAY: '0' }, now: () => T0 }).wrap(fake)!;
    expect(currentPerson()).toBeUndefined();
    expect(await llm.reply('a', ctx)).toBe('ok');
    expect(store.get(userId)!.modelUse).toBeUndefined();
    expect(await asPerson(userId, () => llm.reply('a', ctx))).toBeNull(); // 0 allows none for a person
  });

  it('work a turn starts and that runs on after it (a find in the background) still counts for that person', async () => {
    const { store, userId } = memoryStore();
    const fake = new FakeLlm({ reply: 'ok', structured: { candidates: [] } });
    const llm = createModelGuard({ store, now: () => T0 }).wrap(fake)!;
    let later!: Promise<unknown>;
    await asPerson(userId, async () => { later = new Promise((r) => setTimeout(r, 5)).then(() => llm.structured!('read the page', 'page')); });
    expect(currentPerson()).toBeUndefined();
    await later;
    expect(store.get(userId)!.modelUse!.calls).toBe(1);
  });

  it('keeps the client\'s shape: a method the client lacks stays absent (no client that reads images appears)', () => {
    const { store } = memoryStore();
    const guard = createModelGuard({ store, now: () => T0 });
    const wrapped = guard.wrap(new FakeLlm({ reply: 'ok' }))!;
    expect(wrapped.vision).toBeUndefined();
    expect(wrapped.structured).toBeUndefined();
    expect(wrapped.categorise).toBeUndefined();
    expect(guard.wrap(null)).toBeNull();
  });
});

describe("B5: the person's count survives the router's own save at the end of the turn", () => {
  let dir: string;
  const open: SqliteStore[] = [];
  const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-model-quota-')); });
  afterEach(() => { for (const s of open.splice(0)) { try { s.close(); } catch { /* closed */ } } rmSync(dir, { recursive: true, force: true }); });

  async function turn(store: Store, llm: LlmClient) {
    const clock = createClock('2026-11-10T10:00:00Z');
    const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), library: createCategoryLibrary() };
    const { userId } = await onboardUser(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
    for (const q of store.require(userId).questions) q.status = 'answered';
    store.put(store.require(userId));
    await handleInbound(deps, { userId, text: 'is it normal to spend this much on food?', channel: 'simulator' });
    return userId;
  }

  it('in memory: after the turn the saved record holds every call the turn made', async () => {
    const store = createStore();
    const fake = new FakeLlm({ classify: null, reply: null });
    const userId = await turn(store, createModelGuard({ store, now: () => T0 }).wrap(fake)!);
    const made = fake.classifyCalls.length + fake.replyCalls.length;
    expect(made).toBeGreaterThanOrEqual(2);
    expect(store.require(userId).modelUse).toEqual({ day: '2026-11-17', calls: made, images: 0 });
  });

  it('on disk (SQLite, the server\'s store): reopened after the turn, the count is the number of calls made', async () => {
    const file = join(dir, 'stash.sqlite');
    const store = createSqliteStore({ file, env: KEY });
    open.push(store);
    const fake = new FakeLlm({ classify: null, reply: null });
    const userId = await turn(store, createModelGuard({ store, now: () => T0 }).wrap(fake)!);
    const made = fake.classifyCalls.length + fake.replyCalls.length;
    store.close();
    open.splice(0);
    const again = createSqliteStore({ file, env: KEY });
    open.push(again);
    expect(again.require(userId).modelUse).toEqual({ day: '2026-11-17', calls: made, images: 0 });
  });

  it('normal use is unchanged: the same turn with the guard gives the same replies as without it', async () => {
    const a = createStore();
    const b = createStore();
    const plain = new FakeLlm({ classify: null, reply: null });
    const guarded = new FakeLlm({ classify: null, reply: null });
    const ua = await turn(a, plain);
    const ub = await turn(b, createModelGuard({ store: b, now: () => T0 }).wrap(guarded)!);
    expect(b.require(ub).outbox.map((m) => m.text)).toEqual(a.require(ua).outbox.map((m) => m.text));
    expect(guarded.replyCalls.length).toBe(plain.replyCalls.length);
    expect(guarded.classifyCalls.length).toBe(plain.classifyCalls.length);
  });
});

/** A fake provider endpoint: OpenAI and xAI chat completions, Gemini generateContent. `status` per host. */
function providers(status: Record<string, number> = {}) {
  const calls: { host: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const host = new URL(url).host;
    calls.push({ host, body: JSON.parse(String(init.body)) });
    const code = status[host] ?? 200;
    if (code !== 200) return new Response('{"error":{"message":"key sk-secret is not valid"}}', { status: code });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'From the model.' } }], candidates: [{ content: { parts: [{ text: 'From Gemini.' }] } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl, count: (host: string) => calls.filter((c) => c.host === host).length };
}

describe('B5: the whole service per day, and a provider that answers 401 / 402 / 403 / 429', () => {
  it('MODEL_DAILY_CEILING: past it no request leaves, for anyone; one operator line at 80%; a new UTC day starts again', async () => {
    const { store } = memoryStore();
    const lines: string[] = [];
    let now = T0;
    const guard = createModelGuard({ store, env: { MODEL_DAILY_CEILING: '10' }, now: () => now, log: (l) => lines.push(l) });
    const p = providers();
    const llm = guard.wrap(createLlm({ OPENAI_API_KEY: 'sk-test' }, p.fetchImpl, () => {}, guard.gate))!;
    const out: (string | null)[] = [];
    for (let i = 0; i < 12; i++) out.push(await llm.reply('hi', ctx));
    expect(out.filter((x) => x !== null)).toHaveLength(10);
    expect(out.slice(10)).toEqual([null, null]);
    expect(p.calls).toHaveLength(10);
    expect(lines).toEqual(['[model] 8 of 10 model requests used today (UTC); at the limit every reply comes from the templates until tomorrow.']);
    now = Date.parse('2026-11-18T00:00:01Z');
    expect(await llm.reply('hi', ctx)).toBe('From the model.');
    expect(store.getMeta().model).toMatchObject({ day: '2026-11-18', requests: 1 });
  });

  it('401 from the first provider: it is skipped for an hour (the chain goes straight to the next), one line with its name and status only', async () => {
    const { store } = memoryStore();
    const lines: string[] = [];
    let now = T0;
    const guard = createModelGuard({ store, now: () => now, log: (l) => lines.push(l) });
    const p = providers({ 'api.openai.com': 401 });
    const llm = guard.wrap(createLlm({ LLM_PROVIDERS: 'openai,gemini', OPENAI_API_KEY: 'sk-test', GEMINI_API_KEY: 'g-test' }, p.fetchImpl, () => {}, guard.gate))!;
    expect(await llm.reply('hi', ctx)).toBe('From Gemini.');
    expect(await llm.reply('hi', ctx)).toBe('From Gemini.');
    expect(await llm.reply('hi', ctx)).toBe('From Gemini.');
    expect(p.count('api.openai.com')).toBe(1);
    expect(lines).toEqual(['[model] openai answered 401: openai is skipped for an hour. Check its key and account.']);
    now += AUTH_PAUSE_MS + 1;
    await llm.reply('hi', ctx);
    expect(p.count('api.openai.com')).toBe(2);
  });

  it('402 pauses for an hour too (Grok on the xAI endpoint)', async () => {
    const { store } = memoryStore();
    const lines: string[] = [];
    let now = T0;
    const guard = createModelGuard({ store, now: () => now, log: (l) => lines.push(l) });
    const p = providers({ 'api.x.ai': 402 });
    const llm = guard.wrap(createLlm({ LLM_PROVIDERS: 'xai', XAI_API_KEY: 'xai-test' }, p.fetchImpl, () => {}, guard.gate))!;
    expect(await llm.reply('hi', ctx)).toBeNull();
    expect(await llm.reply('hi', ctx)).toBeNull(); // a lone paused provider: null at once, no request
    expect(p.count('api.x.ai')).toBe(1);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\[model\] xai answered 402: xai is skipped for an hour/);
    expect(lines[0]).not.toMatch(/sk-|secret|key sk|not valid/);
    now += AUTH_PAUSE_MS + 1;
    await llm.reply('hi', ctx);
    expect(p.count('api.x.ai')).toBe(2);
  });

  it('403 or 429 caused by ONE person never pauses the provider for anyone, however many times', async () => {
    for (const code of [403, 429]) {
      const { store, userId } = memoryStore();
      const lines: string[] = [];
      const guard = createModelGuard({ store, now: () => T0, log: (l) => lines.push(l) });
      const p = providers({ 'api.x.ai': code });
      const llm = guard.wrap(createLlm({ LLM_PROVIDERS: 'xai', XAI_API_KEY: 'xai-test' }, p.fetchImpl, () => {}, guard.gate))!;
      for (let i = 0; i < SOFT_FAIL_STREAK * 3; i++) expect(await asPerson(userId, () => llm.reply('hi', ctx))).toBeNull();
      expect(p.count('api.x.ai'), String(code)).toBe(SOFT_FAIL_STREAK * 3); // every request still went: nothing was paused
      expect(lines).toEqual([]);
      expect(store.getMeta().model?.pausedUntilMs).toBeUndefined();
    }
  });

  it('403 / 429 in a row from two senders pauses the provider for a minute; a good answer between ends the run', async () => {
    const { store, userId } = memoryStore();
    const lines: string[] = [];
    let now = T0;
    const status: Record<string, number> = { 'api.x.ai': 429 };
    const guard = createModelGuard({ store, now: () => now, log: (l) => lines.push(l) });
    const p = providers(status);
    const llm = guard.wrap(createLlm({ LLM_PROVIDERS: 'xai', XAI_API_KEY: 'xai-test' }, p.fetchImpl, () => {}, guard.gate))!;
    // Four from one person, then a good answer: the run starts again.
    for (let i = 0; i < SOFT_FAIL_STREAK - 1; i++) await asPerson(userId, () => llm.reply('hi', ctx));
    status['api.x.ai'] = 200;
    expect(await llm.reply('hi', ctx)).toBe('From the model.');
    status['api.x.ai'] = 429;
    for (let i = 0; i < SOFT_FAIL_STREAK - 1; i++) await asPerson(userId, () => llm.reply('hi', ctx));
    expect(lines).toEqual([]);
    // The fifth in a row, from another sender (the service itself): now it is the provider, not one person.
    const before = p.count('api.x.ai');
    expect(await llm.reply('hi', ctx)).toBeNull();
    expect(lines).toEqual(['[model] xai answered 429: xai is skipped for a minute.']);
    expect(await llm.reply('hi', ctx)).toBeNull();
    expect(p.count('api.x.ai')).toBe(before + 1); // paused: no further request
    now += RATE_PAUSE_MS + 1;
    await llm.reply('hi', ctx);
    expect(p.count('api.x.ai')).toBe(before + 2);
  });

  it('a 500 or a timeout pauses nothing', async () => {
    const { store } = memoryStore();
    const lines: string[] = [];
    const guard = createModelGuard({ store, now: () => T0, log: (l) => lines.push(l) });
    const p = providers({ 'api.openai.com': 500 });
    const llm = guard.wrap(createLlm({ OPENAI_API_KEY: 'sk-test' }, p.fetchImpl, () => {}, guard.gate))!;
    await llm.reply('hi', ctx);
    await llm.reply('hi', ctx);
    expect(p.count('api.openai.com')).toBe(2);
    expect(lines).toEqual([]);
  });

  it('Claude: the SDK error\'s status is passed on (the number only)', async () => {
    const seen: number[] = [];
    const fetchImpl = (async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), { status: 401, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    const claude = createClaudeClient({ apiKey: 'sk-ant-test', model: 'claude-opus-5-5', fetchImpl, onStatus: (s) => seen.push(s) });
    expect(await claude.reply('hi', ctx)).toBeNull();
    expect(seen).toEqual([401]);
  });

  it('one start-up line lists the limits in force, numbers only', () => {
    const { store } = memoryStore();
    expect(createModelGuard({ store, env: {} }).startupLine()).toBe('Model limits: estimated model spend $0.10 per person per day and $5.00 per day in all (0 = no model), 150 calls and 10 photo reads per person per day, 50 calls per person per minute, 10000 provider requests per day in all (UTC days), the last fifth of each day\'s requests and spend for people under 40 calls that day; a provider answering 401/402 is skipped for an hour; after 5 answers of 403/429 in a row from 2 or more senders, for a minute.');
  });
});

describe('B6: the xAI request carries only fields xAI documents, and nothing that names the person', () => {
  it('the body is model, messages, temperature, max_completion_tokens (and response_format for JSON); no user, id or phone', async () => {
    const { store, userId } = memoryStore();
    const guard = createModelGuard({ store, now: () => T0 });
    const p = providers();
    const llm = guard.wrap(createLlm({ LLM_PROVIDERS: 'xai', XAI_API_KEY: 'xai-test', PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'xai' }, p.fetchImpl, () => {}, guard.gate))!;
    await asPerson(userId, async () => { await llm.reply('what can I spend?', ctx); await llm.classify('spent 5 on lunch', ctx); });
    expect(p.calls.every((c) => c.host === new URL(XAI_URL).host)).toBe(true);
    for (const c of p.calls) {
      for (const k of Object.keys(c.body)) expect(['model', 'messages', 'temperature', 'max_completion_tokens', 'response_format']).toContain(k);
      const text = JSON.stringify(c.body);
      for (const personal of [userId, ctx.profile.userId, ctx.profile.phone, '7700900123']) expect(text).not.toContain(personal);
    }
  });
});

describe('hardening round 2: a provider that times out or answers 5xx is paused by the gate, by the 403 / 429 rules', () => {
  it('five 503s in a row from two senders pause it for a minute; from one sender alone, never', async () => {
    const { store, userId } = memoryStore();
    const lines: string[] = [];
    let now = T0;
    const status: Record<string, number> = { 'api.x.ai': 503 };
    const guard = createModelGuard({ store, now: () => now, log: (l) => lines.push(l) });
    const p = providers(status);
    const llm = guard.wrap(createLlm({ LLM_PROVIDERS: 'xai', XAI_API_KEY: 'xai-test' }, p.fetchImpl, () => {}, guard.gate))!;
    for (let i = 0; i < SOFT_FAIL_STREAK * 2; i++) await asPerson(userId, () => llm.reply('hi', ctx));
    expect(lines).toEqual([]); // one person alone
    expect(p.count('api.x.ai')).toBe(SOFT_FAIL_STREAK * 2);
    const before = p.count('api.x.ai');
    expect(await llm.reply('hi', ctx)).toBeNull(); // a second sender (the service) on the same run
    expect(lines).toEqual(['[model] xai answered 503: xai is skipped for a minute.']);
    await llm.reply('hi', ctx);
    expect(p.count('api.x.ai')).toBe(before + 1);
    now += RATE_PAUSE_MS + 1;
    status['api.x.ai'] = 200;
    expect(await llm.reply('hi', ctx)).toBe('From the model.');
  });

  it('no answer (status 0) counts the same way, and a good answer between ends the run', () => {
    const { store } = memoryStore();
    const lines: string[] = [];
    const guard = createModelGuard({ store, now: () => T0, log: (l) => lines.push(l) });
    for (let i = 0; i < SOFT_FAIL_STREAK - 1; i++) asPerson(`u_${i % 2}`, () => guard.gate.status('openai', NO_ANSWER_STATUS));
    guard.gate.status('openai', 200);
    for (let i = 0; i < SOFT_FAIL_STREAK - 1; i++) asPerson(`u_${i % 2}`, () => guard.gate.status('openai', NO_ANSWER_STATUS));
    expect(lines).toEqual([]);
    asPerson('u_0', () => guard.gate.status('openai', NO_ANSWER_STATUS));
    expect(lines).toEqual(['[model] openai did not answer: openai is skipped for a minute.']);
    expect(guard.gate.allow('openai')).toBe(false);
  });

  it('the OpenAI-shaped adapter (Grok, OpenAI) reports a timeout as 0, once; an answer is reported as its status', async () => {
    const seen: number[] = [];
    const hang = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })) as unknown as typeof fetch;
    const slow = createOpenAiClient({ apiKey: 'sk-test', model: 'gpt-test', fetchImpl: hang, timeoutMs: 20, onStatus: (s) => seen.push(s) });
    expect(await slow.reply('hi', ctx)).toBeNull();
    expect(seen).toEqual([0]);
    const down = createOpenAiClient({ apiKey: 'sk-test', model: 'gpt-test', fetchImpl: (async () => { throw new Error('ECONNRESET'); }) as unknown as typeof fetch, onStatus: (s) => seen.push(s) });
    expect(await down.reply('hi', ctx)).toBeNull();
    expect(seen).toEqual([0, 0]);
    const ok = createOpenAiClient({ apiKey: 'sk-test', model: 'gpt-test', fetchImpl: providers({ 'api.openai.com': 502 }).fetchImpl, onStatus: (s) => seen.push(s) });
    expect(await ok.reply('hi', ctx)).toBeNull();
    expect(seen).toEqual([0, 0, 502]);
  });

  it('Gemini reports a timeout as 0 too', async () => {
    const seen: number[] = [];
    const hang = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })) as unknown as typeof fetch;
    const g = createGeminiClient({ apiKey: 'g-test', model: 'gemini-test', fetchImpl: hang, timeoutMs: 20, onStatus: (s) => seen.push(s) });
    expect(await g.reply('hi', ctx)).toBeNull();
    expect(seen).toEqual([0]);
  });

  it('Claude: a connection error (no status) is reported as 0', async () => {
    const seen: number[] = [];
    const fetchImpl = (async () => { throw new Error('ECONNRESET'); }) as unknown as typeof fetch;
    const claude = createClaudeClient({ apiKey: 'sk-ant-test', model: 'claude-opus-5-5', fetchImpl, onStatus: (s) => seen.push(s) });
    expect(await claude.reply('hi', ctx)).toBeNull();
    expect(seen.at(-1)).toBe(0);
  });
});
