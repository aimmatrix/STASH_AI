// Owner demo, 17 Nov 2026: the demo's week figure moved £1,786 -> £1,614 in two minutes with no bank sync in the log. A spending
// question runs a quiet sync (successful syncs log nothing); it re-read the week and landed again every sandbox copy that the per-text
// clean-up (dropSandboxCopies) had taken out, so the answer right after a sync counted them and the next text did not.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localAt } from '../src/clock';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { withoutSandboxCopies } from '../src/bank/sandboxCopies';
import type { Txn } from '../src/types';
import { bankWorld, type BankItem, type BankWorld } from './support/fakeBank';

const WED = '2026-11-11';
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const spy = { fetch: vi.fn() };
let realFetch: typeof fetch;
beforeEach(() => {
  realFetch = globalThis.fetch; globalThis.fetch = spy.fetch as unknown as typeof fetch;
  // The router's clean-up reads the TrueLayer settings from the process (sandbox: TRUELAYER_ENV unset).
  vi.stubEnv('TRUELAYER_CLIENT_ID', 'sandbox-x'); vi.stubEnv('TRUELAYER_CLIENT_SECRET', 's'); vi.stubEnv('TRUELAYER_REDIRECT_URI', 'http://localhost:3000/callback');
  vi.stubEnv('TRUELAYER_ENV', '');
});
afterEach(() => { globalThis.fetch = realFetch; vi.unstubAllEnvs(); expect(spy.fetch).not.toHaveBeenCalled(); });

const buy = (id: string, day: string, desc: string, pounds: number, account = 'cur'): BankItem => ({
  id, at: `${day}T10:00:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE', account,
});
const say = (w: BankWorld, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
const spentWeek = (w: BankWorld) => refresh(w.store.require(w.userId), w.clock.now()).day.remainingWeek;
const asdas = (w: BankWorld) => w.store.require(w.userId).txns.filter((t) => /asda/i.test(t.description)).length;

describe('TrueLayer sandbox copies stay out after a sync', () => {
  it('a spending question answered right after a sync gives the same figure as the next one', async () => {
    // The mock bank lists one ASDA purchase on the current account and again on a card with another store number, so the provider's
    // own filter (same wording only) keeps both and the router's clean-up (same shop, store number dropped) keeps one.
    const w = await bankWorld({
      clock: 'virtual', start: at(WED, '09:00'),
      setup: (b) => { b.cards.push('c1'); },
      history: [buy('a1', '2026-11-10', 'ASDA STORES 4412', 32), buy('a2', '2026-11-10', 'ASDA STORES 5521', 32, 'c1'), buy('p1', '2026-11-10', 'PRET A MANGER', 6)],
    });
    const asked = () => w.bank.calls.filter((c) => c.endsWith('/connect/token')).length;

    w.setNow(at(WED, '09:30'));
    const before = asked();
    const first = await say(w, 'what can I spend today?');
    expect(asked()).toBe(before + 1); // this text did read the bank
    expect(asdas(w)).toBe(1);
    const week = spentWeek(w);

    w.setNow(at(WED, '09:32')); // two minutes later: no sync (under ON_DEMAND_MIN_MINUTES)
    const second = await say(w, 'what can I spend today?');
    expect(asked()).toBe(before + 1);
    expect(spentWeek(w)).toBe(week);
    expect(second[0].text).toBe(first[0].text);

    w.setNow(at(WED, '09:45')); // and after the next sync
    await say(w, 'what can I spend today?');
    expect(asked()).toBe(before + 2);
    expect(asdas(w)).toBe(1);
    expect(spentWeek(w)).toBe(week);
  });
});

describe('withoutSandboxCopies', () => {
  const t = (id: string, extra: Partial<Txn> = {}) => ({ id, date: '2026-11-15', amount: -3200, description: 'ASDA STOES LTD', type: 'card', ...extra }) as Txn;
  it('drops a fetched copy of a stored payment, and a second copy within the batch', () => {
    expect(withoutSandboxCopies([t('1')], [t('2', { description: 'ASDA STOES LTD ' }), t('3', { description: 'AMAZON' }), t('4', { description: 'AMAZON' })]).map((x) => x.id)).toEqual(['3']);
  });
  it('keeps pending payments, cash logs, a payment a cash log was merged into, and anything with no stored match', () => {
    const fresh = [t('p', { pending: true }), t('c', { type: 'cash_manual' }), t('m', { cashMatched: true }), t('n', { date: '2026-11-16' })];
    expect(withoutSandboxCopies([t('1')], fresh).map((x) => x.id)).toEqual(['p', 'c', 'm', 'n']);
  });
  it('a stored pending payment or cash log is not a reason to drop a booked one', () => {
    expect(withoutSandboxCopies([t('p', { pending: true }), t('c', { type: 'cash_manual' })], [t('2')]).map((x) => x.id)).toEqual(['2']);
  });
});
