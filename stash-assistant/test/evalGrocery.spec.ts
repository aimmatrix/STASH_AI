// Task 10.4 adds the grocery half of scripts/eval-search.ts (task 10.5's live check). Offline only: with no Parallel key it makes no
// call at all; with a key (faked fetch) it keeps to the request cap the two halves share.
import { describe, expect, it } from 'vitest';
import { EVAL_GROCERIES, runEvalGrocery } from '../scripts/eval-search';
import { FakeLlm } from '../src/brain/llm';
import { findGroceryShop, groceryQuery } from '../src/search/grocery';

function json(body: unknown, status = 200): Response {
  return { ok: status < 400, status, statusText: String(status), json: async () => body } as unknown as Response;
}
const TODAY = new Date().toISOString().slice(0, 10);
const URL_ = 'https://www.tesco.com/groceries/en-GB/products/1';
function fakeFetch() {
  const calls: string[] = [];
  const impl = (async (input: string) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/v1/search')) return json({ results: [{ url: URL_, title: 'T', publish_date: null, excerpts: ['x'] }] });
    if (url.endsWith('/v1/extract')) return json({ results: [{ url: URL_, title: 'Page', excerpts: ['# Thing\n£1.00'], full_content: '# Thing\n£1.00', acquired_at: `${TODAY}T00:00:00Z` }], errors: [] });
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe('scripts/eval-search.ts, the grocery half', () => {
  it('has 20 grocery items, 10 with a known Clubcard offer, each one a shop and words the lookup accepts', () => {
    expect(EVAL_GROCERIES).toHaveLength(20);
    expect(EVAL_GROCERIES.filter((g) => g.clubcard)).toHaveLength(10);
    for (const g of EVAL_GROCERIES) {
      expect(findGroceryShop(g.shop), g.shop).not.toBeNull();
      expect(groceryQuery(g.item), g.item).not.toBe('');
      if (g.clubcard) expect(g.shop).toBe('Tesco');
    }
  });

  it('no Parallel key: no call at all, every case "not run"', async () => {
    const f = fakeFetch();
    const llm = new FakeLlm({ structured: () => { throw new Error('the model must not be called'); } });
    const lines: string[] = [];
    const out = await runEvalGrocery({ env: { OPENAI_API_KEY: 'x' }, llm, fetchImpl: f.impl, print: (l) => lines.push(l) });
    expect(out.mode).toBe('off');
    expect(f.calls).toEqual([]);
    expect(llm.structuredCalls).toEqual([]);
    expect(out.rows.every((r) => r.found === 'not run')).toBe(true);
    expect(lines.join('\n')).toContain('Grocery half: not run (no PARALLEL_API_KEY: no call made)');
  });

  it('a key and no model: search and page read per case, extraction "not run"; the cap is shared with the find half', async () => {
    const f = fakeFetch();
    const out = await runEvalGrocery({ env: { PARALLEL_API_KEY: 'k' }, llm: null, fetchImpl: f.impl, print: () => {} });
    expect(out.mode).toBe('parallel_only');
    // A Tesco page is read for each Tesco item (2 requests); for another shop the Tesco result is not its page, so 1 request, no read.
    expect(out.requests).toBe(13 * 2 + 7);
    out.rows.forEach((r, i) => expect(r.found, r.text).toBe(EVAL_GROCERIES[i].shop === 'Tesco' ? 'yes' : 'no'));
    expect(out.rows.filter((r) => r.found === 'yes').every((r) => r.price === 'not run' && r.loyalty === 'not run')).toBe(true);
    const capped = fakeFetch();
    const left = await runEvalGrocery({ env: { PARALLEL_API_KEY: 'k', EVAL_SEARCH_MAX_REQUESTS: '30' }, llm: null, fetchImpl: capped.impl, print: () => {}, used: 24 });
    expect(capped.calls.length).toBeLessThanOrEqual(6);
    expect(left.rows.filter((r) => r.found === 'skipped')).toHaveLength(17);
  });
});
