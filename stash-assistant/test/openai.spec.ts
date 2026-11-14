import { describe, expect, it } from 'vitest';
import { createLlm } from '../src/brain/llm';
import { CATEGORISE_PROMPT } from '../src/brain/gemini';
import { DEFAULT_OPENAI_MODEL, createOpenAiClient } from '../src/brain/openai';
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
  recent: [{ from: 'user', text: 'hi' }, { from: 'stash', text: 'Hi Sam' }],
};

const KEY = 'sk-test-openai';
function fake(content: string | null, status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

describe('OpenAI client', () => {
  it('classify sends JSON mode with the bearer key and parses the intent', async () => {
    const f = fake('{"intent":{"type":"set_goal","name":"Italy","target":50000},"confidence":0.9}');
    const llm = createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: f.fetchImpl });
    const r = await llm.classify('save £500 so I can go to Italy', ctx);
    expect(r).toEqual({ intent: { type: 'set_goal', name: 'Italy', target: 50000 }, confidence: 0.9, source: 'llm' });
    expect(f.calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
    expect((f.calls[0].init.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`);
    const body = JSON.parse(f.calls[0].init.body as string);
    expect(body).toMatchObject({ model: 'gpt-4o-mini', response_format: { type: 'json_object' } });
    expect(body.messages[0].content).toContain('CONTEXT:');
    expect(body.messages[1]).toEqual({ role: 'user', content: 'save £500 so I can go to Italy' });
  });

  it('reply is plain text; failures, empty answers and timeouts give null', async () => {
    const ok = fake('  You have £32 today.  ');
    expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: ok.fetchImpl }).reply('today?', ctx)).toBe('You have £32 today.');
    expect(JSON.parse(ok.calls[0].init.body as string).response_format).toBeUndefined();
    expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: fake('x', 401).fetchImpl }).reply('hi', ctx)).toBeNull();
    expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: fake('').fetchImpl }).reply('hi', ctx)).toBeNull();
    expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: fake('not json').fetchImpl }).classify('hi', ctx)).toBeNull();
    const hang = (() => new Promise(() => {})) as unknown as typeof fetch;
    expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: hang, timeoutMs: 20 }).reply('hi', ctx)).toBeNull();
  });

  it('createLlm prefers OpenAI, then Gemini, then nothing', async () => {
    const f = fake('hello');
    const llm = createLlm({ OPENAI_API_KEY: KEY, GEMINI_API_KEY: 'g' }, f.fetchImpl);
    await llm!.reply('hi', ctx);
    expect(f.calls[0].url).toContain('api.openai.com');
    expect(JSON.parse(f.calls[0].init.body as string).model).toBe(DEFAULT_OPENAI_MODEL);
    const g = fake('hello');
    await createLlm({ GEMINI_API_KEY: 'g' }, g.fetchImpl)!.reply('hi', ctx);
    expect(g.calls[0].url).toContain('generativelanguage.googleapis.com');
    expect(createLlm({})).toBeNull();
  });

  describe('categorise', () => {
    const items = [
      { key: 'tesco', example: 'TESCO STORES 1234', direction: 'out' as const, country: 'GB' as const },
      { key: 'chicken republic', example: 'CHICKEN REPUBLIC LEKKI', direction: 'out' as const, country: 'NG' as const },
    ];

    it('sends JSON mode with the shared categorise prompt and parses the items', async () => {
      const f = fake('{"items":[{"key":"tesco","category":"Food","kind":"merchant","confidence":0.95},'
        + '{"key":"chicken republic","category":"Food","kind":"merchant","confidence":0.9}]}');
      const llm = createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: f.fetchImpl });
      expect(typeof llm.categorise).toBe('function');
      const r = await llm.categorise!(items);
      expect(r).toEqual([
        { key: 'tesco', category: 'Food', kind: 'merchant', confidence: 0.95 },
        { key: 'chicken republic', category: 'Food', kind: 'merchant', confidence: 0.9 },
      ]);
      const body = JSON.parse(String(f.calls[0].init.body));
      expect(f.calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
      expect(body.response_format).toEqual({ type: 'json_object' });
      expect(body.messages[0]).toEqual({ role: 'system', content: CATEGORISE_PROMPT });
      expect(JSON.parse(body.messages[1].content)).toEqual({ items });
      expect(body.max_completion_tokens).toBe(60 * items.length + 200);
    });

    it('returns [] for no items without calling the API, and null on a malformed or failed reply', async () => {
      const none = fake('{"items":[]}');
      expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: none.fetchImpl }).categorise!([])).toEqual([]);
      expect(none.calls).toHaveLength(0);
      for (const bad of ['not json at all', '{"items":"nope"}', null]) {
        const f = fake(bad);
        expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: f.fetchImpl }).categorise!(items)).toBeNull();
      }
      const down = fake('{"items":[]}', 500);
      expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: down.fetchImpl }).categorise!(items)).toBeNull();
    });
  });
});
