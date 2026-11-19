// Live findings L3 (19 Nov 2026, real iMessage): "who owes me" showed six entries, oldest first, then "and 6 more", so the split saved a
// minute before was hidden. Now: one line per person, newest split first, several splits as that person's total.
import { describe, expect, it } from 'vitest';
import { chat } from './support/chat';
import { newSplitToken } from '../src/split/token';
import { whoOwes } from '../src/copy/split';
import type { UserState } from '../src/types';

type Split = NonNullable<UserState['splits']>[number];
const split = (id: string, label: string, at: string, people: [string, number][], o: Partial<Split> = {}): Split => ({
  id, label, currency: 'GBP', totalMinor: people.reduce((n, [, m]) => n + m, 0) * 2, ownShareMinor: 0,
  people: people.map(([name, owedMinor], i) => ({ name, owedMinor, status: 'open', ref: `STASH-${id}${i}` })),
  token: newSplitToken(), tokenAt: at, createdDay: at.slice(0, 10), createdAt: at, ...o,
} as Split);

describe('who owes me', () => {
  it('the copy: one line per person in the order given, totals across splits, "says paid" kept', () => {
    expect(whoOwes([{ name: 'Jay', leftMinor: 2400, label: 'dinner', claimed: false }], 'GBP')).toBe('Owed to you: Jay £24 for dinner.');
    expect(whoOwes([
      { name: 'Jay', leftMinor: 2400, label: 'dinner', claimed: false }, { name: 'Sam', leftMinor: 2100, label: "Nando's", claimed: true },
      { name: 'jay', leftMinor: 760, label: 'Tesco', claimed: false }, { name: 'Jay', leftMinor: 670, claimed: true },
    ], 'GBP')).toBe("Owed to you: Jay £38.30 across 3 splits (says paid for one), Sam £21 for Nando's (says paid).");
    const many = Array.from({ length: 8 }, (_, i) => ({ name: `P${i}`, leftMinor: 100 * (i + 1), claimed: false }));
    expect(whoOwes(many, 'GBP')).toMatch(/^Owed to you: P0 £1, .*P5 £6, and 2 more people\.$/);
    expect(whoOwes([], 'GBP')).toBe('Nobody owes you anything right now.');
  });

  it('in the chat: twelve splits, the one saved just now is first and shown, each person once', async () => {
    const w = await chat({ switches: ['SPLIT_ENABLED'] });
    const st = w.s();
    st.splits = [
      split('a', 'dinner', '2026-11-01T19:00:00.000Z', [['Muhammad', 5000]]),
      split('b', 'Tesco', '2026-11-02T19:00:00.000Z', [['Jay', 760]]),
      split('c', "Nando's", '2026-11-03T19:00:00.000Z', [['Sam', 2100]]),
      split('d', "Sainsbury's", '2026-11-04T19:00:00.000Z', [['Jay', 670]]),
      split('e', 'Waitrose', '2026-11-05T19:00:00.000Z', [['Jay', 490]]),
      split('f', "Nando's", '2026-11-06T19:00:00.000Z', [['Sam', 2100]]),
      split('g', 'cinema', '2026-11-07T19:00:00.000Z', [['Priya', 1200]]),
      split('h', 'taxi', '2026-11-07T20:00:00.000Z', [['Alex', 800]]),
      split('i', 'drinks', '2026-11-08T19:00:00.000Z', [['Kim', 1500]]),
      split('j', 'pizza', '2026-11-08T20:00:00.000Z', [['Lee', 900]]),
      split('k', 'gone', '2026-11-08T21:00:00.000Z', [['Zed', 900]], { cancelledAt: '2026-11-09T09:00:00.000Z' } as Partial<Split>),
    ];
    w.store.put(st);
    expect(await w.say('split £48 dinner with jay')).toEqual([expect.stringMatching(/Shall I save it\?/)]);
    await w.say('yes');
    const [out] = await w.say('who owes me');
    expect(out).toMatch(/^Owed to you: Jay £43\.20 across 4 splits, /); // the £24 just saved is in Jay's total, first
    expect(out).not.toMatch(/Zed/);
    expect(out.match(/Jay/g)).toHaveLength(1);
    expect(out).toMatch(/and 1 more person\.$/); // eight people: six shown (Jay, Lee, Kim, Alex, Priya, Sam), one more
    expect(out).toMatch(/Lee £9 for the pizza, Kim £15 for drinks, Alex £8 for the taxi, Priya £12 for the cinema, Sam £42 across 2 splits/);
    expect(out).not.toContain('—');
  });
});
