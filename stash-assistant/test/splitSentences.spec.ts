// Task 11.1: which sentences start a split (rules.ts parseSplit) and which look like one but must not. FAIL-SAFE (a user's sentence):
// a look-alike is read exactly as before the task, so with SPLIT_ENABLED=1 it gets the same reply as with the flag unset.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSplit, type SplitSentence } from '../src/brain/rules';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const SPLITS: [string, SplitSentence][] = [
  ['split £60 dinner with Jay and Priya', { kind: 'new', names: ['Jay', 'Priya'], totalMinor: 6000, label: 'dinner' }],
  ['split 45 between me and Sam', { kind: 'new', names: ['Sam'], totalMinor: 4500 }],
  ['split that with Jay', { kind: 'new', names: ['Jay'], ref: 'that' }],
  ['split it with Priya', { kind: 'new', names: ['Priya'], ref: 'that' }],
  ['split the bill with Jay and Sam', { kind: 'new', names: ['Jay', 'Sam'], ref: 'that' }],
  ['split the £60 dinner with Jay', { kind: 'new', names: ['Jay'], totalMinor: 6000, label: 'dinner' }],
  ['split £60 with Jay for dinner', { kind: 'new', names: ['Jay'], totalMinor: 6000, label: 'dinner' }],
  ['split £60 for dinner with Jay', { kind: 'new', names: ['Jay'], totalMinor: 6000, label: 'dinner' }],
  ['dinner £60, split with Jay', { kind: 'new', names: ['Jay'], totalMinor: 6000, label: 'dinner' }],
  ['can you split £24.50 taxi with Sam please', { kind: 'new', names: ['Sam'], totalMinor: 2450, label: 'taxi' }],
  ['split 60 quid with jay and priya', { kind: 'new', names: ['Jay', 'Priya'], totalMinor: 6000 }],
  ['split £60 with Jay Smith and Priya Patel', { kind: 'new', names: ['Jay', 'Priya'], totalMinor: 6000 }],
  ['split £60 dinner with Jay, Priya and Sam', { kind: 'new', names: ['Jay', 'Priya', 'Sam'], totalMinor: 6000, label: 'dinner' }],
  ['split ₦10,000 with Tunde', { kind: 'new', names: ['Tunde'], totalMinor: 1_000_000 }],
  ['split the taxi with Sam', { kind: 'new', names: ['Sam'], label: 'taxi' }],
  ['Jay owes me 25 for the gig', { kind: 'owed', name: 'Jay', amountMinor: 2500, label: 'gig' }],
  ['Jay Smith owes me £25', { kind: 'owed', name: 'Jay', amountMinor: 2500 }],
  ['who owes me', { kind: 'list' }],
  ['who owes me?', { kind: 'list' }],
  ["who hasn't paid me back", { kind: 'list' }],
  ['Jay paid me', { kind: 'paid', name: 'Jay' }],
  ["Jay's paid", { kind: 'paid', name: 'Jay' }],
  ['Jay paid 10', { kind: 'paid', name: 'Jay', amountMinor: 1000 }],
  ['Jay paid me back £10 for dinner', { kind: 'paid', name: 'Jay', amountMinor: 1000, label: 'dinner' }],
  ['cancel the dinner split', { kind: 'cancel', label: 'dinner' }],
  ['cancel the split with Jay', { kind: 'cancel', name: 'Jay' }],
  ['I owe Jay £20', { kind: 'i_owe' }],
  ['split £90 three ways', { kind: 'who', totalMinor: 9000 }],
  ['split £60 between us', { kind: 'who', totalMinor: 6000 }],
  // Owner device test 15 Nov 2026: read as "a regular bill" before.
  ['I want to split the bill with my friend, Muhammad £100 at flat iron', { kind: 'new', names: ['Muhammad'], totalMinor: 10000, label: 'flat iron' }],
  ['split the bill with Muhammad £100', { kind: 'new', names: ['Muhammad'], totalMinor: 10000 }],
  ['split with Jay £60', { kind: 'new', names: ['Jay'], totalMinor: 6000 }],
  ['split £100 at flat iron with my mate Sam', { kind: 'new', names: ['Sam'], totalMinor: 10000, label: 'flat iron' }],
  ['split £60 with Jay at dishoom', { kind: 'new', names: ['Jay'], totalMinor: 6000, label: 'dishoom' }],
  ['split the bill with my mates', { kind: 'who', ref: 'that' }],
  ['split £60 between me and my mate, Jay', { kind: 'new', names: ['Jay'], totalMinor: 6000 }],
  ['split the bill with my friend, muhammad £100', { kind: 'new', names: ['Muhammad'], totalMinor: 10000 }],
  ['split the bill with my friend Muhammad 100 quid', { kind: 'new', names: ['Muhammad'], totalMinor: 10000 }],
];

const LOOKALIKES = [
  'split shift', 'we split up', 'banana split £4', 'my split ends', 'spilt my coffee', 'split the difference with him', 'split up with my boyfriend',
  'split my time between work and uni', 'split £50 between savings and spending', 'split pea soup £3', 'a split second', 'flight to Split £120',
  'Split was lovely', 'split shift with Sam', 'cancel my split shift', 'Jay paid for dinner', 'Jay paid me a compliment', 'she owes me £30',
  'Jay owes me', 'split £60 with Jay yesterday', 'split £20 each with Jay', 'did a split shift £40',
  'should I split £60 with Jay?', 'I split my trousers', 'split screen',
];
/**
 * PR #249 review: none of these is a split with a named person, so parseSplit reads nothing. Since Terra's test (15 Nov 2026) the router
 * answers them with "Who are you splitting the £60 with?" (an amount and "with" said), never a split saved and never a spend logged.
 */
const NO_NAMES = [
  'split £60 with my friend and Jay',
  'split £60 with my mates fifty fifty', 'split £40 taxi with my flatmates as usual', 'split £30 with my friends via Monzo',
  'split £1200 rent with my flatmates monthly', 'split £60 with my housemates straight', 'split £60 with my mates lol',
  'split £60 with my mates yeah', 'split £60 with my mates xx', "split £60 with my mates Sam's birthday",
  'split with Jay £60 at the cinema with Sam',
];
// Run 8 (owner question 143, task 17.2): 'split £60 dinner with mum' was a look-alike here; it is now a split with "Mum"
// (brain/splitTurn.ts parseSplitFamily; test/run8SplitPages.spec.ts). rules.ts parseSplit itself still reads it as nothing.


describe('parseSplit: the sentence table', () => {
  it(`reads ${SPLITS.length} split sentences`, () => {
    expect(SPLITS.length).toBeGreaterThanOrEqual(15);
    for (const [text, want] of SPLITS) expect(parseSplit(text), text).toEqual(want);
  });

  it(`reads ${NO_NAMES.length} sentences with no plain names as nothing`, () => {
    for (const text of NO_NAMES) expect(parseSplit(text), text).toBeNull();
  });

  it(`reads ${LOOKALIKES.length} look-alikes as nothing`, () => {
    expect(LOOKALIKES.length).toBeGreaterThanOrEqual(15);
    for (const text of LOOKALIKES) expect(parseSplit(text), text).toBeNull();
  });

  it('keeps first names only: a surname is never in the reading', () => {
    const r = parseSplit('split £60 with Jay Smith and Priya Patel-Jones');
    expect(r).toEqual({ kind: 'new', names: ['Jay', 'Priya'], totalMinor: 6000 });
    expect(JSON.stringify(r)).not.toMatch(/Smith|Patel|Jones/);
  });
});

async function world(flag: string | undefined) {
  if (flag !== undefined) vi.stubEnv('SPLIT_ENABLED', flag);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  store.put(st);
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  return { say: (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' }), s: () => store.require(userId) };
}

describe('look-alikes through the router: the same reply and the same state with the flag on as with it off', () => {
  it('each look-alike, one fresh world per flag', async () => {
    for (const text of LOOKALIKES) {
      const off = await world(undefined);
      const a = await off.say(text);
      vi.stubEnv('SPLIT_ENABLED', '1');
      const on = await world('1');
      const b = await on.say(text);
      vi.unstubAllEnvs();
      expect(b.map((m) => m.text), text).toEqual(a.map((m) => m.text));
      expect(on.s().splits, text).toBeUndefined();
      expect(on.s().txns, text).toEqual(off.s().txns);
    }
  });
});

describe('a split the parser cannot read whole is asked again, never logged as a spend', () => {
  it('"split the bill with my friends from work £100" gets the plain-form ask and logs nothing', async () => {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world('1');
    const before = w.s().txns.length;
    const out = await w.say('split the bill with my friends from work £100');
    expect(out.map((m) => m.text).join(' ')).toMatch(/Who are you splitting the £100 with/);
    expect(w.s().txns.length).toBe(before);
    expect(w.s().splits).toBeUndefined();
  });

  it('the device-test sentence reads back a £100 split with Muhammad', async () => {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world('1');
    const out = await w.say('I want to split the bill with my friend, Muhammad £100 at flat iron');
    const text = out.map((m) => m.text).join(' ');
    expect(text).toMatch(/Muhammad/);
    expect(text).toMatch(/£50/);
    expect(text).not.toMatch(/regular bill/);
  });
});

describe('looksLikeSplitRequest never swallows a spend said in the same message', () => {
  it('a paid or spent amount is read as before', async () => {
    const { looksLikeSplitRequest } = await import('../src/brain/rules');
    expect(looksLikeSplitRequest('split the bill with Jay, I paid £60 at Nandos')).toBe(false);
    expect(looksLikeSplitRequest('split the bill with my mate Jay, I spent £40 on dinner')).toBe(false);
    expect(looksLikeSplitRequest('split the bill with my friends from work £100')).toBe(true);
  });
  it('a sign-off after "my mates" is never a name (the plain-form ask answers it instead)', async () => {
    expect(parseSplit('split the bill with my mates, cheers')).toBeNull();
    expect(parseSplit('split the bill with my mates, Cheers')).toBeNull();
    // A count, a table or a second person: not read as a split (the plain-form ask answers these through the router).
    for (const t of ['split the bill with Jay and Sam 3', 'split the bill with Jay 2', 'split the bill with Jay table 4',
      'split the bill with Sam room 12', 'split the bill with Jay £60 at Nandos with Sam']) expect(parseSplit(t), t).toBeNull();
  });
});

describe('no plain names through the router: asked who, nothing saved, nothing logged', () => {
  it('each sentence, one fresh world', async () => {
    for (const text of NO_NAMES) {
      const w = await world('1');
      const before = w.s().txns.length;
      const out = (await w.say(text)).map((m) => m.text).join(' ');
      expect(out, text).not.toMatch(/Shall I save it|Got it/);
      expect(w.s().splits, text).toBeUndefined();
      expect(w.s().txns.length, text).toBe(before);
    }
  });
});
