import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { signUp } from './support/signUp';
import { readFindSentence } from '../src/brain/findTurn';
import { checkMessage } from '../src/copy/format';
import type { Deps, Txn } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world() {
  const store = createStore();
  const clock = createClock('2026-11-15T12:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  state.questions.forEach((q) => { q.status = 'skipped'; });
  state.txns = [
    ['rent', '2026-11-01', -85000, 'RENT', 'standing_order', 'Housing'],
    ['bag', '2026-11-10', -3000, 'BAG SHOP', 'card', 'Shopping'],
    ['lunch', '2026-11-15', -800, 'LUNCH', 'cash_manual', 'Food'],
    ['old', '2026-10-12', -90000, 'OLD SHOP', 'card', 'Shopping'],
    ['own', '2026-11-11', -200000, 'OWN ACCOUNT', 'transfer_own', 'Other'],
    ['save', '2026-11-11', -300000, 'SAVINGS', 'card', 'Savings'],
    ['income', '2026-11-14', 900000, 'ACME SALARY', 'bacs', 'Other'],
    ['future', '2026-11-30', -999999, 'FUTURE', 'card', 'Shopping'],
  ].map(([id, date, amount, description, type, category]) => ({ id, date, amount, description, type, category })) as Txn[];
  const say = async (text: string) => {
    const out = await handleInbound(deps, { userId, text, channel: 'simulator' });
    out.forEach((m) => expect(checkMessage(m.text, m.kind), m.text).toEqual([]));
    return out.map((m) => m.text).join('\n');
  };
  return { state, say };
}

describe('record-backed biggest expense answers', () => {
  it('defaults explicitly to this month, includes bills, excludes own transfers, savings, income and future records', async () => {
    const w = await world();
    const before = structuredClone(w.state.txns);
    expect(await w.say('What was my biggest expense?')).toContain('biggest spend this month was £850 at RENT on Sun 1 Nov');
    expect(w.state.txns).toEqual(before);
  });
  it('leaves bills out and names the biggest bill after it', async () => {
    const w = await world();
    w.state.txns.push(...['2026-09-01', '2026-10-01'].map((date, i) => ({ id: `rent${i}`, date, amount: -85000, description: 'RENT', type: 'standing_order', category: 'Housing' }) as Txn));
    const out = await w.say('whats my biggest expense this month');
    expect(out).toContain('biggest spend this month was £30 at BAG SHOP');
    expect(out).toContain('biggest bill was £850');
  });
  it('uses the requested date range and the exact amount', async () => {
    const w = await world();
    expect(await w.say('what was my biggest expense this week')).toContain('£30 at BAG SHOP on Tue 10 Nov');
    expect(await w.say('biggest expense today')).toContain('£8 at LUNCH on Sun 15 Nov');
    expect(await w.say('largest purchase last month')).toContain('£900 at OLD SHOP on Mon 12 Oct');
    expect(await w.say('biggest expense yesterday')).toContain("can't see any everyday spending yesterday");
  });
});

describe('natural shopping requests', () => {
  it('keeps under-seat bag as the item while reading the separate price ceiling', () => {
    const read = readFindSentence('find me a B&M women under seat bag cream under £30', { names: [], currency: 'GBP', country: 'GB' });
    expect(read?.kind).toBe('search');
    if (read?.kind === 'search') {
      expect(read.request.query).toBe('B&M women under seat bag cream');
      expect(read.request.priceMax).toEqual({ minor: 3000, inclusive: false });
    }
  });
  it('never logs a shopping request when search is disabled', async () => {
    vi.stubEnv('SEARCH_ENABLED', '');
    const w = await world();
    const before = structuredClone(w.state.txns);
    expect(await w.say('find me a bag under £30')).toContain("can't search");
    await w.say('I want to buy a £30 bag');
    expect(w.state.txns).toEqual(before);
  });
  it('treats a £30 bag as a search capped at £30', () => {
    const read = readFindSentence('I want to buy a £30 bag', { names: [], currency: 'GBP', country: 'GB' });
    expect(read?.kind).toBe('search');
    if (read?.kind === 'search') {
      expect(read.request.query).toBe('bag');
      expect(read.request.priceMax).toEqual({ minor: 3000, inclusive: true });
    }
  });
  it('does not turn past purchases or affordability questions into searches', () => {
    for (const text of ['I bought a £30 bag', 'Can I afford a £30 bag?', 'I want to buy a bag but not yet']) {
      const read = readFindSentence(text, { names: [], currency: 'GBP', country: 'GB' });
      expect(read).toBeNull();
    }
  });
});
