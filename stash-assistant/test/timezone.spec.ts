// Task 1.1: every user has a time zone (UK: Europe/London, Nigeria: Africa/Lagos) and it
// drives quiet hours, "today" and every scheduled time. Lagos is UTC+1 all year; London is
// UTC+0 in winter and UTC+1 in summer, so the two agree in summer and are an hour apart in winter.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { describe, expect, it } from 'vitest';
import { createStore, newUserState } from '../src/store/store';
import { createClock, isQuietHours, localAt, localMinutes, localParts, londonAt, toIsoDay, toLocalIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { signUp } from './support/signUp';
import { ADMIN_ENV } from './support/admin';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { timeZoneFor } from '../src/bank/countries';
import { mapMonoTxn } from '../src/bank/mono';
import { advanceTo } from '../src/scheduler/scheduler';
import { runScenario } from '../src/scheduler/scenarios';
import { createProviders } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { generateDay } from '../src/fixtures/generate';
import { getPersona } from '../src/fixtures/personas';
import type { Deps, OutboundKind, OutboundMessage, Profile } from '../src/types';

// The Lagos trial test below is about the clock, not the price: give Nigeria a price so its trial runs (with no price a Nigerian trial
// has no pay link and no end: test/price.spec.ts).
process.env.PRICE_NG_MONTHLY = '300000';

const LAGOS = 'Africa/Lagos';
const LONDON = 'Europe/London';
const LAGOS_PHONE = '+2348012345678';
const UK_PHONE = '+447700900123';
const NO_FEED = { everyday: false } as const;

/** UTC offset of a zone at an instant, in minutes (London: 0 in winter, 60 in summer). */
function offsetMinutes(d: Date, tz: string): number {
  const p = localParts(d, tz);
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(d.getTime() / 60_000) * 60_000) / 60_000;
}
const z = (iso: string) => new Date(iso);

async function world(startIso: string, users: { phone: string; name: string }[], persona: 'sam' | 'alex' = 'sam') {
  const store = createStore();
  const clock = createClock(startIso);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const ids: string[] = [];
  for (const u of users) {
    const { userId } = await signUp(deps, { name: u.name, phone: u.phone, personaId: persona, consent: true });
    for (const q of store.require(userId).questions) q.status = 'answered';
    ids.push(userId);
  }
  const say = (userId: string, text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const of = (userId: string, kind: OutboundKind): OutboundMessage[] => store.require(userId).outbox.filter((m) => m.kind === kind);
  return { store, clock, deps, ids, say, of };
}

describe('timeZoneFor: one function decides the zone', () => {
  const p = (o: Partial<Profile> & { phone: string }) => o;

  it('UK phone is London, Nigerian phone is Lagos, anything unknown is London', () => {
    expect(timeZoneFor(p({ phone: UK_PHONE }))).toBe(LONDON);
    expect(timeZoneFor(p({ phone: LAGOS_PHONE }))).toBe(LAGOS);
    expect(timeZoneFor(p({ phone: '+15551234567' }))).toBe(LONDON);
    expect(timeZoneFor(p({ phone: '' }))).toBe(LONDON);
  });

  it('the country they bank in beats the phone, and the currency beats the phone', () => {
    expect(timeZoneFor(p({ phone: UK_PHONE, country: 'NG' }))).toBe(LAGOS);
    expect(timeZoneFor(p({ phone: LAGOS_PHONE, country: 'GB' }))).toBe(LONDON);
    expect(timeZoneFor(p({ phone: UK_PHONE, currency: 'NGN' }))).toBe(LAGOS);
    expect(timeZoneFor(p({ phone: LAGOS_PHONE, currency: 'GBP' }))).toBe(LONDON);
  });

  it('a stored zone is only the last resort', () => {
    expect(timeZoneFor(p({ phone: '+15551234567', tz: LAGOS }))).toBe(LAGOS);
    expect(timeZoneFor(p({ phone: LAGOS_PHONE, tz: LONDON }))).toBe(LAGOS); // the old hard-coded default
  });

  it('is stored on the user at sign-up and follows a corrected country', async () => {
    const w = await world('2026-11-09T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }, { phone: UK_PHONE, name: 'Sam' }]);
    expect(w.store.require(w.ids[0]).profile.tz).toBe(LAGOS);
    expect(w.store.require(w.ids[1]).profile.tz).toBe(LONDON);
    const fresh = newUserState({
      userId: 'u9', name: 'Tunde', phone: UK_PHONE, personaId: 'sam', tz: LONDON, country: 'NG',
      dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
    }, []);
    expect(fresh.profile.tz).toBe(LAGOS);
  });

  it('existing stored users: Nigerian ones become Lagos, everyone else stays London', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-tz-'));
    try {
      const file = join(dir, 'state.json');
      const mk = (userId: string, phone: string, extra: Partial<Profile> = {}) => {
        const s = newUserState({ userId, name: userId, phone, personaId: 'sam', tz: LONDON, dailyReminders: false, paused: false, consentAt: '', joinedAt: '', ...extra }, []);
        s.profile.tz = LONDON; // what every record written before this change says
        return s;
      };
      const users = {
        ng: mk('ng', LAGOS_PHONE), uk: mk('uk', UK_PHONE), odd: mk('odd', '+15551234567'),
        ngCurrency: mk('ngCurrency', UK_PHONE, { currency: 'NGN' }),
      };
      writeFileSync(file, JSON.stringify({ version: 1, meta: {}, users }));
      const store = createStore({ file });
      expect(['ng', 'uk', 'odd', 'ngCurrency'].map((id) => store.get(id)!.profile.tz)).toEqual([LAGOS, LONDON, LONDON, LAGOS]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('zone-aware clock helpers', () => {
  it('the offsets really differ in this test run (London winter vs summer; Lagos never)', () => {
    expect(offsetMinutes(z('2026-01-15T12:00:00Z'), LONDON)).toBe(0);
    expect(offsetMinutes(z('2026-07-15T12:00:00Z'), LONDON)).toBe(60);
    expect(offsetMinutes(z('2026-01-15T12:00:00Z'), LAGOS)).toBe(60);
    expect(offsetMinutes(z('2026-07-15T12:00:00Z'), LAGOS)).toBe(60);
  });

  it('localAt and localParts are inverses in both zones, winter and summer', () => {
    for (const day of ['2026-01-15', '2026-07-15', '2026-03-29', '2026-10-25']) {
      for (const tz of [LONDON, LAGOS]) {
        for (const hhmm of ['00:00', '08:00', '18:00', '20:30', '21:30', '23:59']) {
          const at = localAt(day, hhmm, tz);
          const p = localParts(at, tz);
          expect(`${toLocalIsoDay(at, tz)} ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`, `${tz} ${day} ${hhmm}`).toBe(`${day} ${hhmm}`);
        }
      }
    }
  });

  it('Lagos wall times are the same instant all year; London wall times move with the clocks', () => {
    expect(localAt('2026-01-15', '18:00', LAGOS).toISOString()).toBe('2026-01-15T17:00:00.000Z');
    expect(localAt('2026-07-15', '18:00', LAGOS).toISOString()).toBe('2026-07-15T17:00:00.000Z');
    expect(localAt('2026-01-15', '18:00', LONDON).toISOString()).toBe('2026-01-15T18:00:00.000Z');
    expect(localAt('2026-07-15', '18:00', LONDON).toISOString()).toBe('2026-07-15T17:00:00.000Z');
  });

  it('the London helpers are the same functions pinned to London', () => {
    const d = z('2026-07-01T23:30:00Z');
    expect(toIsoDay(d)).toBe(toLocalIsoDay(d, LONDON));
    expect(londonAt('2026-07-01', '08:30').toISOString()).toBe(localAt('2026-07-01', '08:30', LONDON).toISOString());
    expect(isQuietHours(d)).toBe(isQuietHours(d, LONDON));
    expect(localMinutes(d)).toBe(localMinutes(d, LONDON));
  });

  it('"today" for a Lagos user at 23:30 UTC in winter is the next calendar day (00:30 Lagos)', () => {
    const d = z('2026-11-09T23:30:00Z');
    expect(toLocalIsoDay(d, LAGOS)).toBe('2026-11-10');
    expect(toLocalIsoDay(d, LONDON)).toBe('2026-11-09');
    expect(localMinutes(d, LAGOS)).toBe(30);
  });
});

describe('quiet hours are 21:30 to 08:00 in the user\'s own time', () => {
  it('Lagos, winter (London is an hour behind): 20:30Z is 21:30 Lagos, which is quiet; London is not', () => {
    const d = z('2026-01-15T20:30:00Z');
    expect(isQuietHours(d, LAGOS)).toBe(true);
    expect(isQuietHours(d, LONDON)).toBe(false);
    expect(isQuietHours(z('2026-01-15T20:29:00Z'), LAGOS)).toBe(false);
    // 21:00 London in winter is 22:00 Lagos.
    expect(isQuietHours(londonAt('2026-01-15', '21:00'), LAGOS)).toBe(true);
    expect(isQuietHours(londonAt('2026-01-15', '21:00'), LONDON)).toBe(false);
  });

  it('Lagos, winter morning: 07:00Z is 08:00 Lagos (not quiet) but 07:00 London (quiet)', () => {
    expect(isQuietHours(z('2026-01-15T07:00:00Z'), LAGOS)).toBe(false);
    expect(isQuietHours(z('2026-01-15T06:59:00Z'), LAGOS)).toBe(true);
    expect(isQuietHours(z('2026-01-15T07:00:00Z'), LONDON)).toBe(true);
    expect(isQuietHours(z('2026-01-15T08:00:00Z'), LONDON)).toBe(false);
  });

  it('Lagos, summer (London is on BST, so the two agree): 21:00 is not quiet, 21:30 is, 08:00 is not', () => {
    expect(isQuietHours(z('2026-07-15T20:00:00Z'), LAGOS)).toBe(false);
    expect(isQuietHours(z('2026-07-15T20:00:00Z'), LONDON)).toBe(false);
    expect(isQuietHours(z('2026-07-15T20:30:00Z'), LAGOS)).toBe(true);
    expect(isQuietHours(z('2026-07-15T20:30:00Z'), LONDON)).toBe(true);
    expect(isQuietHours(z('2026-07-15T06:59:00Z'), LAGOS)).toBe(true);
    expect(isQuietHours(z('2026-07-15T07:00:00Z'), LAGOS)).toBe(false);
  });

  it('a Lagos user\'s bank feed at their 22:00 holds the over-alert, but the same instant is fine for London', async () => {
    const w = await world('2026-11-09T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }, { phone: UK_PHONE, name: 'Sam' }]);
    const [lagos, london] = w.ids;
    await advanceTo(w.deps, z('2026-11-10T11:00:00Z'), NO_FEED);
    // 21:15Z = 22:15 Lagos (quiet), 21:15 London (not quiet) in winter.
    w.clock.set('2026-11-10T21:15:00Z');
    const big = (id: string) => ({ id, date: '2026-11-10', amount: -90000, description: 'BIG SHOP', type: 'card' as const, category: 'Shopping' as const });
    await afterNewTxns(w.deps, lagos, [big('big_l')], { source: 'bank' });
    await afterNewTxns(w.deps, london, [big('big_u')], { source: 'bank' });
    expect(w.of(lagos, 'over_alert')).toHaveLength(0);
    expect(w.store.require(lagos).flags.heldOverAlert).toBe(true);
    expect(w.of(london, 'over_alert')).toHaveLength(1);
  });
});

describe('"today" for the user', () => {
  it('a Lagos user at 23:30 UTC in winter is already on the next day: snapshot and a logged spend', async () => {
    const w = await world('2026-11-09T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }, { phone: UK_PHONE, name: 'Sam' }]);
    const [lagos, london] = w.ids;
    w.clock.set('2026-11-09T23:30:00Z');
    expect(refresh(w.store.require(lagos), w.clock.now()).today).toBe('2026-11-10');
    expect(refresh(w.store.require(london), w.clock.now()).today).toBe('2026-11-09');
    await w.say(lagos, 'spent 5 on coffee');
    await w.say(london, 'spent 5 on coffee');
    const last = (id: string) => w.store.require(id).txns.at(-1)!;
    expect(last(lagos).date).toBe('2026-11-10');
    expect(last(london).date).toBe('2026-11-09');
  });

  it('Mono dates are Lagos calendar days', () => {
    const t = { id: 'x', narration: 'NIP/KUDA/SAMUEL OLAMIDE/TRANSFER 1', amount: 100, type: 'credit', date: '2026-11-09T23:30:00.000Z' };
    expect(mapMonoTxn(t).date).toBe('2026-11-10');
    expect(mapMonoTxn({ ...t, date: '2026-11-09T00:00:00.000Z' }).date).toBe('2026-11-09');
  });
});

/**
 * Task 8.5: a morning reminder with nothing important in it is the day's one message (no 20:30 after it, none on a day a promised message
 * keeps). These tests are about WHEN the slots fire, so most of the week is spent at the start: the week is then nearly used up, every
 * reminder of that week is important (it skips the cap, as every reminder did before), and each slot shows on every day as before.
 */
async function spendMostOfTheWeek(w: { store: { require(id: string): import('../src/types').UserState }; deps: Deps }, id: string, at: Date): Promise<void> {
  const state = w.store.require(id);
  const plan = refresh(state, at).plan;
  const day = toLocalIsoDay(at, timeZoneFor(state.profile));
  await afterNewTxns(w.deps, id, [{ id: `most_${day}`, date: day, amount: -Math.round(plan.available * 0.95), description: 'AMAZON.CO.UK*2H7', type: 'card', category: 'Shopping' }], { source: 'bank' });
}

describe('scheduled times follow the user\'s zone', () => {
  const utc = (m: OutboundMessage) => m.at;

  it('a winter week: Lagos messages fire at 08:30 / 18:00 / 20:30 Lagos (an hour before London\'s), London\'s are unchanged', async () => {
    // Mon 9 Nov 2026: London is on GMT, Lagos is UTC+1.
    expect(offsetMinutes(z('2026-11-10T12:00:00Z'), LONDON)).toBe(0);
    const w = await world('2026-11-09T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }, { phone: UK_PHONE, name: 'Sam' }]);
    const [lagos, london] = w.ids;
    for (const id of w.ids) await w.say(id, 'daily on');
    await w.say(lagos, "I'm going out on Thursday");
    await w.say(london, "I'm going out on Thursday");
    for (const id of w.ids) await spendMostOfTheWeek(w, id, w.clock.now()); // task 8.5: see spendMostOfTheWeek
    await advanceTo(w.deps, z('2026-11-16T12:00:00Z'), NO_FEED);

    const times = (id: string, kind: OutboundKind) => w.of(id, kind).map(utc);
    const days = ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16'];
    // 20:30 rebalance: every day except Sunday and Wednesday, whose 18:00 event text took its place.
    const eodDays = ['2026-11-09', '2026-11-10', '2026-11-12', '2026-11-13', '2026-11-14'];
    expect(times(lagos, 'eod_rebalance')).toEqual(eodDays.map((d) => localAt(d, '20:30', LAGOS).toISOString()));
    expect(times(london, 'eod_rebalance')).toEqual(eodDays.map((d) => localAt(d, '20:30', LONDON).toISOString()));
    expect(times(lagos, 'eod_rebalance')[0]).toBe('2026-11-09T19:30:00.000Z'); // 20:30 Lagos
    expect(times(london, 'eod_rebalance')[0]).toBe('2026-11-09T20:30:00.000Z'); // 20:30 London
    // 18:00 event text the evening before the plan.
    expect(times(lagos, 'event_eve')).toEqual([localAt('2026-11-11', '18:00', LAGOS).toISOString()]);
    expect(times(lagos, 'event_eve')).toEqual(['2026-11-11T17:00:00.000Z']);
    expect(times(london, 'event_eve')).toEqual(['2026-11-11T18:00:00.000Z']);
    // 08:30 daily reminder (reminders on) and the Sunday 18:00 review.
    expect(times(lagos, 'daily_reminder')).toEqual(days.map((d) => localAt(d, '08:30', LAGOS).toISOString()));
    expect(times(lagos, 'weekly_review')).toEqual([localAt('2026-11-15', '18:00', LAGOS).toISOString()]);
    expect(times(london, 'weekly_review')).toEqual([localAt('2026-11-15', '18:00', LONDON).toISOString()]);
    // Nothing is ever sent in the user's quiet hours.
    for (const [id, tz] of [[lagos, LAGOS], [london, LONDON]] as const) {
      for (const m of w.store.require(id).outbox.filter((o) => !['welcome', 'question', 'reply'].includes(o.kind))) {
        expect(isQuietHours(new Date(m.at), tz), `${tz} ${m.kind} ${m.at}`).toBe(false);
      }
    }
  });

  it('the trial notices go out at 18:00 Lagos', async () => {
    const w = await world('2026-11-09T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }]);
    const [id] = w.ids;
    const state = w.store.require(id);
    state.profile.trialEndsAt = '2026-11-11T12:00:00.000Z'; // notice Tue 10 Nov, link Wed 11 Nov, follow-up Thu 12 Nov
    w.store.put(state);
    await advanceTo(w.deps, z('2026-12-01T12:00:00Z'), NO_FEED);
    const trial = w.of(id, 'trial');
    expect(trial.map(utc)).toEqual(['2026-11-10', '2026-11-11', '2026-11-12'].map((d) => localAt(d, '18:00', LAGOS).toISOString()));
    expect(trial[0].at).toBe('2026-11-10T17:00:00.000Z');
  });

  it('a bill heads-up (Energy £110 due Sat 14 Nov) goes out at 18:00 Lagos on Thursday', async () => {
    const w = await world('2026-11-09T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }], 'alex');
    const [id] = w.ids;
    await advanceTo(w.deps, z('2026-11-13T12:00:00Z'), NO_FEED);
    expect(w.of(id, 'bill_heads_up').map(utc)).toEqual([localAt('2026-11-12', '18:00', LAGOS).toISOString()]);
    expect(w.of(id, 'bill_heads_up')[0].at).toBe('2026-11-12T17:00:00.000Z');
  });

  it('the day-before subscription reminder and the Sunday review go out at 18:00 Lagos', async () => {
    const w = await world('2026-11-09T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }]);
    const [id] = w.ids;
    const state = w.store.require(id);
    state.flags.subReminders = true;
    w.store.put(state);
    await advanceTo(w.deps, z('2026-11-23T12:00:00Z'), NO_FEED);
    const reminders = w.of(id, 'sub_reminder');
    expect(reminders.length).toBeGreaterThan(0);
    for (const m of reminders) expect(m.at).toBe(localAt(m.at.slice(0, 10), '18:00', LAGOS).toISOString());
    expect(reminders.every((m) => m.at.endsWith('T17:00:00.000Z'))).toBe(true);
    expect(w.of(id, 'weekly_review').map(utc)).toEqual(['2026-11-15', '2026-11-22'].map((d) => localAt(d, '18:00', LAGOS).toISOString()));
  });
});

describe('clock-change weekends for London users', () => {
  // 29 Mar 2026 (Sun): clocks go forward at 01:00 UTC. 25 Oct 2026 (Sun): they go back at 01:00 UTC.
  for (const c of [
    { name: 'spring forward (29 Mar 2026)', start: '2026-03-27T09:00:00Z', end: '2026-03-31T23:00:00Z', days: ['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'], sunday: '2026-03-29', before: '2026-03-28T12:00:00Z', after: '2026-03-30T12:00:00Z', beforeOffset: 0, afterOffset: 60 },
    { name: 'fall back (25 Oct 2026)', start: '2026-10-23T09:00:00Z', end: '2026-10-27T23:00:00Z', days: ['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27'], sunday: '2026-10-25', before: '2026-10-24T12:00:00Z', after: '2026-10-26T12:00:00Z', beforeOffset: 60, afterOffset: 0 },
  ]) {
    it(`${c.name}: 08:30, 18:00 and 20:30 fire at local time on the days either side, and quiet hours hold`, async () => {
      expect(offsetMinutes(z(c.before), LONDON)).toBe(c.beforeOffset);
      expect(offsetMinutes(z(c.after), LONDON)).toBe(c.afterOffset);
      expect(c.beforeOffset).not.toBe(c.afterOffset);

      const w = await world(c.start, [{ phone: UK_PHONE, name: 'Sam' }]);
      const [id] = w.ids;
      await w.say(id, 'daily on');
      const mon = c.days[3]; // the Monday after
      const sat = c.days[1];
      await w.say(id, "I'm going out on Sunday"); // the evening text is Saturday 18:00
      await w.say(id, "I'm going out on Tuesday"); // the evening text is Monday 18:00
      // Task 8.5 (see spendMostOfTheWeek): both weeks nearly used up, so every reminder is important and each slot shows as before.
      await spendMostOfTheWeek(w, id, w.clock.now());
      await advanceTo(w.deps, londonAt(mon, '08:10'), NO_FEED);
      await spendMostOfTheWeek(w, id, w.clock.now());
      await advanceTo(w.deps, z(c.end), NO_FEED);

      const out = w.store.require(id).outbox;
      const at = (kind: OutboundKind) => out.filter((m) => m.kind === kind).map((m) => m.at);
      const weekdays = c.days.filter((d) => d !== c.sunday);
      // 08:30 reminder every day after the start day.
      expect(at('daily_reminder')).toEqual(c.days.slice(1).map((d) => londonAt(d, '08:30').toISOString()));
      // 18:00 event texts (the day before each plan) and the Sunday review.
      expect(at('event_eve')).toEqual([londonAt(sat, '18:00').toISOString(), londonAt(mon, '18:00').toISOString()]);
      expect(at('weekly_review')).toEqual([londonAt(c.sunday, '18:00').toISOString()]);
      // 20:30 rebalance on the other days; the event-text days have no second message.
      const eodDays = weekdays.filter((d) => d !== sat && d !== mon);
      expect(at('eod_rebalance')).toEqual(eodDays.map((d) => londonAt(d, '20:30').toISOString()));
      // Local clock reads are exact, whichever side of the change.
      for (const m of out.filter((o) => ['daily_reminder', 'event_eve', 'weekly_review', 'eod_rebalance'].includes(o.kind))) {
        const p = localParts(new Date(m.at), LONDON);
        const hhmm = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
        expect(['08:30', '18:00', '20:30'], `${m.kind} ${m.at}`).toContain(hhmm);
        expect(isQuietHours(new Date(m.at), LONDON), `${m.kind} ${m.at}`).toBe(false);
      }
    });
  }

  it('quiet hours hold either side of each change (21:30 to 08:00 London wall time)', () => {
    // Spring: Sat 28 Mar is GMT, Sun 29 Mar is BST from 01:00Z.
    expect(isQuietHours(z('2026-03-28T21:29:00Z'))).toBe(false);
    expect(isQuietHours(z('2026-03-28T21:30:00Z'))).toBe(true);
    expect(isQuietHours(z('2026-03-29T07:59:00Z'))).toBe(false); // 08:59 BST
    expect(isQuietHours(z('2026-03-29T06:59:00Z'))).toBe(true); // 07:59 BST
    expect(isQuietHours(z('2026-03-29T07:00:00Z'))).toBe(false); // 08:00 BST
    expect(isQuietHours(z('2026-03-29T20:29:00Z'))).toBe(false); // 21:29 BST
    expect(isQuietHours(z('2026-03-29T20:30:00Z'))).toBe(true); // 21:30 BST
    // Autumn: Sat 24 Oct is BST, Sun 25 Oct is GMT from 01:00Z.
    expect(isQuietHours(z('2026-10-24T20:29:00Z'))).toBe(false);
    expect(isQuietHours(z('2026-10-24T20:30:00Z'))).toBe(true);
    expect(isQuietHours(z('2026-10-25T06:59:00Z'))).toBe(true); // 06:59 GMT
    expect(isQuietHours(z('2026-10-25T07:59:00Z'))).toBe(true); // 07:59 GMT
    expect(isQuietHours(z('2026-10-25T08:00:00Z'))).toBe(false); // 08:00 GMT
    expect(isQuietHours(z('2026-10-25T21:29:00Z'))).toBe(false);
    expect(isQuietHours(z('2026-10-25T21:30:00Z'))).toBe(true);
  });

  it('a Lagos user is unaffected by the UK clock change: the same UTC instants all weekend', async () => {
    const w = await world('2026-03-27T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }]);
    const [id] = w.ids;
    await w.say(id, 'daily on');
    await advanceTo(w.deps, z('2026-04-01T12:00:00Z'), NO_FEED);
    const eod = w.of(id, 'eod_rebalance').map((m) => m.at.slice(11, 16));
    expect(eod.length).toBeGreaterThan(0);
    expect(new Set(eod)).toEqual(new Set(['19:30']));
  });
});

describe('the demo bank history ends on the user\'s own yesterday', () => {
  async function link(phone: string) {
    const store = createStore();
    const clock = createClock('2026-11-09T23:30:00Z'); // Mon 23:30 London = Tue 00:30 Lagos
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
    const pending: Promise<void>[] = [];
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, {
      // The demo bank (?persona=) exists only in the simulator (task 3.2), so this test runs the pages as the simulator.
      deps, providers: createProviders(ADMIN_ENV, globalThis.fetch as typeof fetch, () => clock.now()), env: ADMIN_ENV, baseUrl: 'https://stash.test',
      onBackground: (p) => { pending.push(p); },
    });
    const { userId } = await onboardUser(deps, { name: 'Ade', phone, personaId: 'bank', consent: true, email: 'ade@example.com' });
    const token = store.require(userId).onboarding!.linkToken;
    await app.inject({ method: 'GET', url: `/link/${token}/back?persona=sam` });
    await Promise.all(pending);
    return { store, deps, userId };
  }

  it('a Nigerian user linking at 23:30 UTC in winter gets the 9th in their history, and the first feed (11th) carries on from it', async () => {
    const w = await link(LAGOS_PHONE);
    const state = w.store.require(w.userId);
    expect(state.profile.tz).toBe(LAGOS);
    expect(state.profile.joinedAt.slice(0, 10)).toBe('2026-11-09'); // sign-up instant; their calendar day is the 10th
    const dates = new Set(state.txns.map((t) => t.date));
    // Something happened on the 9th in Sam's life, so a history that ends on the 8th would miss it.
    expect(generateDay(getPersona('sam')!, '2026-11-09', '2026-11-09').length).toBeGreaterThan(0);
    expect(dates.has('2026-11-09')).toBe(true);
    expect([...dates].sort().at(-1)).toBe('2026-11-09');
    for (const text of ['skip', 'yes']) await handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' }); // finish the chat set-up
    await advanceTo(w.deps, z('2026-11-11T12:00:00Z')); // 13:00 Lagos on the 11th: the first feed (the 10th is their sign-up day)
    const after = new Set(w.store.require(w.userId).txns.map((t) => t.date));
    expect(after.has('2026-11-09')).toBe(true);
    expect(after.has('2026-11-11')).toBe(true);
  });

  it('a UK user keeps the London day: history ends on the 8th, as before', async () => {
    const w = await link(UK_PHONE);
    expect([...new Set(w.store.require(w.userId).txns.map((t) => t.date))].sort().at(-1)).toBe('2026-11-08');
  });
});

describe('control panel scenarios use the user\'s zone', () => {
  const ioNow = (w: Awaited<ReturnType<typeof world>>) => w.clock.now().toISOString();

  it('normal_day ends at 20:30 Lagos time (19:30Z in winter) for a Lagos user, 20:30 London for a UK user', async () => {
    const w = await world('2026-11-10T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }]);
    await runScenario(w.deps, w.ids[0], 'normal_day');
    expect(ioNow(w)).toBe(localAt('2026-11-10', '20:30', LAGOS).toISOString());
    expect(ioNow(w)).toBe('2026-11-10T19:30:00.000Z');
    const uk = await world('2026-11-10T09:00:00Z', [{ phone: UK_PHONE, name: 'Sam' }]);
    await runScenario(uk.deps, uk.ids[0], 'normal_day');
    expect(ioNow(uk)).toBe('2026-11-10T20:30:00.000Z');
  });

  it('normal_day started at 23:30Z (00:30 Lagos) waits for 09:00 Lagos, then runs to 20:30 Lagos the same Lagos day; spends are dated that day', async () => {
    const w = await world('2026-11-09T23:30:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }]);
    await runScenario(w.deps, w.ids[0], 'normal_day');
    expect(ioNow(w)).toBe('2026-11-10T19:30:00.000Z');
    const state = w.store.require(w.ids[0]);
    expect(state.txns.filter((t) => t.id.includes('-sim-')).every((t) => t.date === '2026-11-10')).toBe(true);
    expect(state.txns.some((t) => t.id.includes('-sim-'))).toBe(true);
  });

  it('end_of_day, morning and end_of_week land on 20:30, 08:30 and Sunday 18:00 Lagos time', async () => {
    const w = await world('2026-11-10T09:00:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }]);
    const [id] = w.ids;
    await runScenario(w.deps, id, 'end_of_day');
    expect(ioNow(w)).toBe(localAt('2026-11-10', '20:30', LAGOS).toISOString());
    await runScenario(w.deps, id, 'morning');
    expect(ioNow(w)).toBe(localAt('2026-11-11', '08:30', LAGOS).toISOString());
    await runScenario(w.deps, id, 'end_of_week');
    expect(ioNow(w)).toBe(localAt('2026-11-15', '18:00', LAGOS).toISOString());
  });

  it('a late-evening spend for a Lagos user is dated their calendar day', async () => {
    const w = await world('2026-11-09T23:30:00Z', [{ phone: LAGOS_PHONE, name: 'Ade' }]);
    await runScenario(w.deps, w.ids[0], 'go_over_today');
    expect(w.store.require(w.ids[0]).txns.at(-1)!.date).toBe('2026-11-10');
  });
});
