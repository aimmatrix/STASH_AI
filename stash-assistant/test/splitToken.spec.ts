// src/split/token.ts (task 11.3): the request-page token, the link, finding a split by its token, and "I've paid".
import { describe, expect, it } from 'vitest';
import { createStore, newUserState } from '../src/store/store';
import {
  findSplitByToken, leftToPay, markClaimed, newSplitToken, personByRef, SPLIT_LINK_DAYS, SPLIT_TOKEN_RE, splitLinkFor, splitLinkLive,
  splitPersonLinkFor,
} from '../src/split/token';
import type { SplitBill, SplitPerson, UserState } from '../src/types';

const NOW = new Date('2026-11-12T12:00:00.000Z');
const DAY = 86_400_000;

const person = (ref: string, extra: Partial<SplitPerson> = {}): SplitPerson => ({ name: 'Jay', owedMinor: 2000, status: 'open', ref, ...extra });
const split = (o: Partial<SplitBill> = {}): SplitBill => ({
  id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 4000, ownShareMinor: 2000, people: [person('STASH-AB2C')],
  token: newSplitToken(), tokenAt: NOW.toISOString(), createdDay: '2026-11-12', createdAt: NOW.toISOString(), ...o,
});
const user = (userId: string, splits: SplitBill[]): UserState => {
  const s = newUserState({ userId, name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
  s.splits = splits;
  return s;
};

describe('newSplitToken and the links', () => {
  it('is 128 random bits, base64url, 22 characters, different every time', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const t = newSplitToken();
      expect(t).toMatch(SPLIT_TOKEN_RE);
      expect(Buffer.from(t, 'base64url')).toHaveLength(16);
      seen.add(t);
    }
    expect(seen.size).toBe(200);
  });

  it('splitLinkFor / splitPersonLinkFor', () => {
    expect(splitLinkFor('https://stash.example/', 'tok')).toBe('https://stash.example/s/tok');
    expect(splitPersonLinkFor('https://stash.example', 'tok', 'STASH-AB2C')).toBe('https://stash.example/s/tok/STASH-AB2C');
  });
});

describe('splitLinkLive', () => {
  it('ends after SPLIT_LINK_DAYS, on cancel, and when nobody is left to pay; a missing time counts as ended', () => {
    expect(SPLIT_LINK_DAYS).toBe(60);
    expect(splitLinkLive(split(), NOW)).toBe(true);
    expect(splitLinkLive(split(), new Date(NOW.getTime() + SPLIT_LINK_DAYS * DAY))).toBe(true);
    expect(splitLinkLive(split(), new Date(NOW.getTime() + SPLIT_LINK_DAYS * DAY + 1))).toBe(false);
    expect(splitLinkLive(split({ cancelledAt: NOW.toISOString() }), NOW)).toBe(false);
    expect(splitLinkLive(split({ tokenAt: '' }), NOW)).toBe(false);
    expect(splitLinkLive(split({ tokenAt: 'garbage' }), NOW)).toBe(false);
    expect(splitLinkLive(split({ people: [person('STASH-AB2C', { status: 'paid' })] }), NOW)).toBe(false);
    expect(splitLinkLive(split({ people: [person('STASH-AB2C', { status: 'cancelled' })] }), NOW)).toBe(false);
    expect(splitLinkLive(split({ people: [person('STASH-AB2C', { status: 'paid' }), person('STASH-DE3F', { status: 'claimed' })] }), NOW)).toBe(true);
  });
});

describe('findSplitByToken', () => {
  it('finds the one split across all users by exact token; a malformed, unknown, dead or duplicated token finds nothing', () => {
    const store = createStore();
    const a = split({ id: 'a' });
    const b = split({ id: 'b' });
    const dead = split({ id: 'd', cancelledAt: NOW.toISOString() });
    store.put(user('u_1', [a, dead]));
    store.put(user('u_22', [b]));
    expect(findSplitByToken(store, b.token, NOW)?.state.profile.userId).toBe('u_22');
    expect(findSplitByToken(store, a.token, NOW)?.split.id).toBe('a');
    expect(findSplitByToken(store, dead.token, NOW)).toBeUndefined();
    expect(findSplitByToken(store, 'AAAAAAAAAAAAAAAAAAAAAA', NOW)).toBeUndefined();
    expect(findSplitByToken(store, `${a.token.slice(0, -1)}${a.token.endsWith('A') ? 'B' : 'A'}`, NOW)).toBeUndefined(); // one character off
    expect(findSplitByToken(store, '', NOW)).toBeUndefined();
    expect(findSplitByToken(store, undefined as unknown as string, NOW)).toBeUndefined();
    // The same token on two splits (never made by newSplitToken) is ambiguous: nothing.
    store.put(user('u_333', [split({ id: 'c', token: b.token })]));
    expect(findSplitByToken(store, b.token, NOW)).toBeUndefined();
  });
});

describe('markClaimed', () => {
  it('open -> claimed with claimedAt; a second call changes nothing', () => {
    const s = user('u_1', [split({ people: [person('STASH-AB2C'), person('STASH-DE3F')] })]);
    expect(markClaimed(s, 'sp_1', 'STASH-AB2C', NOW).outcome).toBe('claimed');
    expect(s.splits![0].people[0]).toMatchObject({ status: 'claimed', claimedAt: NOW.toISOString() });
    const before = structuredClone(s);
    expect(markClaimed(s, 'sp_1', 'STASH-AB2C', new Date(NOW.getTime() + 60_000)).outcome).toBe('unchanged');
    expect(s).toEqual(before);
    expect(s.splits![0].people[1].status).toBe('open');
  });

  it('never changes a paid or cancelled person, a cancelled split, an unknown split or ref, or a duplicated ref', () => {
    const s = user('u_1', [
      split({ id: 'p', people: [person('STASH-AAAA', { status: 'paid' }), person('STASH-BBBB', { status: 'cancelled' })] }),
      split({ id: 'c', cancelledAt: NOW.toISOString(), people: [person('STASH-CCCC')] }),
      split({ id: 'dup', people: [person('STASH-DDDD'), person('STASH-DDDD')] }),
    ]);
    const before = structuredClone(s);
    expect(markClaimed(s, 'p', 'STASH-AAAA', NOW).outcome).toBe('unchanged');
    expect(markClaimed(s, 'p', 'STASH-BBBB', NOW).outcome).toBe('unchanged');
    expect(markClaimed(s, 'c', 'STASH-CCCC', NOW).outcome).toBe('unchanged');
    expect(markClaimed(s, 'dup', 'STASH-DDDD', NOW).outcome).toBe('not_found');
    expect(markClaimed(s, 'nope', 'STASH-AAAA', NOW).outcome).toBe('not_found');
    expect(markClaimed(s, 'p', 'STASH-ZZZZ', NOW).outcome).toBe('not_found');
    expect(s).toEqual(before);
  });

  it('personByRef and leftToPay', () => {
    const sp = split({ people: [person('STASH-AB2C', { paidMinor: 1500 }), person('STASH-DE3F', { paidMinor: 9999 })] });
    expect(personByRef(sp, 'STASH-AB2C')?.paidMinor).toBe(1500);
    expect(personByRef(sp, 'stash-ab2c')).toBeUndefined();
    expect(leftToPay(sp.people[0])).toBe(500);
    expect(leftToPay(sp.people[1])).toBe(0);
  });
});
