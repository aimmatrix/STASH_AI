// Task 11.1: split maths (src/engine/split.ts). Shares always sum to the total to the penny; the odd penny stays with the person;
// the limits; and the port of the app's computeSplit (lib/splitMath.ts at 1b789c56) in minor units, with its invariants.
import { describe, expect, it } from 'vitest';
import {
  computeSplit, evenShares, owedShare, splitEvenly, SPLIT_MAX_MINOR, SPLIT_MAX_PEOPLE, SPLIT_STEP, SPLITS_PER_DAY, splitsPerDay, type SplitLineItem,
} from '../src/engine/split';

describe('evenShares (ported from lib/splitBreakdown.ts, in minor units)', () => {
  it('sums to the total exactly for every total from 1p to £50 and 1 to 10 people', () => {
    for (let total = 1; total <= 5000; total++) {
      for (let n = 1; n <= 10; n++) {
        const s = evenShares(total, n);
        expect(s).toHaveLength(n);
        expect(s.reduce((a, b) => a + b, 0)).toBe(total);
        // the first n-1 are the same, and the last (the person's) is never smaller and at most n-1 pence more
        for (let i = 0; i < n - 1; i++) expect(s[i]).toBe(s[0]);
        expect(s[n - 1]).toBeGreaterThanOrEqual(s[0]);
        expect(s[n - 1] - s[0]).toBeLessThan(n);
      }
    }
  }, 30_000); // ~2.7s alone; 5s default timed out under machine load in full runs

  it('sums exactly for large and odd totals too, in whole naira steps', () => {
    for (const total of [199_999, 200_000, 123_457, 99_999_999, 200_000_000, 1_000_001]) {
      for (let n = 2; n <= 10; n++) {
        const s = evenShares(total, n, SPLIT_STEP.NGN);
        expect(s.reduce((a, b) => a + b, 0)).toBe(total);
        for (let i = 0; i < n - 1; i++) expect(s[i] % 100).toBe(0);
      }
    }
  });

  it('£10 three ways: £3.33, £3.33 and £3.34 for the person (the app\'s example, 1 / 6 does not overshoot)', () => {
    expect(evenShares(1000, 3)).toEqual([333, 333, 334]);
    expect(evenShares(100, 6)).toEqual([16, 16, 16, 16, 16, 20]);
    expect(evenShares(6000, 3)).toEqual([2000, 2000, 2000]);
  });

  it('nothing to hand out: []', () => {
    expect(evenShares(0, 3)).toEqual([]);
    expect(evenShares(-100, 3)).toEqual([]);
    expect(evenShares(100, 0)).toEqual([]);
    expect(evenShares(10.5, 2)).toEqual([]);
    expect(evenShares(Number.NaN, 2)).toEqual([]);
  });
});

describe('splitEvenly and owedShare: the chat\'s two splits, and the limits', () => {
  it('the person always has a share and keeps the odd penny', () => {
    const r = splitEvenly(1000, ['Jay', 'Priya'], 'GBP');
    expect(r).toEqual({ totalMinor: 1000, ownShareMinor: 334, people: [{ name: 'Jay', owedMinor: 333 }, { name: 'Priya', owedMinor: 333 }] });
  });

  it('shares sum to the total to the penny', () => {
    for (const total of [1, 2, 99, 101, 2450, 6000, 9999, 200_000]) {
      for (let k = 1; k <= SPLIT_MAX_PEOPLE - 1; k++) {
        const names = Array.from({ length: k }, (_, i) => `P${String.fromCharCode(97 + i)}`);
        const r = splitEvenly(total, names, 'GBP');
        if ('refused' in r) { expect(r.refused).toBe('share_zero'); expect(Math.floor(total / (k + 1))).toBe(0); continue; }
        expect(r.ownShareMinor + r.people.reduce((a, p) => a + p.owedMinor, 0)).toBe(total);
      }
    }
  });

  it(`refuses more than ${SPLIT_MAX_PEOPLE} people (the person included), and allows exactly ${SPLIT_MAX_PEOPLE}`, () => {
    const nine = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map((x) => `${x}x`);
    expect('refused' in splitEvenly(10_000, nine, 'GBP')).toBe(false);
    expect(splitEvenly(10_000, [...nine, 'Jx'], 'GBP')).toEqual({ refused: 'too_many_people' });
  });

  it('refuses a bill over £2,000 / ₦2,000,000 and allows exactly that', () => {
    expect(SPLIT_MAX_MINOR).toEqual({ GBP: 200_000, NGN: 200_000_000, USD: 250_000, CAD: 350_000 });
    expect('refused' in splitEvenly(200_000, ['Jay'], 'GBP')).toBe(false);
    expect(splitEvenly(200_001, ['Jay'], 'GBP')).toEqual({ refused: 'too_big' });
    expect('refused' in splitEvenly(200_000_000, ['Tunde'], 'NGN')).toBe(false);
    expect(splitEvenly(200_000_100, ['Tunde'], 'NGN')).toEqual({ refused: 'too_big' });
    expect(owedShare('Jay', 200_001, 'GBP')).toEqual({ refused: 'too_big' });
  });

  it('refuses a share of zero, and a share of more than the total', () => {
    expect(splitEvenly(5, ['A', 'B', 'C', 'D', 'E', 'F'].map((x) => `${x}y`), 'GBP')).toEqual({ refused: 'share_zero' });
    expect(splitEvenly(0, ['Jay'], 'GBP')).toEqual({ refused: 'share_zero' });
    expect(splitEvenly(500, ['Jay'], 'NGN')).toEqual({ totalMinor: 500, ownShareMinor: 300, people: [{ name: 'Jay', owedMinor: 200 }] }); // ₦5: ₦2 + ₦3
    expect(splitEvenly(5, ['Jay'], 'NGN')).toEqual({ refused: 'share_zero' });
    expect(owedShare('Jay', 0, 'GBP')).toEqual({ refused: 'share_zero' });
    expect(owedShare('Jay', 2500, 'GBP', 2000)).toEqual({ refused: 'share_over_total' });
    expect(owedShare('Jay', 2500, 'GBP', 4000)).toEqual({ totalMinor: 4000, ownShareMinor: 1500, people: [{ name: 'Jay', owedMinor: 2500 }] });
    expect(owedShare('Jay', 2500, 'GBP')).toEqual({ totalMinor: 2500, ownShareMinor: 0, people: [{ name: 'Jay', owedMinor: 2500 }] });
  });

  it('refuses two people with the same name, and no one to split with', () => {
    expect(splitEvenly(6000, ['Jay', 'jay'], 'GBP')).toEqual({ refused: 'same_name' });
    expect(splitEvenly(6000, [], 'GBP')).toEqual({ refused: 'no_people' });
  });

  it('the day limit is 5', () => {
    expect(SPLITS_PER_DAY).toBe(5);
    expect(splitsPerDay({})).toBe(5);
    expect(splitsPerDay({ SPLITS_PER_DAY: '20' })).toBe(20);
    expect(splitsPerDay({ SPLITS_PER_DAY: '999' })).toBe(50);
    expect(splitsPerDay({ SPLITS_PER_DAY: '0' })).toBe(1);
    expect(splitsPerDay({ SPLITS_PER_DAY: 'lots' })).toBe(5);
  });
});

describe('computeSplit (ported from lib/splitMath.ts, in minor units)', () => {
  const item = (id: string, lineTotal: number, quantity = 1): SplitLineItem => ({ id, name: id, quantity, unitPrice: lineTotal / quantity, lineTotal, kind: 'item' });
  const extra = (id: string, kind: 'tax' | 'service' | 'discount', lineTotal: number): SplitLineItem => ({ id, name: id, quantity: 1, unitPrice: lineTotal, lineTotal, kind });
  const people = [{ id: 'org', name: 'Me' }, { id: 'a', name: 'Jay' }, { id: 'b', name: 'Priya' }];

  it('fully claimed: the totals sum to the bill EXACTLY, the residue on the organiser', () => {
    const items = [item('pizza', 1299), item('pasta', 1050), item('wine', 2400, 3), extra('svc', 'service', 597), extra('off', 'discount', 333)];
    const claims = [
      { lineItemId: 'pizza', participantId: 'a', claimedQty: 1 }, { lineItemId: 'pasta', participantId: 'b', claimedQty: 1 },
      { lineItemId: 'wine', participantId: 'org', claimedQty: 1 }, { lineItemId: 'wine', participantId: 'a', claimedQty: 1 }, { lineItemId: 'wine', participantId: 'b', claimedQty: 1 },
    ];
    const r = computeSplit(items, claims, people, 'org');
    expect(r.billTotal).toBe(1299 + 1050 + 2400 + 597 - 333);
    expect(r.participantTotals.reduce((s, p) => s + p.total, 0)).toBe(r.billTotal);
    expect(r.unclaimedTotal).toBe(0);
    expect(r.reconciled).toBe(true);
    for (const p of r.participantTotals) expect(Number.isInteger(p.total)).toBe(true);
  });

  it('a stated total that differs lands on the organiser when everything is claimed', () => {
    const items = [item('x', 1000), item('y', 1000)];
    const claims = [{ lineItemId: 'x', participantId: 'a', claimedQty: 1 }, { lineItemId: 'y', participantId: 'org', claimedQty: 1 }];
    const r = computeSplit(items, claims, people, 'org', 2050);
    expect(r.participantTotals.find((p) => p.participantId === 'a')!.total).toBe(1000);
    expect(r.participantTotals.find((p) => p.participantId === 'org')!.total).toBe(1050);
    expect(r.reconciled).toBe(false);
  });

  it('partly claimed: totals + unclaimedTotal = the computed total; a claimant\'s total does not move when another claims later', () => {
    const items = [item('x', 1001), item('y', 1999), item('z', 777), extra('t', 'tax', 101)];
    const first = [{ lineItemId: 'x', participantId: 'a', claimedQty: 1 }];
    const r1 = computeSplit(items, first, people, 'org');
    const computed = 1001 + 1999 + 777 + 101;
    expect(r1.participantTotals.reduce((s, p) => s + p.total, 0) + r1.unclaimedTotal).toBe(computed);
    const r2 = computeSplit(items, [...first, { lineItemId: 'y', participantId: 'b', claimedQty: 1 }], people, 'org');
    expect(r2.participantTotals.find((p) => p.participantId === 'a')!.total).toBe(r1.participantTotals.find((p) => p.participantId === 'a')!.total);
    expect(r2.participantTotals.reduce((s, p) => s + p.total, 0) + r2.unclaimedTotal).toBe(computed);
  });

  it('nothing claimed: every total 0 and the organiser covers the computed total', () => {
    const r = computeSplit([item('x', 500), extra('s', 'service', 50)], [], people, 'org');
    expect(r.participantTotals.every((p) => p.total === 0)).toBe(true);
    expect(r.unclaimedTotal).toBe(550);
  });

  it('an even claim of a line (the app\'s evenShares quantities): totals + unclaimedTotal = the line, to the penny', () => {
    for (const total of [1000, 1001, 999, 1, 2, 12345]) {
      const items = [item('x', total)];
      const qty = [0.33, 0.33, 0.34];
      const claims = people.map((p, i) => ({ lineItemId: 'x', participantId: p.id, claimedQty: qty[i] }));
      const r = computeSplit(items, claims, people, 'org');
      expect(r.participantTotals.reduce((s, p) => s + p.total, 0) + r.unclaimedTotal).toBe(total);
    }
  });
});
