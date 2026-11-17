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
