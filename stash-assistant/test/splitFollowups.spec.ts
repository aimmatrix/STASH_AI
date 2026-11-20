// Terra's split test, 15 Nov 2026: wordings that used to be logged as spending or lost, and the short answers to Stash's own
// "Who are you splitting it with?" / "How much was it?" (state.splitAsk). Nothing is saved without the read-back's yes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSplit, parseSplitReply } from '../src/brain/rules';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world() {
  vi.stubEnv('SPLIT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  store.put(st);
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  return {
    clock,
    say: async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join(' | '),
    s: () => store.require(userId),
  };
}

describe('wordings read as a split', () => {
  const READS: [string, RegExp][] = [
    ['please split £50 with Sam 🙏', /Split £50: £25 each for you and Sam/],
    ['split £40 with my friend, muhammad', /Split £40: £20 each for you and Muhammad/],
    ['splt £60 with Jay', /Split £60: £30 each for you and Jay/],
    ['spilt the bill with Jay £60', /Split £60: £30 each for you and Jay/],
    ['split £90 3 ways with Jay and Sam', /Split £90: £30 each for you, Jay and Sam/],
    ['split the bill with my mum £40', /Split £40: £20 each for you and Mum/],
    ['I paid £60 for dinner, split with Jay', /Split £60 for dinner: £30 each for you and Jay/],
    ['we had dinner at Nandos £60 split with Jay', /Split £60 for the dinner at nandos/],
    ['split £100 at flat iron with my mate Sam', /Split £100 for the flat iron: £50 each for you and Sam/],
    ['Can we go halves on £24 for pizza with Sam?', /Split £24 for the pizza: £12 each for you and Sam/],
    ['go halves with Jay on £30 taxi', /Split £30 for the taxi: £15 each for you and Jay/],
  ];
  for (const [text, want] of READS) {
    it(text, async () => {
      const w = await world();
      const before = w.s().txns.length;
      expect(await w.say(text)).toMatch(want);
      expect(w.s().txns.length).toBe(before); // nothing logged before the yes
    });
  }

  it('"I paid £60 for dinner, split with Jay" + yes counts the £60 once', async () => {
    const w = await world();
    const before = w.s().txns.length;
    await w.say('I paid £60 for dinner, split with Jay');
    await w.say('yes');
    expect(w.s().txns.length).toBe(before + 1);
    expect(w.s().splits).toHaveLength(1);
  });

  it('"3 ways" that does not match the names is not read as a split', () => {
    expect(parseSplit('split £90 3 ways with Jay')).toBeNull();
    expect(parseSplit('split £90 three ways with Jay and Sam')).toEqual({ kind: 'new', names: ['Jay', 'Sam'], totalMinor: 9000 });
  });

  it('"spilt my coffee" and "split shift" are still not splits', () => {
    expect(parseSplit('spilt my coffee')).toBeNull();
    expect(parseSplit('split shift')).toBeNull();
  });
});

describe('short answers finish a split Stash asked about', () => {
  const CONVOS: [string[], RegExp][] = [
    [['split £60 with my mates lol', 'Jay and Sam'], /Split £60: £20 each for you, Jay and Sam/],
    [['split £90 three ways', 'Jay and Sam'], /Split £90: £30 each for you, Jay and Sam/],
    [['split it 3 ways', '£90', 'Jay and Sam'], /Split £90: £30 each for you, Jay and Sam/],
    [['split the bill with my friends from work £100', 'Jay and Priya'], /Split £100: £33.33 each for Jay and Priya, and £33.34 for you/],
    [['split the bill with Jay', '£60'], /Split £60: £30 each for you and Jay/],
    [['split the taxi with Sam', '24.50'], /Split £24.50 for the taxi: £12.25 each for you and Sam/],
    [['split the bill with Jay', 'my mum', '£40'], /Split £40: £20 each for you, Jay and Mum|Split £40: £20 each for you and Mum/],
  ];
  for (const [turns, want] of CONVOS) {
    it(turns.join(' / '), async () => {
      const w = await world();
      let last = '';
      for (const t of turns) last = await w.say(t);
      expect(last).toMatch(want);
    });
  }

  it('the first ask keeps the amount it was given', async () => {
    const w = await world();
    expect(await w.say('split the bill with my friends from work £100')).toMatch(/Who are you splitting the £100 with/);
    expect(await w.say('split the bill with them')).toMatch(/Who are you splitting the £100 with/);
  });

  it('a different message after the ask is read as usual, never as a name', async () => {
    const w = await world();
    await w.say('split £90 three ways');
    expect(await w.say('spent £5 on coffee')).toMatch(/Got it, £5 on coffee/);
    expect(w.s().splitAsk).toBeUndefined();
    await w.say('split £90 three ways');
    expect(await w.say('ok')).not.toMatch(/Split/);
  });

  it('the ask runs out after 15 minutes', async () => {
    const w = await world();
    await w.say('split £90 three ways');
    w.clock.set(new Date(w.clock.now().getTime() + 16 * 60_000).toISOString());
    expect(await w.say('Jay and Sam')).not.toMatch(/Split £90/);
  });

  it('parseSplitReply reads names and amounts, and nothing else', () => {
    expect(parseSplitReply('Jay and Sam')).toEqual({ names: ['Jay', 'Sam'] });
    expect(parseSplitReply('£60')).toEqual({ totalMinor: 6000 });
    expect(parseSplitReply('60 quid')).toEqual({ totalMinor: 6000 });
    expect(parseSplitReply('with my mate Jay')).toEqual({ names: ['Jay'] });
    expect(parseSplitReply('Jay £100')).toEqual({ names: ['Jay'], totalMinor: 10000 });
    for (const t of ['ok', 'yes', 'no', 'cancel', 'spent £5 on coffee', 'how much can I spend today', 'them', 'lol']) expect(parseSplitReply(t), t).toBeNull();
  });
});

describe('Terra review of PR #253', () => {
  it('a newer split question retires the older read-back: "yes" never saves the old split', async () => {
    const w = await world();
    await w.say('split £20 with Alex');
    expect(await w.say('split £90 three ways')).toMatch(/^£90 split 3 ways is £30 each, so the other 2 owe you £60\. Who are they\?/); // (Terra round 2, R3: the shares said first)
    await w.say('yes');
    expect(w.s().splits).toBeUndefined();
  });

  it('"three ways" is kept: one name asks who else, the next name finishes it', async () => {
    const w = await world();
    await w.say('split £90 three ways');
    expect(await w.say('Jay')).toMatch(/You said 3 ways\. Who else is it with, besides Jay/);
    expect(await w.say('Sam')).toMatch(/Split £90: £30 each for you, Jay and Sam/);
  });

  it('cancel and undo retire the waiting question', async () => {
    for (const word of ['cancel', 'undo']) {
      const w = await world();
      await w.say('split £90 three ways');
      await w.say(word);
      expect(w.s().splitAsk, word).toBeUndefined();
      expect(await w.say('Jay and Sam'), word).not.toMatch(/Split £90/);
    }
  });

  it('"Jay paid me £10 for dinner split" is still a repayment', () => {
    expect(parseSplit('Jay paid me £10 for dinner split')).toMatchObject({ kind: 'paid', name: 'Jay', amountMinor: 1000 });
    expect(parseSplit('Jay paid me £10')).toEqual({ kind: 'paid', name: 'Jay', amountMinor: 1000 });
  });

  it('"split £90 3 ways with Jay" keeps the £90 and Jay and asks who else', async () => {
    const w = await world();
    expect(await w.say('split £90 3 ways with Jay')).toMatch(/You said 3 ways\. Who else is it with, besides Jay/);
    expect(await w.say('Sam')).toMatch(/Split £90: £30 each for you, Jay and Sam/);
  });

  it('"split £60 with Jay and Sam 3" keeps the £60', async () => {
    const w = await world();
    expect(await w.say('split £60 with Jay and Sam 3')).toMatch(/£60/);
  });

  it('more names than the ways said asks for everyone again, never a quiet four-way split', async () => {
    const w = await world();
    await w.say('split £90 three ways');
    await w.say('Jay');
    expect(await w.say('Sam and Alex')).toMatch(/You said 3 ways, but that's 4 of you with Jay, Sam and Alex/);
    expect(await w.say('Jay and Sam')).toMatch(/Split £90: £30 each for you, Jay and Sam/);
  });

  it('"actually Sam" corrects the name, never a person called "Actually"; "and Sam" adds', async () => {
    const w = await world();
    await w.say('split £90 three ways');
    await w.say('Jay');
    const out = await w.say('actually Sam');
    expect(out).not.toMatch(/Actually/);
    expect(out).toMatch(/besides Sam/);
    expect(await w.say('and Priya')).toMatch(/Split £90: £30 each for you, Sam and Priya/);
    expect(parseSplitReply('actually Sam')).toEqual({ names: ['Sam'], correction: true });
    expect(parseSplitReply('and Sam')).toEqual({ names: ['Sam'] });
  });
});
