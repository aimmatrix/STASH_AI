// Task 10.1 builds scripts/eval-search.ts (the find half of task 10.5's live check). Here it runs offline only: with no Parallel key
// it must make no call at all; with a key (faked fetch) it runs each half and keeps to its request cap.
import { describe, expect, it, vi } from 'vitest';
import * as searchService from '../src/search/service';
import { EVAL_FINDS, evalMode, maxRequests, runEvalSearch } from '../scripts/eval-search';
import { FakeLlm } from '../src/brain/llm';
import { readFindSentence } from '../src/brain/findTurn';

function json(body: unknown, status = 200): Response {
  return { ok: status < 400, status, statusText: String(status), json: async () => body } as unknown as Response;
}

const TODAY = new Date().toISOString().slice(0, 10);
const PAGE_URL = 'https://www.shop.co.uk/products/thing';

function fakeFetch() {
  const calls: string[] = [];
  const impl = (async (input: string) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/v1/search')) return json({ results: [{ url: PAGE_URL, title: 'T', publish_date: null, excerpts: ['A thing'] }] });
    if (url.endsWith('/v1/extract')) return json({ results: [{ url: PAGE_URL, title: 'Page', excerpts: ['# A thing\n£9.99'], acquired_at: `${TODAY}T00:00:00Z` }], errors: [] });
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe('scripts/eval-search.ts', () => {
  it('has 12 product finds, each one the chat itself reads as a search', () => {
    expect(EVAL_FINDS).toHaveLength(12);
    for (const t of EVAL_FINDS) expect(readFindSentence(t, { names: [], currency: 'GBP', country: 'GB' })?.kind).toBe('search');
  });

  it('no Parallel key: no call at all, every case "not run", and a short table', async () => {
    const f = fakeFetch();
    const lines: string[] = [];
    const llm = new FakeLlm({ structured: () => { throw new Error('the model must not be called'); } });
    const out = await runEvalSearch({ env: { OPENAI_API_KEY: 'x' }, llm, fetchImpl: f.impl, print: (l) => lines.push(l) });
    expect(out.mode).toBe('off');
    expect(f.calls).toEqual([]);
    expect(llm.structuredCalls).toEqual([]);
    expect(out.rows.every((r) => r.found === 'not run')).toBe(true);
    const text = lines.join('\n');
    expect(text).toContain('not run (no PARALLEL_API_KEY: no call made)');
    expect(text.split('\n').length).toBeLessThan(20);
  });

  it('a Parallel key and no model: the Parallel-only half, one search and one page read a case, extraction "not run"', async () => {
    const f = fakeFetch();
    const out = await runEvalSearch({ env: { PARALLEL_API_KEY: 'k' }, llm: null, fetchImpl: f.impl, print: () => {} });
    expect(out.mode).toBe('parallel_only');
    expect(out.requests).toBe(24);
    expect(f.calls).toHaveLength(24);
    expect(out.rows.every((r) => r.found === 'yes' && r.price === 'not run' && r.pageDate === TODAY)).toBe(true);
  });

  it('the request cap holds: cases that would pass it are skipped', async () => {
    const f = fakeFetch();
    const out = await runEvalSearch({ env: { PARALLEL_API_KEY: 'k', EVAL_SEARCH_MAX_REQUESTS: '5' }, llm: null, fetchImpl: f.impl, print: () => {} });
    expect(out.requests).toBeLessThanOrEqual(5);
    expect(f.calls.length).toBeLessThanOrEqual(5);
    expect(out.rows.filter((r) => r.found === 'skipped').length).toBe(10);
  });

  it('Parallel-only benchmark omits budget words in the cap-off run', async () => {
    for (const setting of ['0', '1']) {
      const bodies: string[] = [];
      const fixture = fakeFetch();
      const fetchImpl = (async (input, init) => {
        bodies.push(String(init?.body));
        return fixture.impl(input, init);
      }) as typeof fetch;
      await runEvalSearch({ env: { PARALLEL_API_KEY: 'fixture', EVAL_SEARCH_SEND_CAP: setting }, llm: null, fetchImpl, print: () => {} });
      expect(bodies[0].includes('under £60')).toBe(setting === '1');
    }
  });

  it('full benchmark forwards typed budgets and the cap comparison setting to the real pipeline', async () => {
    const find = vi.spyOn(searchService, 'findOptions').mockResolvedValue({ status: 'disabled', offers: [], unconfirmedDelivery: [], request: null });
    try {
      for (const setting of [undefined, '0', '1']) {
        find.mockClear();
        await runEvalSearch({
          env: { PARALLEL_API_KEY: 'fixture', EVAL_SEARCH_SEND_CAP: setting },
          llm: new FakeLlm({ structured: null }), print: () => {},
        });
        expect(find).toHaveBeenCalledTimes(12);
        expect(find.mock.calls[0][4]).toEqual({ typedCap: true, sendCap: setting !== '0' });
        // An uncapped sentence must not gain a typed cap.
        expect(find.mock.calls[1][4]).toEqual({ typedCap: false, sendCap: setting !== '0' });
      }
    } finally { find.mockRestore(); }
  });

  it('mode and cap read from the environment, never above the run\'s hard cap', () => {
    expect(evalMode({}, null)).toBe('off');
    expect(evalMode({ PARALLEL_API_KEY: ' ' }, new FakeLlm({ structured: null }))).toBe('off');
    expect(evalMode({ PARALLEL_API_KEY: 'k' }, new FakeLlm())).toBe('parallel_only');
    expect(evalMode({ PARALLEL_API_KEY: 'k' }, new FakeLlm({ structured: null }))).toBe('full');
    expect(maxRequests({})).toBe(60);
    expect(maxRequests({ EVAL_SEARCH_MAX_REQUESTS: '151' })).toBe(60);
    expect(maxRequests({ EVAL_SEARCH_MAX_REQUESTS: '20' })).toBe(20);
  });
});
