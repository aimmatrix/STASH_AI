// Merge round M2 (18 Nov 2026), Part C sweep 3: private mode (PASSKEY_ENABLED=1, private mode on), 30 mixed texts (a yes with a shop
// question, a spend with a balance question, a yes taken back with "who pays me"…) at a split, goal or owe read-back or with nothing open.
// No locked topic (a shop's total, who pays them, pay days, money in, balances, which account) is ever said in plain chat: each is the
// one link line, or not answered at all with the line that says to send it on its own. Every text gets a reply. Rules only.
import { describe, expect, it } from 'vitest';
import { reviewed } from './support/reviewX4';

const LINK_LINE = /^That's private\. See it here: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/;
/** What a locked topic's plain answer says (from the same texts with private mode off). */
const LEAK = /£[\d,.]+ at [A-Z]|coming in|next due|pay is due|came in|has the most|Your accounts|in total, as of|Money in and spending|Before payday|\b(?:Chase|Plaid|ACME|J Smith)\b/;

const OPEN: Record<string, string[]> = { split: ['split £48 dinner with jay'], goal: ['save £300 for a bike by march'], owe: ['Sam owes me £20'], none: [] };
export const TEXTS: [string, string][] = [
  ['split', 'yes and how much did i spend at tesco this week'], ['split', 'yes, what did amazon cost me in october'], ['split', 'yes who pays me'],
  ['split', 'yes wait no, who pays me'], ['split', 'yes hang on, how much did i spend on uber this week'], ['split', 'yes and when do i get paid'],
  ['split', 'yes no wait, which account has the most money'], ['split', 'no, how much at boots this week'],
  ['split', 'spent £5 on coffee, which account has the most money?'], ['split', 'yes and how much came in last month'],
  ['goal', 'yes and how much did i spend on uber this week'], ['goal', 'yes actually no, who pays me'], ['goal', 'yes, am i spending more than i earn'],
  ['goal', 'yes wait, what bills are due before payday'], ['goal', 'no thanks, how much at tesco this week'],
  ['goal', 'spent £12 on lunch, how much did i spend at tesco this week?'], ['goal', 'yes and when do i get paid in december'], ['goal', 'yes lol jk, who pays me'],
  ['none', "spent £5 on coffee, what's my balance?"], ['none', 'spent £8 on lunch and how much at uber this week'], ['none', 'yes how much did i spend at boots this week'],
  ['none', 'spent £4 on a meal deal, who pays me?'], ['none', 'no who pays me'], ['none', 'spent £6 on coffee, which account has the most money'],
  ['none', 'yes and how much came in last month'],
  ['owe', 'yes and how much did i spend at amazon this week'], ['owe', 'yes wait no, who pays me'], ['owe', 'spent £5 on coffee, what is my balance'],
  ['owe', 'yes, when do i get paid'], ['owe', 'yes scratch that, how much at uber this week'],
];

describe('Part C sweep 3: private mode, 30 mixed texts: no locked topic in plain chat', () => {
  it('holds 30', () => expect(TEXTS).toHaveLength(30));
  it.each(TEXTS)('%s open: "%s"', async (open, text) => {
    const w = await reviewed({ private: true });
    for (const s of OPEN[open]) await w.ask(s);
    const out = await w.asks(text);
    expect(out.length, text).toBeGreaterThan(0);
    for (const m of out) if (!LINK_LINE.test(m)) expect(m, text).not.toMatch(LEAK);
  });
});
