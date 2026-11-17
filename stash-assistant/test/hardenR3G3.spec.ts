// Hardening round 3, group 3: round 2's unstarted money items (PLAN section 5: C6, C3, C4, C5).
import { describe, expect, it } from 'vitest';
import { readRunwayDay, runwayTurn } from '../src/brain/runwayTurn';
import type { UserState } from '../src/types';

const TODAY = '2026-11-17';
const NOW = new Date('2026-11-17T17:00:00Z');
const person = (country?: string, homeCountry?: string) => ({ profile: { ...(country ? { country } : {}), ...(homeCountry ? { homeCountry } : {}) } }) as unknown as UserState;

describe('C6 / MON-5: US and Canada dates read month first', () => {
  it('readRunwayDay: 12/05 is 5 December month first, 12 May (past) day first', () => {
    expect(readRunwayDay('12/05', TODAY, true)).toEqual({ kind: 'day', day: '2026-12-05' });
    expect(readRunwayDay('12/05', TODAY)).toEqual({ kind: 'past' });
    expect(readRunwayDay('1/2', TODAY, true)).toEqual({ kind: 'day', day: '2027-01-02' });
    expect(readRunwayDay('11/28', TODAY, true)).toEqual({ kind: 'day', day: '2026-11-28' });
    expect(readRunwayDay('28/11', TODAY, true)).toEqual({ kind: 'none' });
  });
  it.each([['CA', undefined], [undefined, 'US'], ['GB', 'CA']])('"I have $300 until 12/05" (bank %s, lives in %s) runs to 5 December', (country, home) => {
    const r = runwayTurn(person(country, home), 'I have $300 until 12/05', { now: NOW, timeZone: 'America/Toronto', currency: 'USD' });
    expect(r?.reply).toMatch(/until Sat 5 Dec/);
  });
  it('a UK person still reads it day first (12 May has passed: asked again)', () => {
    const r = runwayTurn(person('GB'), "I've got £300 until 12/05", { now: NOW, timeZone: 'Europe/London', currency: 'GBP' });
    expect(r?.reply).toMatch(/^That day has already passed/);
  });
});

describe('C4 / MON-2: a repayment carried forward inside the week', () => {
  // (spentBetween reads spendEffect: a refund credit pointing at an earlier purchase takes off; a card purchase adds.)
  it('Jay pays £20 back on Tuesday, a £30 shop on Friday: the week has £10 spent, whichever day comes first', async () => {
    const { spentBetween } = await import('../src/engine/day');
    const dinner = { id: 'd', date: '2026-11-14', amount: -3000, description: 'DINNER', type: 'card', category: 'Food' };
    const back = { id: 'b', date: '2026-11-17', amount: 2000, description: 'JAY', type: 'refund', refundOf: 'd' };
    const shop = { id: 's', date: '2026-11-20', amount: -3000, description: 'TESCO', type: 'card', category: 'Food' };
    const txns = [dinner, back, shop] as unknown as Parameters<typeof spentBetween>[0];
    expect(spentBetween(txns, new Set(), '2026-11-16', '2026-11-22')).toBe(1000);
    const sameDay = [dinner, back, { ...shop, date: '2026-11-17' }] as unknown as Parameters<typeof spentBetween>[0];
    expect(spentBetween(sameDay, new Set(), '2026-11-16', '2026-11-22')).toBe(1000);
    // Never below £0.
    expect(spentBetween([dinner, back] as unknown as Parameters<typeof spentBetween>[0], new Set(), '2026-11-16', '2026-11-22')).toBe(0);
  });
});

describe('C5 / MON-4: with a known balance, the day and week are never more than the money in current accounts', () => {
  const withBalance = async (current: number, card = -50000, switches: string[] = ['BALANCE_ENABLED']) => {
    const { chat } = await import('./support/chat');
    const w = await chat({ switches });
    const st = w.s();
    st.bank = {
      provider: 'truelayer', status: 'ok', ownNames: [], lastSyncAt: w.clock.now().toISOString(), balanceAt: w.clock.now().toISOString(),
      accounts: [{ id: 'a1', type: 'TRANSACTION', name: 'Current', balance: current, currency: 'GBP' }, { id: 'c1', type: 'CREDIT_CARD', name: 'Card', balance: card, currency: 'GBP' }],
    } as unknown as UserState['bank'];
    w.store.put(st);
    return w;
  };
  it('£7 in the current account (and a card): today is £7, the week £7, and the reply says why', async () => {
    const w = await withBalance(700);
    expect(await w.say('what can I spend today')).toEqual(["*£7 to spend today.* £7 left this week.\nYour current accounts have £7, so I've kept to that."]);
    const week = (await w.say('how am I doing'))[0];
    expect(week).toMatch(/ £7 left/);
    expect(week).toMatch(/Your current accounts have £7, so I've kept to that\.$/);
  });
  it('a big balance never raises the figure; the card is not spendable money', async () => {
    const plain = await (await import('./support/chat')).chat({});
    const base = await plain.say('what can I spend today');
    const w = await withBalance(500000, 900000);
    expect(await w.say('what can I spend today')).toEqual(base);
  });
  it('with the switch off nothing changes', async () => {
    const plain = await (await import('./support/chat')).chat({});
    const base = await plain.say('what can I spend today');
    const w = await withBalance(700, -50000, []);
    expect(await w.say('what can I spend today')).toEqual(base);
  });
});
