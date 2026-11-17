// Hardening C15 (rig T1 GOAL-10, SPEND-16) and C17 (rig T2 SPLIT-3, SPLIT-5): wanting, sending to someone, being paid back and splitting
// are never logged as a spend.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

describe('C15 / C17: never a spend', () => {
  it.each([
    // (Round 5, rig R4-T1 GOAL-10: a wish to buy is answered with the way to save for it; still never a spend.)
    ['I want a new phone, around £600', /^Want to save for it\? Say "save £600 for a phone"\.$/],
    ['thinking of buying a bike for £300', /^Want to save for it\? Say "save £300 for a bike"\.$/],
    ['might get a coat, £80', /^That sounds like a plan/],
    ['I sent Jay £20 for dinner', /^That's money between you and someone else, so I haven't counted £20/],
    ['transferred £20 to Jay', /^That's money between you and someone else/],
    ['I paid Jay back £20', /^That's money between you and someone else/],
    ['Jay paid 10', /^Did Jay pay you back £10\? Say "Jay paid me back £10"\./],
    ['Jay paid me back 10', /^That's money coming in/],
    ['Jay sent me £10', /^That's money coming in/],
    ['got £10 from Jay', /^That's money coming in/],
    ['split £60 dinner', /^I can't split bills yet, so I haven't counted £60\. If it was all yours, say "spent £60 on dinner"\.$/],
  ])('"%s"', async (text, line) => {
    const w = await chat();
    const before = w.s().txns.length;
    const out = await w.say(text);
    expect(out.join('\n')).toMatch(line);
    expect(w.s().txns.length).toBe(before);
  });
  it('split on, nobody named: who with', async () => {
    const w = await chat({ switches: ['SPLIT_ENABLED'] });
    const before = w.s().txns.length;
    expect(await w.say('split £60 dinner')).toEqual(['Who are you splitting the £60 with? Say "split £60 dinner with Jay".']);
    expect(w.s().txns.length).toBe(before);
  });
  it.each(['spent £12 on lunch', 'I paid £20 for dinner', 'bought a coat for £80'])('still a spend: "%s"', async (text) => {
    const w = await chat();
    const before = w.s().txns.length;
    expect((await w.say(text))[0]).toMatch(/^Got it, £\d+ on /);
    expect(w.s().txns.length).toBe(before + 1);
  });
});
