// Owner follow-up, 17 Nov 2026 (HOME_COUNTRY_ENABLED=1): someone who lives abroad gets messages on their own clock. Once they say where
// they live, the time zone follows: a country with one zone at once; a country with several after one question ("What time is it there
// right now?"). Through the real router where it can be, on a fake clock. No network, no model.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, createRealClock, isQuietHours, localAt, localMinutes, localParts, toLocalIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { onboardUser } from '../src/brain/onboard';
import { HOME_TZ_KEY, clockCandidates, homeTimeWaiting } from '../src/brain/homeTurn';
import { HOME_MARKETS, homeMarket, homeZoneOf, zoneAtTime, zoneNamed, zoneWord } from '../src/bank/markets';
import { syncTimeZone, timeZoneFor } from '../src/bank/countries';
import { tickUser } from '../src/scheduler/scheduler';
import { mergeFetched } from '../src/bank/sync';
import { plaidDay } from '../src/bank/plaid';
import { buildExport } from '../src/lock/export';
import { dataSummaryOf } from '../src/brain/dataTurn';
import { removeUser } from '../src/brain/identity';
import { checkMessage } from '../src/copy/format';
import { isSupportedMarket } from '../src/search/offers';
import * as hc from '../src/copy/home';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Txn, UserState } from '../src/types';

const PHONE = '+447700900123';
const ON = { HOME_COUNTRY_ENABLED: '1', SEARCH_ENABLED: '1' };
const WINTER = '2026-11-17T23:00:00Z'; // Toronto 18:00, Regina 17:00, Halifax 19:00, St John's 19:30
// Winnipeg, Edmonton and Vancouver in winter depend on the time zone data: up to tzdata 2026a they go to standard time on 1 Nov 2026
// (17:00, 16:00, 15:00 here); from 2026e they stay on daylight time all year (18:00, 17:00, 16:00). Node 22.23.1 ships 2026a, 22.23.4
// (CI) 2026e. No test relies on either: winter clock answers use Toronto, Halifax, St John's or the US.
const SUMMER = '2026-07-15T22:00:00Z'; // Toronto 18:00, Winnipeg 17:00, Edmonton/Regina 16:00, Vancouver 15:00 (daylight time; Regina has none)

function env(o: Record<string, string>) {
  for (const k of ['HOME_COUNTRY_ENABLED', 'SEARCH_ENABLED']) vi.stubEnv(k, o[k] ?? '');
}
beforeEach(() => env({}));
afterEach(() => { vi.unstubAllEnvs(); });

interface World { deps: Deps; userId: string; clock: ReturnType<typeof createClock>; say: (t: string) => Promise<OutboundMessage[]>; state: () => UserState }

/** A demo persona on a UK phone (London time), first questions out of the way. */
async function world(at = WINTER): Promise<World> {
  const store = createStore();
  const clock = createClock(at);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test' } as Deps;
  const { userId } = await signUp(deps, { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true });
  for (const q of store.require(userId).questions) if (q.status === 'asked' || q.status === 'queued') q.status = 'skipped';
  return { deps, userId, clock, say: (text) => handleInbound(deps, { userId, text, channel: 'simulator' }), state: () => store.require(userId) };
}

const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
const searchable = (code: string) => isSupportedMarket(code, homeMarket(code)!.currency, true);
/** The saved line as the person gets it (search coverage decides part of the wording). */
const saved = (code: string, extra: { askTime?: boolean; zone?: string } = {}) =>
  hc.homeSaved(homeMarket(code)!, { how: 'named', searchable: searchable(code), searchOn: true, ...extra });
const tzAsks = (s: UserState) => (s.asked ?? []).filter((e) => e.key === HOME_TZ_KEY);
const sentences = (text: string): number => text.split(/(?<=[.!?])\s+/).filter((x) => /\p{L}/u.test(x)).length;

// ---------------------------------------------------------------------------

describe('the zone table', () => {
  it('every zone is a real IANA zone, every country has at least one, and none repeats inside a country', () => {
    for (const m of HOME_MARKETS) {
      expect(m.zones.length, m.code).toBeGreaterThan(0);
      expect(new Set(m.zones).size, m.code).toBe(m.zones.length);
      for (const z of m.zones) expect(() => new Intl.DateTimeFormat('en-GB', { timeZone: z }), z).not.toThrow();
    }
  });

  it('main zone first; several zones only for the US, Canada, Australia, Brazil and Mexico', () => {
    expect(HOME_MARKETS.filter((m) => m.zones.length > 1).map((m) => m.code).sort()).toEqual(['AU', 'BR', 'CA', 'MX', 'US']);
    const first = Object.fromEntries(HOME_MARKETS.map((m) => [m.code, m.zones[0]]));
    expect(first).toMatchObject({ GB: 'Europe/London', NG: 'Africa/Lagos', US: 'America/New_York', CA: 'America/Toronto', AU: 'Australia/Sydney',
      ES: 'Europe/Madrid', PT: 'Europe/Lisbon', NZ: 'Pacific/Auckland', IN: 'Asia/Kolkata', DE: 'Europe/Berlin', IE: 'Europe/Dublin' });
    for (const z of ['America/Vancouver', 'America/St_Johns', 'America/Regina', 'America/Halifax', 'America/Winnipeg', 'America/Edmonton']) expect(homeMarket('CA')!.zones).toContain(z);
    for (const z of ['America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu']) expect(homeMarket('US')!.zones).toContain(z);
    for (const z of ['Australia/Brisbane', 'Australia/Adelaide', 'Australia/Darwin', 'Australia/Perth']) expect(homeMarket('AU')!.zones).toContain(z);
  });

  it('names a zone the way a sentence says it', () => {
    expect(zoneWord('Europe/London')).toBe('UK');
    expect(zoneWord('Europe/Berlin')).toBe('German');
    expect(zoneWord('America/Vancouver')).toBe('Vancouver');
    expect(zoneWord('America/Los_Angeles')).toBe('Los Angeles');
    expect(zoneWord('America/St_Johns')).toBe("St John's");
  });
});

describe('clock helpers work for any IANA zone, across a DST change', () => {
  // America/Los_Angeles, not Vancouver: British Columbia's clocks stopped changing in tzdata 2026e, so only LA has this switch in every
  // copy of the data (Node 22.23.1 ships 2026a, 22.23.4 ships 2026e).
  it('America/Los_Angeles: PDT until 1 Nov 2026, PST after', () => {
    expect(localAt('2026-10-31', '08:00', 'America/Los_Angeles').toISOString()).toBe('2026-10-31T15:00:00.000Z');
    expect(localAt('2026-11-01', '08:00', 'America/Los_Angeles').toISOString()).toBe('2026-11-01T16:00:00.000Z');
    expect(toLocalIsoDay(new Date('2026-11-18T07:30:00Z'), 'America/Los_Angeles')).toBe('2026-11-17');
    expect(localMinutes(new Date('2026-11-01T08:30:00Z'), 'America/Los_Angeles')).toBe(1 * 60 + 30); // 01:30 PDT
    expect(localMinutes(new Date('2026-11-01T09:30:00Z'), 'America/Los_Angeles')).toBe(1 * 60 + 30); // 01:30 PST, the hour again
    expect(isQuietHours(new Date('2026-11-17T16:30:00Z'), 'America/Los_Angeles')).toBe(false); // 08:30
    expect(isQuietHours(new Date('2026-11-18T06:00:00Z'), 'America/Los_Angeles')).toBe(true); // 22:00
  });

  it('Australia/Perth has no DST (Sydney does: 4 Oct 2026), so the gap between them moves', () => {
    expect(localAt('2026-10-03', '08:00', 'Australia/Perth').toISOString()).toBe('2026-10-03T00:00:00.000Z');
    expect(localAt('2026-10-05', '08:00', 'Australia/Perth').toISOString()).toBe('2026-10-05T00:00:00.000Z');
    expect(localAt('2026-10-03', '08:00', 'Australia/Sydney').toISOString()).toBe('2026-10-02T22:00:00.000Z');
    expect(localAt('2026-10-05', '08:00', 'Australia/Sydney').toISOString()).toBe('2026-10-04T21:00:00.000Z');
    expect(localParts(new Date('2026-10-04T16:30:00Z'), 'Australia/Perth')).toMatchObject({ day: 5, hour: 0, minute: 30, weekday: 1 });
  });
});

describe('timeZoneFor', () => {
  const uk = { phone: PHONE, tz: 'Europe/London' };
  it('flag off: exactly as before, whatever homeCountry / homeTz say', () => {
    expect(timeZoneFor({ ...uk, homeCountry: 'DE' }, {})).toBe('Europe/London');
    expect(timeZoneFor({ ...uk, homeCountry: 'CA', homeTz: 'America/Vancouver' }, { HOME_COUNTRY_ENABLED: 'true' })).toBe('Europe/London');
  });
  it('flag on: a known one-zone country decides; a picked zone of a several-zone country decides; else the bank as before', () => {
    expect(timeZoneFor({ ...uk, homeCountry: 'DE' }, ON)).toBe('Europe/Berlin');
    expect(timeZoneFor({ ...uk, homeCountry: 'CA' }, ON)).toBe('Europe/London');
    expect(timeZoneFor({ ...uk, homeCountry: 'CA', homeTz: 'America/Vancouver' }, ON)).toBe('America/Vancouver');
    // A zone that does not belong to the country (or is not a zone) is ignored.
    expect(timeZoneFor({ ...uk, homeCountry: 'CA', homeTz: 'Australia/Perth' }, ON)).toBe('Europe/London');
    expect(timeZoneFor({ ...uk, homeCountry: 'CA', homeTz: 'Mars/Olympus' }, ON)).toBe('Europe/London');
    expect(timeZoneFor({ ...uk, homeCountry: 'DE', homeTz: 'America/Vancouver' }, ON)).toBe('Europe/Berlin');
    expect(timeZoneFor({ ...uk }, ON)).toBe('Europe/London');
    expect(timeZoneFor({ phone: '+2348012345678' }, ON)).toBe('Africa/Lagos');
    expect(homeZoneOf({ homeCountry: 'XX' })).toBeUndefined();
  });
  it('callers pass nothing: process.env decides', () => {
    expect(timeZoneFor({ ...uk, homeCountry: 'DE' })).toBe('Europe/London');
    env(ON);
    expect(timeZoneFor({ ...uk, homeCountry: 'DE' })).toBe('Europe/Berlin');
  });
});

describe('reading the answer', () => {
  it('clock readings', () => {
    expect(clockCandidates('3pm')).toEqual([900]);
    expect(clockCandidates('3:20 pm')).toEqual([920]);
    expect(clockCandidates('15:20')).toEqual([920]);
    expect(clockCandidates('3')).toEqual([180, 900]);
    expect(clockCandidates('about 3.20')).toEqual([200, 920]);
    expect(clockCandidates('quarter past 3')).toEqual([195, 915]);
    expect(clockCandidates('half 3')).toEqual([210, 930]);
    expect(clockCandidates('quarter to 4 in the afternoon')).toEqual([945]);
    expect(clockCandidates('12am')).toEqual([0]);
    expect(clockCandidates('noon')).toEqual([720]);
    expect(clockCandidates('3pmish')).toEqual([900]);
    for (const t of ['25:00', 'later', 'spent 3 on coffee', '13pm']) expect(clockCandidates(t), t).toEqual([]);
  });

  it('picks the zone whose clock reads it now, winter and summer (DST from Intl), ties to the first in table order', () => {
    const w = new Date(WINTER);
    const s = new Date(SUMMER);
    expect(zoneAtTime('US', [900], w)).toBe('America/Los_Angeles');
    expect(zoneAtTime('CA', [900], s)).toBe('America/Vancouver'); // PDT in every copy of the data
    expect(zoneAtTime('US', [1020], w)).toBe('America/Chicago');
    expect(zoneAtTime('CA', [960], s)).toBe('America/Edmonton'); // Regina is the same now: Edmonton comes first
    expect(zoneAtTime('CA', [1170], w)).toBe('America/St_Johns'); // 19:30
    expect(zoneAtTime('CA', [1140], w)).toBe('America/Halifax');
    expect(zoneAtTime('US', [960], w)).toBe('America/Denver'); // Denver and Phoenix both 16:00 in winter
    expect(zoneAtTime('US', [900], s)).toBe('America/Los_Angeles'); // LA and Phoenix both 15:00 in summer
    expect(zoneAtTime('US', [960], s)).toBe('America/Denver');
    expect(zoneAtTime('US', [900 + 20], w)).toBe('America/Los_Angeles');
    expect(zoneAtTime('US', [900 + 21], w)).toBeUndefined(); // 15:21 is nobody's clock in the US at 23:00Z (Denver is 16:00)
    expect(zoneAtTime('CA', [9 * 60], w)).toBeUndefined();
    // Southern winter (July): Sydney and Brisbane both AEST -> Sydney; November: Sydney is on AEDT, Brisbane is not.
    expect(zoneAtTime('AU', [8 * 60], s)).toBe('Australia/Sydney');
    expect(zoneAtTime('AU', [9 * 60], w)).toBe('Australia/Brisbane');
    expect(zoneAtTime('AU', [7 * 60], w)).toBe('Australia/Perth');
  });

  it('zone and city words, per country only', () => {
    expect(zoneNamed('CA', 'Pacific')).toBe('America/Vancouver');
    expect(zoneNamed('CA', 'pacific time')).toBe('America/Vancouver');
    expect(zoneNamed('CA', 'Vancouver')).toBe('America/Vancouver');
    expect(zoneNamed('US', 'Pacific Standard Time')).toBe('America/Los_Angeles');
    expect(zoneNamed('US', 'LA')).toBe('America/Los_Angeles');
    expect(zoneNamed('US', 'eastern')).toBe('America/New_York');
    expect(zoneNamed('AU', 'Perth')).toBe('Australia/Perth');
    expect(zoneNamed('CA', 'Perth')).toBeUndefined();
    expect(zoneNamed('DE', 'Berlin')).toBeUndefined(); // one zone: nothing to pick
    expect(zoneNamed('CA', 'borrowed')).toBeUndefined();
  });
});

describe('flag off', () => {
  it('saying where they live (with the switch off) changes no time zone and asks nothing', async () => {
    const w = await world();
    for (const t of ['I moved to Germany', 'I live in Canada', 'my time zone is Pacific', 'what time zone am I in']) {
      const out = await w.say(t);
      for (const m of out) expect(m.text).not.toMatch(/time\b.*\?|use .* time|I'm using/);
    }
    expect(w.state().profile.tz).toBe('Europe/London');
    expect(w.state().profile.homeTz).toBeUndefined();
  });
});

describe('one zone: the time zone follows at once, said once', () => {
  it('"I moved to Germany" -> Berlin time, in the saved line, within the copy rules', async () => {
    env(ON);
    const w = await world();
    const out = await w.say('I moved to Germany');
    expect(texts(out)).toEqual([saved('DE', { zone: 'German' })]);
    expect(hc.homeSaved(homeMarket('DE')!, { how: 'named', searchable: true, searchOn: true, zone: 'German' })).toBe("Got it. I'll search shops in Germany and use German time from now on.");
    expect(hc.homeSaved(homeMarket('DE')!, { how: 'named', searchable: false, searchOn: true, zone: 'German' })).toBe("Got it, you live in Germany, so I'll use German time. I can't search shops there yet.");
    expect(w.state().profile.tz).toBe('Europe/Berlin');
    expect(tzAsks(w.state())).toEqual([]);
    expect(checkMessage(out[0].text, 'reply')).toEqual([]);
  });

  it('the UK, where they already are on UK time, says nothing about time', async () => {
    env(ON);
    const w = await world();
    expect(texts(await w.say('I live in the UK'))).toEqual([saved('GB')]);
    expect(w.state().profile.tz).toBe('Europe/London');
  });
});

describe('several zones: one question, and the answer picks the zone', () => {
  it('winter: "I live in Canada" asks the time; "6pm" -> Toronto', async () => {
    env(ON);
    const w = await world(WINTER);
    const ask = await w.say('I live in Canada');
    expect(ask.map((m) => [m.kind, m.text])).toEqual([['question', saved('CA', { askTime: true })]]);
    expect(hc.homeSaved(homeMarket('CA')!, { how: 'named', searchable: true, searchOn: true, askTime: true })).toBe("Got it, I'll search shops in Canada. What time is it there right now?");
    expect(checkMessage(ask[0].text, 'question')).toEqual([]);
    expect(sentences(ask[0].text)).toBeLessThanOrEqual(2);
    expect(w.state().profile.tz).toBe('Europe/London'); // the bank's zone stands until they answer
    expect(homeTimeWaiting(w.state(), w.clock.now())).toBe('first');
    expect(texts(await w.say("It's 6pm"))).toEqual(["Got it, I'll use Toronto time."]);
    const p = w.state().profile;
    expect([p.homeTz, p.tz, p.homeTzAt]).toEqual(['America/Toronto', 'America/Toronto', w.clock.now().toISOString()]);
    expect(tzAsks(w.state()).map((e) => e.outcome)).toEqual(['answered']);
  });

  it('summer: "4pm" in Canada -> Edmonton (Regina ties and comes later)', async () => {
    env(ON);
    const w = await world(SUMMER);
    await w.say('I live in Canada');
    expect(texts(await w.say('4pm'))).toEqual(["Got it, I'll use Edmonton time."]);
    expect(w.state().profile.tz).toBe('America/Edmonton');
  });

  it('US winter: "4pm" -> Denver (Phoenix ties); "quarter past 3" in summer -> Los Angeles', async () => {
    env(ON);
    const a = await world(WINTER);
    await a.say("I'm based in the US");
    expect(texts(await a.say('4pm'))).toEqual(["Got it, I'll use Denver time."]);
    const b = await world(SUMMER);
    await b.say('I live in the US');
    expect(texts(await b.say('quarter past 3'))).toEqual(["Got it, I'll use Los Angeles time."]);
  });

  for (const [country, word, zone, city] of [
    ['Canada', 'Pacific', 'America/Vancouver', 'Vancouver'], ['the US', 'LA', 'America/Los_Angeles', 'Los Angeles'],
    ['Australia', 'Perth', 'Australia/Perth', 'Perth'], ['Canada', 'Newfoundland time', 'America/St_Johns', "St John's"],
  ] as const) {
    it(`a word answers it: ${country} + "${word}" -> ${zone}`, async () => {
      env(ON);
      const w = await world();
      await w.say(`I live in ${country}`);
      expect(texts(await w.say(word))).toEqual([`Got it, I'll use ${city} time.`]);
      expect(w.state().profile.tz).toBe(zone);
    });
  }

  it('the answer to the home question itself carries the time question (yes to an assumed Canada)', async () => {
    env(ON);
    const w = await world();
    w.state().profile.homeCountry = undefined;
    // An assumed CAD bank: the "yes" path. (Set by hand: the demo persona banks in GBP.)
    const q = hc.homeSaved(homeMarket('CA')!, { how: 'yes', searchable: true, searchOn: true, askTime: true });
    expect(q).toBe("Got it, I'll search Canadian shops. What time is it there right now?");
  });

  it('unreadable: one re-ask, then dropped with one line; never a loop; the bank zone stays', async () => {
    env(ON);
    const w = await world(WINTER);
    await w.say('I live in Canada');
    expect(texts(await w.say('9am'))).toEqual([hc.HOME_TIME_AGAIN]); // nobody in Canada is at 9am now
    expect(homeTimeWaiting(w.state(), w.clock.now())).toBe('again');
    expect(texts(await w.say('about 7 in the morning'))).toEqual([`I'll keep using UK time for now. You can tell me your time zone any time, like "Toronto time".`]);
    expect(homeTimeWaiting(w.state(), w.clock.now())).toBeNull();
    expect(w.state().profile.tz).toBe('Europe/London');
    expect(w.state().profile.homeTz).toBeUndefined();
    expect(tzAsks(w.state())).toHaveLength(2);
    // Saying Canada again: the question is used up for Canada, so one line says which time stays (never silent, no question).
    const again = await w.say('I live in Canada');
    expect(again.map((m) => m.kind)).toEqual(['reply']);
    expect(again[0].text).toBe(`Got it, I'll search shops in Canada. I'm still on UK time, so tell me your time zone if that's wrong, like "my time zone is ${'Toronto'}".`);
    expect(sentences(again[0].text)).toBeLessThanOrEqual(2);
    expect(tzAsks(w.state())).toHaveLength(2);
    // Moving to another several-zone country asks again: the limit is per country they live in.
    const out = await w.say('I moved to the US');
    expect(out.map((m) => m.kind)).toEqual(['question']);
    expect(tzAsks(w.state())).toHaveLength(3);
  });

  it('Canada, then the UK, then Canada again: asked again, never stuck on UK time in silence (Terra live test 17 Nov)', async () => {
    env(ON);
    const w = await world(WINTER);
    await w.say('I live in Canada');
    await w.say('what can I spend today'); // the question lapses
    await w.say('I live in Australia');
    await w.say('not sure');
    await w.say('I live in the UK');
    const back = await w.say('I live in Canada');
    expect(back.map((m) => m.kind)).toEqual(['question']);
    expect(back[0].text).toContain(hc.HOME_TIME_Q);
    expect(texts(await w.say('6pm'))).toEqual(["Got it, I'll use Toronto time."]);
    expect(w.state().profile.tz).toBe('America/Toronto');
  });

  it('"not sure" closes it politely, bank zone stays', async () => {
    env(ON);
    const w = await world();
    await w.say('I live in Australia');
    expect(texts(await w.say('not sure'))).toEqual(["No problem, I'll keep using UK time."]);
    expect(w.state().profile.tz).toBe('Europe/London');
  });

  it('something unrelated is routed as usual (same as flag off) and the question lapses', async () => {
    env(ON);
    const on = await world();
    await on.say('I live in Canada');
    const gotOn = await on.say('what can I spend today');
    env({});
    const off = await world();
    const gotOff = await off.say('what can I spend today');
    expect(texts(gotOn)).toEqual(texts(gotOff));
    env(ON);
    expect(homeTimeWaiting(on.state(), on.clock.now())).toBeNull();
    expect(tzAsks(on.state()).map((e) => e.outcome)).toEqual(['ignored']);
    await on.say('3pm'); // too late: not taken as the answer
    expect(on.state().profile.homeTz).toBeUndefined();
  });

  it('asked at most twice per country: answered in Canada, then moved to the US: asked again, one re-ask, then dropped', async () => {
    env(ON);
    const w = await world(WINTER);
    await w.say('I live in Canada');
    await w.say('6pm');
    const moved = await w.say('I moved to the US');
    expect(moved.map((m) => m.kind)).toEqual(['question']);
    expect(w.state().profile.homeTz).toBeUndefined(); // moving clears the old zone
    expect(w.state().profile.tz).toBe('Europe/London');
    // A new country gets its own one re-ask, then the miss is dropped.
    expect(texts(await w.say('9am'))).toEqual([hc.HOME_TIME_AGAIN]);
    expect(texts(await w.say('about 7 in the morning'))[0]).toMatch(/^I'll keep using UK time for now\./);
    expect(tzAsks(w.state())).toHaveLength(3);
  });

  it('saying the same country again keeps the zone and does not ask', async () => {
    env(ON);
    const w = await world();
    await w.say('I live in Canada');
    await w.say('Pacific');
    const again = await w.say('I live in Canada');
    expect(again.map((m) => m.kind)).toEqual(['reply']);
    expect(w.state().profile.tz).toBe('America/Vancouver');
  });
});

describe('any time', () => {
  it('"my time zone is Pacific" / "I\'m on Toronto time" set it; "what time zone am I in" says it', async () => {
    env(ON);
    const w = await world(WINTER);
    await w.say('I live in Canada');
    await w.say('spent 5 on coffee'); // the question lapses
    expect(texts(await w.say('my time zone is Pacific'))).toEqual(["Got it, I'll use Vancouver time."]);
    expect(w.state().profile.tz).toBe('America/Vancouver');
    expect(texts(await w.say("I'm on Toronto time"))).toEqual(["Got it, I'll use Toronto time."]);
    expect(texts(await w.say('what time zone am I in?'))).toEqual(["I'm using Toronto time, so it's 6:00pm for you. Tell me if that's wrong."]);
    expect(texts(await w.say('What time do you think it is here?'))).toEqual(["I'm using Toronto time, so it's 6:00pm for you. Tell me if that's wrong."]);
    expect(texts(await w.say('my time zone is Perth'))).toEqual([`I don't know that time zone in Canada. Try a city, like "Toronto".`]);
    expect(w.state().profile.tz).toBe('America/Toronto');
  });

  it('before they have said a country, and in a one-zone country: an honest line, nothing changes', async () => {
    env(ON);
    const w = await world();
    expect(texts(await w.say('my time zone is Pacific'))).toEqual([`I'm using UK time for now. Tell me the country you live in first, like "I live in Canada".`]);
    await w.say('I moved to Germany');
    expect(texts(await w.say('set my time zone to Eastern'))).toEqual(["You live in Germany, so I use German time. Tell me if you've moved."]);
    expect(w.state().profile.tz).toBe('Europe/Berlin');
    expect(w.state().profile.homeTz).toBeUndefined();
  });

  for (const text of ['what time is it', "I don't have time", 'time to save', "I'm on borrowed time", 'is it time to pay rent', 'what time does Tesco close']) {
    it(`"${text}" is not read here (same reply as flag off)`, async () => {
      env(ON);
      const on = await world();
      await on.say('I live in Canada');
      await on.say('Pacific');
      const gotOn = await on.say(text);
      env({});
      const off = await world();
      const gotOff = await off.say(text);
      expect(texts(gotOn)).toEqual(texts(gotOff));
      expect(on.state().profile.tz).toBe('America/Vancouver');
    });
  }

  it('moving country clears the picked zone and re-derives', async () => {
    env(ON);
    const w = await world();
    await w.say('I live in Canada');
    await w.say('Vancouver');
    expect(texts(await w.say('I moved to Germany'))).toEqual([saved('DE', { zone: 'German' })]);
    const p = w.state().profile;
    expect([p.homeCountry, p.homeTz, p.homeTzAt, p.tz]).toEqual(['DE', undefined, undefined, 'Europe/Berlin']);
  });
});

describe('scheduler safety across the switch', () => {
  it('London -> Vancouver at 10:00 UTC: each slot at most once per local day, the rest at Vancouver local times, none in quiet hours', async () => {
    env(ON);
    let t = new Date('2026-11-16T12:00:00Z').getTime();
    const store = createStore();
    const clock = createRealClock(() => new Date(t));
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) } as Deps;
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true });
    for (const q of store.require(userId).questions) q.status = 'answered';
    store.require(userId).profile.dailyReminders = true;
    store.put(store.require(userId));
    const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });

    const firstSeen = new Map<string, string>(); // slot key -> the UTC time it was first recorded
    const end = new Date('2026-11-19T12:00:00Z').getTime();
    let switched = false;
    for (; t <= end; t += 5 * 60_000) {
      if (!switched && t >= new Date('2026-11-17T10:00:00Z').getTime()) {
        switched = true;
        await say('I live in Canada');
        expect(texts(await say('Pacific'))).toEqual(["Got it, I'll use Vancouver time."]); // named: Vancouver's winter clock depends on the tz data
        expect(store.require(userId).profile.tz).toBe('America/Vancouver');
      }
      await tickUser(deps, userId, new Date(t), { everyday: false });
      for (const k of store.require(userId).flags.slotsFired ?? []) if (!firstSeen.has(k)) firstSeen.set(k, new Date(t).toISOString());
    }
    const keys = store.require(userId).flags.slotsFired ?? [];
    expect(new Set(keys).size).toBe(keys.length); // no key twice: at most once per local day

    const at = (kind: string, day: string) => firstSeen.get(`${userId}|${kind}|${day}`);
    // Before the switch, 17 Nov ran on London time.
    expect(at('held', '2026-11-17')).toBe('2026-11-17T08:00:00.000Z');
    expect(at('reminder', '2026-11-17')).toBe('2026-11-17T08:30:00.000Z');
    // After: the rest of 17 Nov (Vancouver's 17 Nov, already begun) at Vancouver times, the morning ones not again. The UTC times come
    // from the time zone data (PST up to tzdata 2026a, UTC-7 all year from 2026e).
    const van = (day: string, hhmm: string) => localAt(day, hhmm, 'America/Vancouver').toISOString();
    expect(at('feed', '2026-11-17')).toBe(van('2026-11-17', '13:00'));
    expect(at('evening', '2026-11-17')).toBe(van('2026-11-17', '18:00'));
    expect(at('eod', '2026-11-17')).toBe(van('2026-11-17', '20:30'));
    // 18 Nov: every slot, at Vancouver times.
    expect(at('held', '2026-11-18')).toBe(van('2026-11-18', '08:00'));
    expect(at('reminder', '2026-11-18')).toBe(van('2026-11-18', '08:30'));
    expect(at('feed', '2026-11-18')).toBe(van('2026-11-18', '13:00'));
    expect(at('evening', '2026-11-18')).toBe(van('2026-11-18', '18:00'));
    expect(at('eod', '2026-11-18')).toBe(van('2026-11-18', '20:30'));

    // Nothing proactive went out in Vancouver's quiet hours after the switch, and no text was sent twice in one local day.
    const after = store.require(userId).outbox.filter((m) => m.at > '2026-11-17T10:00:00.000Z' && m.kind !== 'reply' && m.kind !== 'question');
    expect(after.length).toBeGreaterThan(0);
    for (const m of after) expect(isQuietHours(new Date(m.at), 'America/Vancouver'), `${m.kind} at ${m.at}`).toBe(false);
    const perDay = new Map<string, number>();
    for (const m of after) {
      const k = `${m.kind}|${toLocalIsoDay(new Date(m.at), 'America/Vancouver')}|${m.text}`;
      perDay.set(k, (perDay.get(k) ?? 0) + 1);
    }
    for (const [k, n] of perDay) expect(n, k).toBe(1);
  });

  it('bank days: new payments are dated in the new zone; ones already stored keep their dates', () => {
    const t = { authorized_datetime: '2026-11-18T05:00:00Z', date: '2026-11-18' } as Parameters<typeof plaidDay>[0];
    expect(plaidDay(t, 'Europe/London')).toBe('2026-11-18');
    expect(plaidDay(t, 'America/Vancouver')).toBe('2026-11-17');
    const stored = { id: 'tx1', date: '2026-11-18', amount: 500, description: 'Coffee', pending: false } as Txn;
    const again = { ...stored, date: '2026-11-17' } as Txn;
    const fresh = { id: 'tx2', date: '2026-11-17', amount: 300, description: 'Bus', pending: false } as Txn;
    const r = mergeFetched([stored], [again, fresh], { pendingComplete: true, mergeCash: false });
    expect(r.kept.find((x) => x.id === 'tx1')!.date).toBe('2026-11-18');
    expect(r.added.map((x) => [x.id, x.date])).toEqual([['tx2', '2026-11-17']]);
  });
});

describe('kept, shown, exported and deleted', () => {
  it('export and "what data do you have" hold the zone once picked; deleting removes it', async () => {
    env(ON);
    const w = await world();
    const none = buildExport(w.state(), { now: w.clock.now() }) as { profile: Record<string, unknown> };
    expect(none.profile).not.toHaveProperty('chosenTimeZone');
    expect(dataSummaryOf(w.state(), w.clock.now())).not.toContain(hc.DATA_HOME_TZ);
    await w.say('I live in Canada');
    await w.say('Pacific');
    const file = buildExport(w.state(), { now: w.clock.now() }) as { profile: Record<string, unknown> };
    expect(file.profile).toMatchObject({ chosenTimeZone: 'America/Vancouver', chosenTimeZoneSetAt: w.state().profile.homeTzAt, timeZone: 'America/Vancouver' });
    expect(dataSummaryOf(w.state(), w.clock.now())).toContain(hc.DATA_HOME_TZ);
    removeUser(w.deps, w.userId);
    expect(w.deps.store.get(w.userId)).toBeUndefined();
  });

  it('the store re-derives the zone on load (syncTimeZone keeps the picked zone)', () => {
    env(ON);
    const p = { phone: PHONE, tz: 'Europe/London', homeCountry: 'CA', homeTz: 'America/Vancouver' } as UserState['profile'];
    syncTimeZone(p);
    expect(p.tz).toBe('America/Vancouver');
    env({});
    syncTimeZone(p);
    expect(p.tz).toBe('Europe/London');
  });
});
