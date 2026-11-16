// Security run S2.1 (P1): only confirmed providers are ever called. PROVIDER_GUARD=1 with CONFIRMED_PROVIDERS: a model provider with a
// key that is not on the list is never built (text or vision), the fallback order skips it, one start-up line names it (names only),
// and Parallel is off unless confirmed. Guard off: exactly the base behaviour. Mocked transports only.
import { describe, expect, it } from 'vitest';
import { configuredProviders, createLlm, unconfirmedProviders } from '../src/brain/llm';
import { confirmedProviders, providerAllowed, providerGuardOn } from '../src/features';
import { searchKey } from '../src/search/quota';
import type { CategoriseItem, ChatContext, VisionImage } from '../src/types';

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

const GEMINI_KEY = 'gem-key-guard-0001';
const XAI_KEY = 'xai-key-guard-0002';
const OPENAI_KEY = 'sk-guard-0003';

/** Answers like OpenAI / xAI / Gemini, and records each URL called. */
function transport() {
  const urls: string[] = [];
  const fn = (async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    urls.push(url);
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.includes('generativelanguage')) return ok({ candidates: [{ content: { parts: [{ text: '{"intent":{"type":"help"},"confidence":0.8}' }] } }] });
    return ok({ choices: [{ message: { content: '{"intent":{"type":"help"},"confidence":0.8}' }, finish_reason: 'stop' }] });
  }) as typeof fetch;
  return { fn, urls };
}

const image: VisionImage = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), contentType: 'image/jpeg' } as VisionImage;
const items: CategoriseItem[] = [{ key: 'tesco', example: 'TESCO STORES 1', direction: 'out', country: 'GB' }];

/** Every call a client can make: classify, reply, categorise, structured and vision (the photo). */
async function everyTopic(env: Record<string, string>): Promise<{ urls: string[]; warned: string[]; client: boolean }> {
  const t = transport();
  const warned: string[] = [];
  const llm = createLlm(env, t.fn, (l) => warned.push(l));
  if (llm) {
    await llm.classify('what can I spend today', ctx);
    await llm.reply('is it worth getting a coffee machine', ctx);
    await llm.categorise?.(items);
    await llm.structured?.('Reply with JSON.', 'air fryer');
    await llm.vision?.([image], 'Read this receipt.');
  }
  return { urls: t.urls, warned, client: llm !== null };
}

describe('S2.1 the switch and the list', () => {
  it('PROVIDER_GUARD is on only when exactly "1"', () => {
    for (const v of [undefined, '', '0', 'true', 'yes', ' 1', '1 ']) expect(providerGuardOn({ PROVIDER_GUARD: v })).toBe(false);
    expect(providerGuardOn({ PROVIDER_GUARD: '1' })).toBe(true);
  });

  it('CONFIRMED_PROVIDERS reads names in any case, ignores anything else, and an empty or unreadable list confirms nothing', () => {
    expect([...confirmedProviders({ CONFIRMED_PROVIDERS: ' XAI , parallel,grok,' })].sort()).toEqual(['parallel', 'xai']);
    for (const v of [undefined, '', ' , ', 'sk-live-abc', 'all', '*']) expect(confirmedProviders({ CONFIRMED_PROVIDERS: v }).size).toBe(0);
    // FAIL-SAFE: guard on and no readable list = nothing may be called.
    expect(providerAllowed({ PROVIDER_GUARD: '1' }, 'openai')).toBe(false);
    expect(providerAllowed({ PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: '' }, 'parallel')).toBe(false);
    // Guard off: everything is allowed, whatever the list says.
    expect(providerAllowed({ CONFIRMED_PROVIDERS: 'xai' }, 'gemini')).toBe(true);
  });
});

describe('S2.1 model providers', () => {
  it('a Gemini key with CONFIRMED_PROVIDERS=xai makes no Gemini call in any topic or for any photo', async () => {
    const env = {
      PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'xai', MEDIA_ENABLED: '1',
      GEMINI_API_KEY: GEMINI_KEY, XAI_API_KEY: XAI_KEY, LLM_PROVIDERS: 'gemini,xai',
    };
    const run = await everyTopic(env);
    expect(run.client).toBe(true);
    expect(run.urls.length).toBeGreaterThanOrEqual(5); // every topic was asked (of xAI)
    expect(run.urls.filter((u) => u.includes('generativelanguage'))).toEqual([]);
    expect(run.urls.every((u) => u.includes('api.x.ai'))).toBe(true);
  });

  it('a Gemini key alone, not confirmed: no client at all (rules and templates), no call, one line naming it and no key', async () => {
    const run = await everyTopic({ PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'xai', MEDIA_ENABLED: '1', GEMINI_API_KEY: GEMINI_KEY });
    expect(run.client).toBe(false);
    expect(run.urls).toEqual([]);
    expect(run.warned).toHaveLength(1);
    expect(run.warned[0]).toContain('gemini');
    expect(run.warned[0]).toContain('not confirmed, not used');
    expect(run.warned[0]).not.toContain(GEMINI_KEY);
  });

  it('the fallback order in LLM_PROVIDERS skips unconfirmed names, keeping the rest in order', () => {
    const env = {
      PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'openai,xai',
      GEMINI_API_KEY: GEMINI_KEY, XAI_API_KEY: XAI_KEY, OPENAI_API_KEY: OPENAI_KEY, LLM_PROVIDERS: 'gemini,xai,openai',
    };
    expect(configuredProviders(env)).toEqual(['xai', 'openai']);
    expect(unconfirmedProviders(env)).toEqual(['gemini']);
    // Unset LLM_PROVIDERS: the one provider is the first CONFIRMED one with a key (openai, claude, gemini, xai order).
    const { LLM_PROVIDERS: _l, ...noList } = env;
    expect(configuredProviders({ ...noList, CONFIRMED_PROVIDERS: 'xai' })).toEqual(['xai']);
  });

  it('with the guard on and an empty list, no provider is used and every key is named once', () => {
    const env = { PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: '', GEMINI_API_KEY: GEMINI_KEY, OPENAI_API_KEY: OPENAI_KEY };
    const warned: string[] = [];
    expect(createLlm(env, transport().fn, (l) => warned.push(l))).toBeNull();
    expect(configuredProviders(env)).toEqual([]);
    expect(warned).toHaveLength(1);
    expect(warned[0]).toMatch(/openai, gemini: not confirmed, not used/);
    expect(warned.join(' ')).not.toContain(OPENAI_KEY);
  });

  it('guard off: identical to the base (the list is ignored, no new line, the same provider and calls)', async () => {
    const base = { MEDIA_ENABLED: '1', GEMINI_API_KEY: GEMINI_KEY, XAI_API_KEY: XAI_KEY, LLM_PROVIDERS: 'gemini,xai' };
    const baseline = await everyTopic(base);
    expect(baseline.urls.filter((u) => u.includes('generativelanguage')).length).toBeGreaterThanOrEqual(5);
    const extras: Record<string, string>[] = [{ CONFIRMED_PROVIDERS: 'xai' }, { PROVIDER_GUARD: 'true', CONFIRMED_PROVIDERS: 'xai' }, { PROVIDER_GUARD: '0' }];
    for (const extra of extras) {
      const env = { ...base, ...extra };
      expect(configuredProviders(env)).toEqual(['gemini', 'xai']);
      expect(unconfirmedProviders(env)).toEqual([]);
      const run = await everyTopic(env);
      expect(run.warned).toEqual(baseline.warned);
      expect(run.urls).toEqual(baseline.urls);
    }
  });
});

describe('S2.1 Parallel', () => {
  const on = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'par-key-0004' };
  it('not on the list with the guard on: search answers as it does with no Parallel key', () => {
    expect(searchKey({ ...on, PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'xai' })).toBeNull();
    expect(searchKey({ ...on, PROVIDER_GUARD: '1' })).toBeNull();
  });
  it('confirmed, or the guard off: the key as before', () => {
    expect(searchKey({ ...on, PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'xai,parallel' })).toBe('par-key-0004');
    expect(searchKey(on)).toBe('par-key-0004');
    expect(searchKey({ ...on, CONFIRMED_PROVIDERS: 'xai' })).toBe('par-key-0004');
  });
});
