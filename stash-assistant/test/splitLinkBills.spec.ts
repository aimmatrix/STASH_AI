import { describe, expect, it } from 'vitest';
import { linkFor } from '../src/brain/splitTurn';
import { newUserState } from '../src/store/store';

describe('a split never matches a bill payment', () => {
  it('an £18 direct debit (Three Mobile) is not offered as the £18 pizza', () => {
    const state = newUserState({ userId: 'u', name: 'Sam', tz: 'Europe/London', country: 'GB', currency: 'GBP' } as never, []);
    state.txns = [{ id: 't1', date: '2026-11-15', amount: -1800, description: 'THREE MOBILE', type: 'direct_debit' }] as never;
    expect(linkFor(state, 1800, 'pizza', { now: new Date('2026-11-16T12:00:00Z'), today: '2026-11-16' })).toEqual({ logOnYes: true });
    state.txns[0].type = 'card';
    expect(linkFor(state, 1800, 'pizza', { now: new Date('2026-11-16T12:00:00Z'), today: '2026-11-16' })).not.toEqual({ logOnYes: true });
  });
});
