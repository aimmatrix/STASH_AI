// Spend caps (19 Nov 2026): money ceilings on the model, per person and for the whole service per UTC day, from each answer's real
// token counts (brain/modelQuota.ts gate.usage, brain/modelPrices.ts spendNanoUsd). Checked before a call, recorded after it. Mocked
// fetch only: no request reaches a real model.
import { describe, expect, it } from 'vitest';
import { createLlm } from '../src/brain/llm';
import { asPerson, createModelGuard, modelCapReached, type ModelStore } from '../src/brain/modelQuota';
import { DEAREST_PRICE, spendNanoUsd } from '../src/brain/modelPrices';
import { MODEL_LIMIT_DEFAULTS, MODEL_SPEND_DEFAULTS, SEARCH_LIMIT_DEFAULTS, modelSpendLimits } from '../src/features';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createWaitlist } from '../src/server/waitlist';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import type { ChatContext, ModelMeta, UserState } from '../src/types';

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

const T0 = Date.parse('2026-11-19T10:00:00Z');
const DAY = '2026-11-19';
/** Every mocked answer: 10,000 input tokens and nothing else, $0.0025 on gemini-3.1-flash-lite ($0.25 per 1M). */
const TOKENS = { input: 10_000, cached: 0, output: 0, thought: 0 };
const ONE = 2_500_000; // nano-dollars

function provider() {
  let n = 0;
  const fetchImpl = (async () => {
    n += 1;
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '{"ok":true}' }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: TOKENS.input, candidatesTokenCount: 0, thoughtsTokenCount: 0, totalTokenCount: TOKENS.input },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { fetchImpl, count: () => n };
}

function memoryStore(ids: string[] = ['u_a', 'u_b']) {
  const users = new Map<string, UserState>();
  for (const id of ids) users.set(id, { profile: { userId: id } } as unknown as UserState);
  let meta: { model?: ModelMeta } = {};
  const store = {
    failPutAt: 0,
    puts: 0,
    get: (id: string) => users.get(id),
    put(s: UserState) { store.puts += 1; if (store.puts === store.failPutAt) throw new Error('disk full'); users.set(s.profile.userId, s); },
    getMeta: () => ({ ...meta }),
    setMeta(patch: { model: ModelMeta }) { meta = { ...meta, ...patch }; },
    setModel(m: ModelMeta) { meta = { model: m }; },
  };
  return store satisfies ModelStore;
}

function world(env: Record<string, string>, o: { model?: string; ids?: string[] } = {}) {
  const store = memoryStore(o.ids);
  const lines: string[] = [];
  const clock = { t: T0 };
  const guard = createModelGuard({ store, env, now: () => clock.t, log: (l) => lines.push(l) });
  const p = provider();
  const llm = guard.wrap(createLlm({ GEMINI_API_KEY: 'k', ...(o.model ? { GEMINI_MODEL: o.model } : {}) }, p.fetchImpl, () => {}, guard.gate))!;
  const ask = (who?: string) => (who ? asPerson(who, () => llm.reply('hi', ctx)) : llm.reply('hi', ctx));
  return { store, lines, clock, guard, p, llm, ask };
}

describe('the spend ceilings read from the environment (features.ts modelSpendLimits)', () => {
  it('defaults in nano-dollars; a plain decimal overrides; 0 is allowed; anything else keeps the default', () => {
    expect(MODEL_SPEND_DEFAULTS).toEqual({ MODEL_SPEND_PER_PERSON_DAY_USD: 0.1, MODEL_DAILY_SPEND_USD: 5 });
    expect(modelSpendLimits({})).toEqual({ MODEL_SPEND_PER_PERSON_DAY_USD: 100_000_000, MODEL_DAILY_SPEND_USD: 5_000_000_000 });
    expect(modelSpendLimits({ MODEL_SPEND_PER_PERSON_DAY_USD: '0.05', MODEL_DAILY_SPEND_USD: '12.5' }))
      .toEqual({ MODEL_SPEND_PER_PERSON_DAY_USD: 50_000_000, MODEL_DAILY_SPEND_USD: 12_500_000_000 });
    expect(modelSpendLimits({ MODEL_DAILY_SPEND_USD: ' 2 ' }).MODEL_DAILY_SPEND_USD).toBe(2_000_000_000);
    expect(modelSpendLimits({ MODEL_SPEND_PER_PERSON_DAY_USD: '0', MODEL_DAILY_SPEND_USD: '0.0' })).toEqual({ MODEL_SPEND_PER_PERSON_DAY_USD: 0, MODEL_DAILY_SPEND_USD: 0 });
    for (const bad of ['', ' ', '-1', '1e3', '$5', '.5', '5.', '5,00', 'lots', '0.1234567', '1000000', 'NaN', 'Infinity']) {
      expect(modelSpendLimits({ MODEL_DAILY_SPEND_USD: bad }).MODEL_DAILY_SPEND_USD, bad).toBe(5_000_000_000);
    }
  });

  it('the defaults fit a heavy ordinary day with room, and cap a person hammering it near $0.15 (figures in features.ts)', () => {
    const reply = 0.0025 + 0.0004; // an open reply at 10,000 tokens and its classify
    const find = 0.0125;
    const photo = 0.0015;
    const heavy = 10 * reply + 2 * find + 3 * photo; // 30 texts, a third reaching the model, two finds, three photos
    expect(heavy).toBeLessThan(MODEL_SPEND_DEFAULTS.MODEL_SPEND_PER_PERSON_DAY_USD * 0.7);
    // A day of the most finds allowed still fits, with chat on top.
    expect(SEARCH_LIMIT_DEFAULTS.SEARCH_PER_PERSON_DAY * find + 10 * reply).toBeLessThan(MODEL_SPEND_DEFAULTS.MODEL_SPEND_PER_PERSON_DAY_USD);
    // The worst case: the ceiling, then two finds' page reads already in flight and a reply.
    expect(MODEL_SPEND_DEFAULTS.MODEL_SPEND_PER_PERSON_DAY_USD + 2 * find + reply).toBeLessThan(0.15);
    // The heavy day's calls (about 90) fit the per-person call count; two finds at once (42) fit the minute.
    expect(10 * 2 + 2 * 21 + 3 + 20).toBeLessThan(MODEL_LIMIT_DEFAULTS.MODEL_CALLS_PER_PERSON_DAY);
    expect(2 * 21 + 6).toBeLessThanOrEqual(MODEL_LIMIT_DEFAULTS.MODEL_CALLS_PER_PERSON_MINUTE);
    // The service's day: about 80 heavy days.
    expect(Math.floor(MODEL_SPEND_DEFAULTS.MODEL_DAILY_SPEND_USD / heavy)).toBeGreaterThanOrEqual(75);
  });
});

describe('MODEL_SPEND_PER_PERSON_DAY_USD', () => {
  it('stops that person and not another; the answer that crosses it is delivered and the next call is not made', async () => {
    const w = world({ MODEL_SPEND_PER_PERSON_DAY_USD: '0.006' });
    // 0, then 0.0025, then 0.005 are under 0.006: three calls; the third crosses it (0.0075) and is still delivered.
    for (let i = 0; i < 3; i++) expect(await w.ask('u_a')).toBe('{"ok":true}');
    expect(w.p.count()).toBe(3);
    expect(w.store.get('u_a')!.modelUse).toMatchObject({ day: DAY, calls: 3, nanoUsd: 3 * ONE });
    expect(await w.ask('u_a')).toBeNull();
    expect(w.p.count()).toBe(3); // no request left
    expect(w.store.get('u_a')!.modelUse!.calls).toBe(3); // a refused call is not counted
    // Another person is untouched; so is the service.
    expect(await w.ask('u_b')).not.toBeNull();
    expect(await w.ask()).not.toBeNull();
    expect(w.p.count()).toBe(5);
    expect(w.store.getMeta().model).toMatchObject({ spendNanoUsd: 5 * ONE });
    // One operator line, numbers only, no id.
    expect(w.lines).toEqual(['[model] a person reached the daily limit of $0.006 of model spend (UTC day); their replies come from the templates until tomorrow.']);
  });

  it('a new UTC day starts again', async () => {
    const w = world({ MODEL_SPEND_PER_PERSON_DAY_USD: '0.0025' });
    expect(await w.ask('u_a')).not.toBeNull();
    expect(await w.ask('u_a')).toBeNull();
    w.clock.t = Date.parse('2026-11-20T00:00:01Z');
    expect(await w.ask('u_a')).not.toBeNull();
    expect(w.store.get('u_a')!.modelUse).toEqual({ day: '2026-11-20', calls: 1, images: 0, nanoUsd: ONE });
  });

  it('"0" switches the model off for every person; calls outside any person still go', async () => {
    const w = world({ MODEL_SPEND_PER_PERSON_DAY_USD: '0' });
    expect(await w.ask('u_a')).toBeNull();
    expect(await w.ask('u_b')).toBeNull();
    expect(w.p.count()).toBe(0);
    expect(await w.ask()).not.toBeNull(); // the scheduler, bank sync
  });

  it('a find\'s calls made after the turn count against the person who asked', async () => {
    const w = world({});
    let later!: Promise<unknown>;
    await asPerson('u_a', async () => { later = new Promise((r) => setTimeout(r, 5)).then(() => w.llm.structured!('read the page', 'page')); });
    await later;
    expect(w.store.get('u_a')!.modelUse).toMatchObject({ calls: 1, nanoUsd: ONE });
    expect(w.store.get('u_b')!.modelUse).toBeUndefined();
  });

  it('a spend that cannot be saved still counts (SAFE DIRECTION): the next call is not made', async () => {
    const w = world({ MODEL_SPEND_PER_PERSON_DAY_USD: '0.0025' });
    w.store.failPutAt = 2; // put 1 = the call's count, saved before it; put 2 = its spend, after it
    expect(await w.ask('u_a')).not.toBeNull(); // the answer is never changed by metering
    expect(w.store.get('u_a')!.modelUse!.nanoUsd).toBeUndefined(); // not saved...
    expect(await w.ask('u_a')).toBeNull(); // ...but still counted
    expect(w.p.count()).toBe(1);
  });

  it('a stored spend that does not read as a whole number counts as reached', async () => {
    const w = world({});
    w.store.get('u_a')!.modelUse = { day: DAY, calls: 0, images: 0, nanoUsd: 'lots' as unknown as number };
    expect(await w.ask('u_a')).toBeNull();
    expect(w.p.count()).toBe(0);
  });

  it('a model with no price counts at the dearest price in the table, never at zero', async () => {
    const dear = spendNanoUsd({ model: 'gemini-flash-latest', ...TOKENS }, DAY);
    expect(dear).toBe(Math.round(TOKENS.input * DEAREST_PRICE.input * 1000));
    expect(dear).toBeGreaterThan(ONE);
    // $0.01 allows four priced answers, but one unpriced answer ($0.015 at the dearest input price) crosses it.
    const w = world({ MODEL_SPEND_PER_PERSON_DAY_USD: '0.01' }, { model: 'gemini-flash-latest' });
    expect(await w.ask('u_a')).not.toBeNull();
    expect(await w.ask('u_a')).toBeNull();
    expect(w.store.get('u_a')!.modelUse!.nanoUsd).toBe(dear);
    // The operator's priced estimate still calls it unpriced; the ceiling's figure counts it.
    const today = w.guard.usageToday();
    expect(today).toMatchObject({ unpricedCalls: 1, estimatedUsd: null });
    expect(today.ceilings!.spendUsd.used).toBeCloseTo(dear / 1e9, 6);
  });

  it('the request-count limits still work beside the money ones', async () => {
    const calls = world({ MODEL_CALLS_PER_PERSON_DAY: '2' });
    expect(await calls.ask('u_a')).not.toBeNull();
    expect(await calls.ask('u_a')).not.toBeNull();
    expect(await calls.ask('u_a')).toBeNull(); // $0.005 of $0.10: the call count stopped it
    const ceiling = world({ MODEL_DAILY_CEILING: '1' });
    expect(await ceiling.ask('u_a')).not.toBeNull();
    expect(await ceiling.ask('u_b')).toBeNull();
    expect(ceiling.p.count()).toBe(1);
  });

  it('modelCapReached (the once-a-day notice) sees the spend ceiling', () => {
    const state = { profile: { userId: 'u_a' }, modelUse: { day: DAY, calls: 1, images: 0, nanoUsd: 100_000_000 } } as unknown as UserState;
    const none = { getMeta: () => ({}) };
    expect(modelCapReached(state, none, T0, {})).toBe(true);
    expect(modelCapReached(state, none, T0, { MODEL_SPEND_PER_PERSON_DAY_USD: '0.2' })).toBe(false);
    expect(modelCapReached({ ...state, modelUse: undefined }, { getMeta: () => ({ model: { day: DAY, requests: 1, spendNanoUsd: 5_000_000_000 } }) }, T0, {})).toBe(true);
    expect(modelCapReached({ ...state, modelUse: undefined }, none, T0, { MODEL_DAILY_SPEND_USD: '0' })).toBe(true);
  });
});

describe('MODEL_DAILY_SPEND_USD', () => {
  it('stops everyone (people, the scheduler, bank sync); one line at 80% and one when reached; a new UTC day starts again', async () => {
    const w = world({ MODEL_DAILY_SPEND_USD: '0.006' });
    expect(await w.ask('u_a')).not.toBeNull(); // 0.0025
    expect(w.lines).toEqual([]);
    expect(await w.ask()).not.toBeNull(); // 0.005: past 80% (0.0048)
    expect(w.lines).toEqual(['[model] about $0.0050 of the $0.006 daily model spend used today (UTC); at the limit every reply comes from the templates until tomorrow.']);
    expect(await w.ask('u_b')).not.toBeNull(); // 0.0075: crosses it, still delivered
    expect(w.lines[1]).toBe('[model] the $0.006 daily model spend was reached today (UTC), about $0.0075; every reply comes from the templates until tomorrow.');
    for (const who of ['u_a', 'u_b', undefined]) expect(await w.ask(who)).toBeNull();
    expect(w.p.count()).toBe(3);
    expect(w.lines).toHaveLength(2);
    expect(w.store.getMeta().model!.requests).toBe(3); // a refused call takes no request from the day
    w.clock.t = Date.parse('2026-11-20T00:00:01Z');
    expect(await w.ask('u_a')).not.toBeNull();
    expect(w.store.getMeta().model).toMatchObject({ day: '2026-11-20', spendNanoUsd: ONE });
  });

  it('"0" switches the model off for everyone', async () => {
    const w = world({ MODEL_DAILY_SPEND_USD: '0' });
    for (const who of ['u_a', undefined]) expect(await w.ask(who)).toBeNull();
    expect(w.p.count()).toBe(0);
    expect(w.lines).toEqual([]);
  });

  it('a stored spend that does not read counts as reached; a spend that cannot be saved still counts', async () => {
    const bad = world({});
    bad.store.setModel({ day: DAY, requests: 0, spendNanoUsd: 'x' as unknown as number });
    expect(await bad.ask()).toBeNull();
    expect(bad.p.count()).toBe(0);

    const w = world({ MODEL_DAILY_SPEND_USD: '0.0025' });
    const setMeta = w.store.setMeta;
    let n = 0;
    w.store.setMeta = (patch) => { n += 1; if (n === 2) throw new Error('disk full'); setMeta(patch); }; // 1 = the request, 2 = the spend
    expect(await w.ask()).not.toBeNull();
    expect(w.store.getMeta().model!.spendNanoUsd).toBeUndefined();
    expect(await w.ask('u_a')).toBeNull(); // still counted
    expect(w.p.count()).toBe(1);
    expect(w.guard.usageToday().ceilings!.spendUsd).toMatchObject({ used: 0.0025, left: 0 });
  });

  it('before any spend is stored, the day\'s priced usage counts (a deploy mid-day does not start the spend at zero)', async () => {
    const w = world({ MODEL_DAILY_SPEND_USD: '0.003' });
    w.store.setModel({ day: DAY, requests: 1, usage: { reply: { calls: 1, input: 0, cached: 0, output: 0, thought: 0, costNanoUsd: 3_000_000, unpricedCalls: 0 } } });
    expect(await w.ask()).toBeNull();
  });

  it('the reserve for light users still works, for requests and for spend', async () => {
    // Spend: $1 a day, $0.85 used, so only the last fifth is left: a person past 40 calls today waits, a light one does not.
    const s = world({ MODEL_DAILY_SPEND_USD: '1' });
    s.store.setModel({ day: DAY, requests: 0, spendNanoUsd: 850_000_000 });
    s.store.get('u_a')!.modelUse = { day: DAY, calls: 40, images: 0 };
    expect(await s.ask('u_a')).toBeNull();
    expect(await s.ask('u_b')).not.toBeNull();
    // Requests: the same, by MODEL_DAILY_CEILING.
    const r = world({ MODEL_DAILY_CEILING: '10' });
    r.store.setModel({ day: DAY, requests: 8 });
    r.store.get('u_a')!.modelUse = { day: DAY, calls: 40, images: 0 };
    expect(await r.ask('u_a')).toBeNull();
    expect(await r.ask('u_b')).not.toBeNull();
    // Under the reserve, a heavy person is answered as before.
    const fine = world({ MODEL_DAILY_SPEND_USD: '1' });
    fine.store.setModel({ day: DAY, requests: 0, spendNanoUsd: 700_000_000 });
    fine.store.get('u_a')!.modelUse = { day: DAY, calls: 40, images: 0 };
    expect(await fine.ask('u_a')).not.toBeNull();
  });

  it('room() (asked before a find spends a Parallel request) says no once either spend ceiling is reached', async () => {
    const w = world({ MODEL_SPEND_PER_PERSON_DAY_USD: '0.0025', MODEL_DAILY_SPEND_USD: '0.005' });
    expect(asPerson('u_a', () => w.llm.room!(21))).toBe(true);
    await w.ask('u_a');
    expect(asPerson('u_a', () => w.llm.room!(1))).toBe(false);
    expect(asPerson('u_b', () => w.llm.room!(1))).toBe(true);
    await w.ask('u_b');
    expect(asPerson('u_b', () => w.llm.room!(1))).toBe(false);
    expect(w.llm.room!(1)).toBe(false);
  });
});

describe('what the operator sees', () => {
  it('the start-up line names the money ceilings', () => {
    const line = createModelGuard({ store: memoryStore(), env: {} }).startupLine();
    expect(line).toMatch(/^Model limits: estimated model spend \$0\.10 per person per day and \$5\.00 per day in all \(0 = no model\), 400 calls/);
    expect(createModelGuard({ store: memoryStore(), env: { MODEL_SPEND_PER_PERSON_DAY_USD: '0.05', MODEL_DAILY_SPEND_USD: '12.5' } }).startupLine())
      .toContain('$0.05 per person per day and $12.50 per day in all');
  });

  it('the detailed health view shows each ceiling, what is used and what is left (service figures only)', async () => {
    const w = world({});
    await w.ask('u_a');
    const HEALTH_SECRET = 'health-secret-0123456789';
    const app = await buildServer({
      store: createStore(), clock: createClock('2026-11-19T10:00:00Z'), webDir: '/nonexistent', waitlist: createWaitlist(), handlers: {} as AppHandlers,
      env: { HEALTH_SECRET }, health: { modelToday: () => w.guard.usageToday() },
    });
    expect((await app.inject({ method: 'GET', url: '/api/health' })).json()).not.toHaveProperty('modelToday');
    const res = await app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } });
    const body = res.json() as { modelToday: { ceilings: Record<string, unknown> } };
    expect(body.modelToday.ceilings).toEqual({
      spendUsd: { limit: 5, used: 0.0025, left: 4.9975, warnAt: 4 },
      requests: { limit: 20_000, used: 1, left: 19_999 },
      perPerson: { spendUsd: 0.1, calls: 400, images: 20, callsPerMinute: 60 },
      summary: 'ceilings today (UTC 2026-11-19): spend about $0.0025 of $5.00 (about $4.9975 left), 1 of 20000 provider requests (19999 left); per person $0.10, 400 calls, 20 photo reads a day and 60 calls a minute',
    });
    expect(res.body).not.toMatch(/u_a|u_b/);
    await app.close();
  });
});
