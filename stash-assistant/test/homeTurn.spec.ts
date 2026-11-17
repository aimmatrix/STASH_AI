// Owner request, 17 Nov 2026 (HOME_COUNTRY_ENABLED=1): where the person lives decides where Stash searches. The one question (asked once
// ever: at the end of sign-up when that turn asks nothing else, or on the first search result), its answers, and what can be said about it
// at any time. Through the real router where it can be. No network, no model.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createSqliteStore } from '../src/store/sqlite';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink } from '../src/brain/linking';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { HOME_ASK_KEY, homeQuestionFor, homeTurn, homeWaiting } from '../src/brain/homeTurn';
import { buildExport } from '../src/lock/export';
import { dataSummaryOf } from '../src/brain/dataTurn';
import { removeUser } from '../src/brain/identity';
import { homeMarket, zoneWord } from '../src/bank/markets';
import { isSupportedMarket } from '../src/search/offers';
import { checkMessage } from '../src/copy/format';
import * as hc from '../src/copy/home';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, UserState } from '../src/types';

const START = '2026-11-09T09:00:00Z'; // Monday
const PHONE = '+447700900123';
const ON = { HOME_COUNTRY_ENABLED: '1', SEARCH_ENABLED: '1' };

const UK_QUESTION = "I can see you have a UK bank, so when I search shops I'll assume you live in the UK. Is that right, or which country do you live in?";
const DEMO_QUESTION = "When I search shops I'll assume you live in the UK. Is that right, or which country do you live in?";

function env(o: Record<string, string>) {
  for (const k of ['HOME_COUNTRY_ENABLED', 'SEARCH_ENABLED']) vi.stubEnv(k, o[k] ?? '');
}

beforeEach(() => env({}));
afterEach(() => { vi.unstubAllEnvs(); });

function setup() {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  return { store, clock, deps };
}

interface World { store: ReturnType<typeof createStore>; clock: ReturnType<typeof createClock>; deps: Deps; userId: string; say: (t: string) => Promise<OutboundMessage[]>; state: () => UserState }

/** The bank-in-chat path with the demo bank behind it, up to the reminders step (sam has subscriptions). */
async function bankWorld(o: { persona?: string; clearQuestions?: boolean; goal?: string } = {}): Promise<World> {
  const { store, clock, deps } = setup();
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
  const persona = o.persona ?? 'sam';
  const linked = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona } });
  await completeLink(deps, store.require(userId), linked, { personaId: persona });
  // The personas all have a first clarifying question; with them gone, the end of sign-up has a free slot.
  if (o.clearQuestions) for (const q of store.require(userId).questions) q.status = 'skipped';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { store, clock, deps, userId, say, state: () => store.require(userId) };
}

/** Through sign-up to done: "skip" the goal, "yes" to reminders when asked. Returns the last turn. */
async function finishSignUp(w: World, goal?: string): Promise<OutboundMessage[]> {
  let last: OutboundMessage[] = [];
  if (goal) { await w.say(goal); last = await w.say('1'); } else last = await w.say('skip');
  if (w.state().onboarding?.step === 'reminders') last = await w.say('yes');
  return last;
}

/** A demo persona (no bank linked), its first questions out of the way. */
async function demoWorld(persona = 'sam'): Promise<World> {
  const { store, clock, deps } = setup();
  const { userId } = await signUp(deps, { name: 'Sam', phone: PHONE, personaId: persona, consent: true });
  for (const q of store.require(userId).questions) if (q.status === 'asked' || q.status === 'queued') q.status = 'skipped';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { store, clock, deps, userId, say, state: () => store.require(userId) };
}

/** The question as it rides a search result (the other half, brain/findTurn.ts): asked now and sent as Stash's latest message. */
async function askOnResult(w: World): Promise<string> {
  const q = homeQuestionFor(w.state(), w.clock.now());
  expect(q).not.toBeNull();
  await w.deps.send(w.userId, 'reply', `Here's what I found:\n• Quest kettle £14.99\n\n${q}`);
  return q!;
}

const sentences = (text: string): number => text.split('\n').reduce((n, l) => n + l.trim().split(/(?<=[.!?])\s+/).filter((s) => /\p{L}/u.test(s)).length, 0);
const homeEntries = (s: UserState) => (s.asked ?? []).filter((e) => e.key === HOME_ASK_KEY);
const searchable = (code: string) => isSupportedMarket(code, homeMarket(code)!.currency, true);
/** The saved line for a person on London time: a country with several zones asks the time; one zone other than London is named. */
const savedLine = (code: string, how: 'yes' | 'named') => {
  const m = homeMarket(code)!;
  const several = m.zones.length > 1;
  const zone = !several && m.zones[0] !== 'Europe/London' ? zoneWord(m.zones[0]) : undefined;
  return hc.homeSaved(m, { how, searchable: searchable(code), searchOn: true, askTime: several, ...(zone ? { zone } : {}) });
};

// ---------------------------------------------------------------------------

describe('flag off: nothing asked, nothing saved, replies as before', () => {
  it('the end of sign-up with a free slot sends what it always did, and the ledger has no home entry', async () => {
    const w = await bankWorld({ clearQuestions: true });
    const last = await finishSignUp(w);
    expect(last.map((m) => m.kind)).toEqual(['reply']);
    expect(homeEntries(w.state())).toEqual([]);
    expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
  });

  it('only HOME_COUNTRY_ENABLED exactly "1" turns it on', async () => {
    for (const v of ['', '0', 'true', 'yes', ' 1']) {
      vi.stubEnv('HOME_COUNTRY_ENABLED', v);
      vi.stubEnv('SEARCH_ENABLED', '1');
      const w = await demoWorld();
      expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
      expect(await homeTurn(w.state(), 'I live in Canada', { now: w.clock.now(), say: async () => {} })).toBe(false);
      expect(w.state().profile.homeCountry).toBeUndefined();
    }
  });

  it('"I live in Canada" and "where do you think I live?" are routed as before and keep nothing', async () => {
    const w = await demoWorld();
    for (const t of ['I live in Canada', 'where do you think I live?', "I've moved to Ireland"]) {
      const out = await w.say(t);
      for (const m of out) expect(m.text).not.toMatch(/search shops|assuming|you live in/);
    }
    expect(w.state().profile.homeCountry).toBeUndefined();
    expect(w.state().profile.homeCountryAt).toBeUndefined();
  });
});

describe('the question at the end of sign-up', () => {
  it('takes the free slot: the reminders answer, then the question (two messages), within the copy rules', async () => {
    env(ON);
    const w = await bankWorld({ clearQuestions: true });
    const last = await finishSignUp(w);
    expect(last.map((m) => m.kind)).toEqual(['reply', 'question']);
    expect(last[1].text).toBe(UK_QUESTION);
    for (const m of last) {
      expect(checkMessage(m.text, m.kind)).toEqual([]);
      expect(sentences(m.text)).toBeLessThanOrEqual(2);
    }
    expect(homeEntries(w.state())).toHaveLength(1);
    expect(homeWaiting(w.state(), w.clock.now())).toBe('ask');
    // The reminders "yes" went to the reminders, not to the home question asked after it.
    expect(w.state().flags.subReminders).toBe(true);
    expect(w.state().profile.homeCountry).toBeUndefined();
  });

  it('with no subscriptions it follows the budget: still two messages', async () => {
    env(ON);
    const w = await bankWorld({ persona: 'jay', clearQuestions: true });
    const last = await finishSignUp(w);
    expect(last.map((m) => m.kind)).toEqual(['budget', 'question']);
    expect(last[1].text).toBe(UK_QUESTION);
  });

  it('is not asked when the turn already asks the first clarifying question', async () => {
    env(ON);
    const w = await bankWorld();
    const last = await finishSignUp(w);
    expect(last.map((m) => m.kind)).toEqual(['reply', 'question']);
    expect(last[1].text).not.toContain(hc.HOME_ASK_TAIL);
    expect(homeEntries(w.state())).toEqual([]);
  });

  it('is not asked when the turn asks the "money I\'m missing" question', async () => {
    env(ON);
    const w = await bankWorld({ clearQuestions: true });
    const last = await finishSignUp(w, '£3000 for a car by December');
    expect(last.some((m) => m.text.includes(hc.HOME_ASK_TAIL))).toBe(false);
    expect(w.state().flow?.type).toBe('shortfall');
    expect(homeEntries(w.state())).toEqual([]);
  });

  it('is not asked with search off (it is only about where Stash searches)', async () => {
    env({ HOME_COUNTRY_ENABLED: '1' });
    const w = await bankWorld({ clearQuestions: true });
    const last = await finishSignUp(w);
    expect(last.map((m) => m.kind)).toEqual(['reply']);
    expect(homeEntries(w.state())).toEqual([]);
  });
});

describe('homeQuestionFor (also what the first search result carries)', () => {
  it('a demo persona with no bank gets the question without the bank clause', async () => {
    env(ON);
    const w = await demoWorld();
    expect(homeQuestionFor(w.state(), w.clock.now())).toBe(DEMO_QUESTION);
  });

  it('is asked once ever: a second call, a lapse, a day later all give null; and it survives a save and load', async () => {
    env(ON);
    const w = await demoWorld();
    await askOnResult(w);
    expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
    await w.say('spent 5 on coffee'); // not an answer: it lapses
    expect(homeEntries(w.state())[0].outcome).toBe('ignored');
    w.clock.advanceMinutes(3 * 24 * 60);
    expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
    const copy = JSON.parse(JSON.stringify(w.state())) as UserState;
    expect(homeQuestionFor(copy, w.clock.now())).toBeNull();
    expect(homeEntries(w.state())).toHaveLength(1);
  });

  it('is not asked once known, nor beside another open question or flow', async () => {
    env(ON);
    const w = await demoWorld();
    w.state().profile.homeCountry = 'CA';
    expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
    delete w.state().profile.homeCountry;
    w.state().flow = { type: 'shortfall', at: w.clock.now().toISOString() };
    expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
    w.state().flow = undefined;
    w.state().questions[0].status = 'asked';
    expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
    w.state().questions[0].status = 'skipped';
    expect(homeEntries(w.state())).toEqual([]); // none of those recorded an ask
    expect(homeQuestionFor(w.state(), w.clock.now())).toBe(DEMO_QUESTION);
  });

  it('says "an" before a vowel and names the bank\'s country', () => {
    expect(hc.homeQuestion(homeMarket('IE')!, true)).toMatch(/^I can see you have an Irish bank, so when I search shops I'll assume you live in Ireland\./);
    expect(hc.homeQuestion(homeMarket('CA')!, true)).toMatch(/^I can see you have a Canadian bank, .* in Canada\./);
    expect(hc.homeQuestion(homeMarket('US')!, true)).toMatch(/^I can see you have a US bank/);
  });
});

describe('the answer', () => {
  it('yes saves the assumed country (and when), and only that', async () => {
    env(ON);
    const w = await bankWorld({ clearQuestions: true });
    await finishSignUp(w);
    const before = { ...w.state().profile };
    const out = await w.say('Yes');
    expect(out.map((m) => m.text)).toEqual([savedLine('GB', 'yes')]);
    expect(out[0].text).toBe("Got it. I'll search UK shops.");
    const p = w.state().profile;
    expect(p.homeCountry).toBe('GB');
    expect(p.homeCountryAt).toBe(w.clock.now().toISOString());
    // Only search changes: the country they bank in, the currency, the time zone and the price are as they were.
    expect([p.country, p.currency, p.tz, p.trialEndsAt, p.personaId]).toEqual([before.country, before.currency, before.tz, before.trialEndsAt, before.personaId]);
    expect(homeEntries(w.state())[0].outcome).toBe('answered');
    expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
  });

  for (const [text, code] of [
    ['Canada', 'CA'], ['canada.', 'CA'], ['I live in Canada', 'CA'], ["I'm in Canada", 'CA'], ['in Canada', 'CA'], ["it's Canada", 'CA'],
    ['no, Canada', 'CA'], ['No I live in Ireland', 'IE'], ['the US', 'US'], ['U.S.A.', 'US'], ['Ireland thanks', 'IE'], ['UK', 'GB'],
  ] as const) {
    it(`"${text}" saves ${code}`, async () => {
      env(ON);
      const w = await demoWorld();
      await askOnResult(w);
      const out = await w.say(text);
      expect(out.map((m) => m.text)).toEqual([savedLine(code, 'named')]);
      expect(w.state().profile.homeCountry).toBe(code);
    });
  }

  it('a country search does not cover yet is said honestly in one line', async () => {
    env(ON);
    const w = await demoWorld();
    await askOnResult(w);
    const out = await w.say('India');
    expect(out.map((m) => m.text)).toEqual([searchable('IN') ? "Got it. I'll search shops in India and use Indian time from now on." : "Got it, you live in India, so I'll use Indian time. I can't search shops there yet."]);
    expect(w.state().profile.homeCountry).toBe('IN');
  });

  it('"no" asks which country, still waiting; the country then saves', async () => {
    env(ON);
    const w = await demoWorld();
    await askOnResult(w);
    const no = await w.say('no');
    expect(no.map((m) => [m.kind, m.text])).toEqual([['question', 'Which country do you live in?']]);
    expect(homeWaiting(w.state(), w.clock.now())).toBe('which');
    expect(w.state().profile.homeCountry).toBeUndefined();
    const out = await w.say('Germany');
    expect(out.map((m) => m.text)).toEqual([savedLine('DE', 'named')]);
    expect(w.state().profile.homeCountry).toBe('DE');
  });

  it('after "Which country?", a yes or a second no is not an answer: routed as usual, the question lapses', async () => {
    env(ON);
    const w = await demoWorld();
    await askOnResult(w);
    await w.say('nope');
    const out = await w.say('no');
    expect(out.every((m) => m.text !== 'Which country do you live in?')).toBe(true);
    expect(homeEntries(w.state())[0].outcome).toBe('ignored');
    expect(w.state().profile.homeCountry).toBeUndefined();
  });

  it('a real country Stash has no row for: one honest line, nothing saved, never asked again', async () => {
    env(ON);
    const w = await demoWorld();
    await askOnResult(w);
    const out = await w.say('Peru');
    expect(out.map((m) => m.text)).toEqual(["I can't set Peru as your country yet, so I'll keep searching shops in the UK."]);
    expect(w.state().profile.homeCountry).toBeUndefined();
    expect(homeEntries(w.state())[0].outcome).toBe('answered');
    expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull();
  });

  it('anything else is routed as usual (same reply as with the flag off) and the question lapses', async () => {
    env(ON);
    const on = await demoWorld();
    await askOnResult(on);
    const gotOn = await on.say('what can I spend today');
    env({});
    const off = await demoWorld();
    await off.deps.send(off.userId, 'reply', `Here's what I found:\n• Quest kettle £14.99\n\n${DEMO_QUESTION}`);
    const gotOff = await off.say('what can I spend today');
    expect(gotOn.map((m) => m.text)).toEqual(gotOff.map((m) => m.text));
    expect(homeEntries(on.state())[0].outcome).toBe('ignored');
    // Lapsed: a "yes" now is not taken as the answer.
    env(ON);
    await on.say('yes');
    expect(on.state().profile.homeCountry).toBeUndefined();
  });

  it('a yes after the window (30 minutes) is not taken', async () => {
    env(ON);
    const w = await demoWorld();
    await askOnResult(w);
    w.clock.advanceMinutes(31);
    await w.say('yes');
    expect(w.state().profile.homeCountry).toBeUndefined();
  });

  it('a yes after Stash has said something else since is not taken (the newest question owns the yes)', async () => {
    env(ON);
    const w = await demoWorld();
    await askOnResult(w);
    await w.deps.send(w.userId, 'question', 'Is that the £12 Pret from the bank?\n1 Yes\n2 No');
    expect(homeWaiting(w.state(), w.clock.now())).toBeNull();
    await w.say('yes');
    expect(w.state().profile.homeCountry).toBeUndefined();
  });
});

describe('any time', () => {
  for (const [text, code] of [
    ['I live in Canada', 'CA'], ["I'm living in Ireland", 'IE'], ['I moved to Germany', 'DE'], ["I've moved to Canada", 'CA'],
    ["I'm based in the US", 'US'], ['Actually I live in the Netherlands now', 'NL'], ['I just moved to Australia!', 'AU'],
  ] as const) {
    it(`"${text}" saves ${code} and confirms`, async () => {
      env(ON);
      const w = await demoWorld();
      const out = await w.say(text);
      expect(out.map((m) => m.text)).toEqual([savedLine(code, 'named')]);
      expect(w.state().profile.homeCountry).toBe(code);
      expect(homeQuestionFor(w.state(), w.clock.now())).toBeNull(); // known: never asked after
    });
  }

  it('"I live in Peru": one honest line, nothing saved', async () => {
    env(ON);
    const w = await demoWorld();
    const out = await w.say('I live in Peru');
    expect(out.map((m) => m.text)).toEqual(["I can't set Peru as your country yet, so I'll keep searching shops in the UK."]);
    expect(w.state().profile.homeCountry).toBeUndefined();
  });

  it('"where do you think I live?": the assumption and why, then what they said', async () => {
    env(ON);
    const bank = await bankWorld({ clearQuestions: true });
    await finishSignUp(bank);
    await bank.say('spent 5 on coffee'); // the question lapses; nothing open
    expect((await bank.say('Where do you think I live?')).map((m) => m.text)).toEqual(["I'm assuming the UK, because your bank is there. Tell me if you live somewhere else."]);
    const demo = await demoWorld();
    expect((await demo.say('which country are you searching?')).map((m) => m.text)).toEqual(["I'm assuming the UK. Tell me if you live somewhere else."]);
    await demo.say('I live in Canada');
    expect((await demo.say('what country do you think I live in')).map((m) => m.text)).toEqual([hc.homeToldMe(homeMarket('CA')!, { searchable: searchable('CA'), searchOn: true })]);
    expect(hc.homeToldMe(homeMarket('GB')!, { searchable: true, searchOn: true })).toBe('You told me you live in the UK, so I search shops there.');
  });

  it('Canada and Germany are searchable with the flag on: never "I can\'t search shops there yet" (Terra live test 17 Nov)', async () => {
    env(ON);
    const demo = await demoWorld();
    const ca = (await demo.say('I live in Canada')).map((m) => m.text).join(' ');
    expect(ca).not.toContain("can't search shops");
    expect((await demo.say('what country do you think I live in')).map((m) => m.text)).toEqual(['You told me you live in Canada, so I search shops there.']);
    const de = (await demo.say('I live in Germany')).map((m) => m.text).join(' ');
    expect(de).not.toContain("can't search shops");
    expect(de).toContain('Germany');
  });

  // Each of these must get exactly the reply it gets with the flag off, and keep nothing.
  for (const text of ['I live in hope', 'I moved to a new flat', 'I live in London', "I'm in the shop", "I'm in Spain this week", "I'm in Spain", 'Canada', 'yes', 'no']) {
    it(`"${text}" is not read here`, async () => {
      env(ON);
      const on = await demoWorld();
      const gotOn = await on.say(text);
      env({});
      const off = await demoWorld();
      const gotOff = await off.say(text);
      expect(gotOn.map((m) => m.text)).toEqual(gotOff.map((m) => m.text));
      expect(on.state().profile.homeCountry).toBeUndefined();
    });
  }

  it('not while linking', async () => {
    env(ON);
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
    expect(store.require(userId).onboarding?.step).toBe('link');
    const out = await handleInbound(deps, { userId, text: 'I live in Canada', channel: 'simulator' });
    expect(out.some((m) => m.text.includes('Got it'))).toBe(false);
    expect(store.require(userId).profile.homeCountry).toBeUndefined();
  });

  it('while another flow waits on the text: only the unmistakable forms, never a bare country, "yes" or a stray "I live in"', async () => {
    env(ON);
    const w = await demoWorld();
    const said: string[] = [];
    const busy = (t: string) => homeTurn(w.state(), t, { now: w.clock.now(), say: async (_k, x) => { said.push(x); }, busy: true });
    for (const t of ['Canada', 'yes', 'I live in hope', "I'm in Spain", "I'm on borrowed time"]) expect(await busy(t)).toBe(false);
    expect(said).toEqual([]);
    expect(w.state().profile.homeCountry).toBeUndefined();
    expect(await busy('I live in Canada')).toBe(true);
    expect(w.state().profile.homeCountry).toBe('CA');
  });

  it('a goal waiting for its date does not swallow "I live in Canada" or "what time zone am I in?" (Terra live test 17 Nov)', async () => {
    env(ON);
    const demo = await demoWorld();
    await demo.say('save £400 for a bike');
    expect(demo.state().flow).toMatchObject({ type: 'goal', awaiting: 'date' });
    const ca = (await demo.say('I live in Canada')).map((m) => m.text).join(' ');
    expect(ca).toContain('Canada');
    expect(ca).not.toContain("didn't catch a date");
    expect(demo.state().profile.homeCountry).toBe('CA');
    const tz = (await demo.say('what time zone am I in?')).map((m) => m.text).join(' ');
    expect(tz).not.toContain("didn't catch a date");
    // The goal still waits for its date, and a date still answers it.
    expect(demo.state().flow).toMatchObject({ type: 'goal', awaiting: 'date' });
    expect((await demo.say('purple'))[0].text).toBe(`I didn't catch a date. Try a month like "March", or reply SKIP.`);
  });
});

describe('kept, shown, exported and deleted', () => {
  it('survives the SQLite store being closed and opened again', async () => {
    env(ON);
    const dir = mkdtempSync(join(tmpdir(), 'stash-home-'));
    const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
    try {
      const w = await demoWorld();
      await askOnResult(w);
      await w.say('Canada');
      const a = createSqliteStore({ file: join(dir, 'stash.sqlite'), env: KEY, autoPrune: false });
      a.put(w.state());
      a.close();
      const b = createSqliteStore({ file: join(dir, 'stash.sqlite'), env: KEY, autoPrune: false });
      const back = b.require(w.userId);
      expect(back.profile.homeCountry).toBe('CA');
      expect(back.profile.homeCountryAt).toBe(w.state().profile.homeCountryAt);
      expect(homeEntries(back)).toHaveLength(1);
      expect(homeQuestionFor(back, w.clock.now())).toBeNull();
      b.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the export holds it; a person who never said has no such field', async () => {
    env(ON);
    const w = await demoWorld();
    const none = buildExport(w.state(), { now: w.clock.now() }) as { profile: Record<string, unknown> };
    expect(none.profile).not.toHaveProperty('livesIn');
    await w.say('I live in Canada');
    const file = buildExport(w.state(), { now: w.clock.now() }) as { profile: Record<string, unknown> };
    expect(file.profile.livesIn).toBe('CA');
    expect(file.profile.livesInSetAt).toBe(w.state().profile.homeCountryAt);
  });

  it('"what data do you have" lists it once said', async () => {
    env(ON);
    const w = await demoWorld();
    expect(dataSummaryOf(w.state(), w.clock.now())).not.toContain(hc.DATA_HOME);
    await w.say('I live in Canada');
    expect(dataSummaryOf(w.state(), w.clock.now())).toContain(hc.DATA_HOME);
  });

  it('deleting the person removes it with the rest of the record', async () => {
    env(ON);
    const w = await demoWorld();
    await w.say('I live in Canada');
    removeUser(w.deps, w.userId);
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.store.list().some((u) => u.profile.homeCountry)).toBe(false);
  });
});

describe('copy', () => {
  it('every line keeps the copy rules: one question at most, two short sentences at most', () => {
    const lines: string[] = [hc.HOME_WHICH, hc.HOME_TIME_Q, hc.HOME_TIME_AGAIN, hc.homeZoneSet('Vancouver'), hc.homeTimeSkipped('UK'),
      hc.homeTimeDropped('UK', 'Toronto'), hc.homeTimeIs('St John\'s', '11:45pm'), hc.homeZoneNeedCountry('UK'), hc.homeNotKnown('Peru', homeMarket('GB')!, { searchOn: true }), hc.homeNotKnown('Peru', homeMarket('GB')!, { searchOn: false })];
    for (const code of ['GB', 'NG', 'CA', 'IE', 'NL', 'AE', 'NZ']) {
      const m = homeMarket(code)!;
      for (const fromBank of [true, false]) lines.push(hc.homeQuestion(m, fromBank), hc.homeAssumed(m, fromBank));
      for (const how of ['yes', 'named'] as const) for (const s of [true, false]) for (const on of [true, false]) {
        lines.push(hc.homeSaved(m, { how, searchable: s, searchOn: on }), hc.homeSaved(m, { how, searchable: s, searchOn: on, askTime: true }));
        lines.push(hc.homeSaved(m, { how, searchable: s, searchOn: on, zone: m.adjective }));
      }
      lines.push(hc.homeZoneNotHere(m, 'Toronto'), hc.homeZoneFixed(m, m.adjective));
      for (const s of [true, false]) for (const on of [true, false]) lines.push(hc.homeToldMe(m, { searchable: s, searchOn: on }));
    }
    for (const l of lines) {
      expect(checkMessage(l, 'question'), l).toEqual([]);
      expect(sentences(l), l).toBeLessThanOrEqual(2);
    }
  });
});
