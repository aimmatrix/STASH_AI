// Task 8.5 (owner decision 9, assumption E): the opt-in morning reminder skips the one-a-day rule ONLY when it carries something
// important, and then its first sentence says why. Otherwise it is that day's one message: it uses up the day, and when the day is already
// used (or a promised message keeps it) it does not go.
//   1. reminderImportance (scheduler/proactive.ts), the one named rule: a test per reason, the order, the threshold, the fail-safe.
//   2. The words: the why is the first sentence, in pounds and in naira; a reminder with nothing important reads exactly as before.
//   3. The scheduler, on both clock paths: a reason uses no day, nothing important uses the day, the day used means no reminder.
//   4. WhatsApp outside the 24-hour window: an important reminder says why in its template and never causes a second template; a held
//      over-alert carried by the reminder still goes and is cleared.
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, createRealClock, isQuietHours, localAt, londonAt, toLocalIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { createSender } from '../src/transport';
import { onboardUser } from '../src/brain/onboard';
import { receiveInbound } from '../src/server/inbound';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { timeZoneFor } from '../src/bank/countries';
import { advanceTo, tickAll } from '../src/scheduler/scheduler';
import {
  CAP_EXEMPT, capExempt, proactiveAllowed, reminderImportance, WEEK_NEARLY_GONE_SHARE, type ReminderFacts, type ReminderReason,
} from '../src/scheduler/proactive';
import * as copy from '../src/copy/messages';
import { checkMessage, limitFor } from '../src/copy/format';
import { withCurrency } from '../src/money';
import { dailyMorningTemplate, TEMPLATE_LANGUAGES, TEMPLATE_NAMES, templateEnvName, type TemplateName } from '../src/transport/templates';
import { signUp } from './support/signUp';
import type { CurrencyCode, DayState, Deps, OutboundMessage, Store, Txn, UserState } from '../src/types';

const UK_PHONE = '+447700900123';
const LAGOS_PHONE = '+2348012345678';
const LONDON = 'Europe/London';
const LAGOS = 'Africa/Lagos';
const NO_FEED = { everyday: false } as const;
const WED = '2026-11-11';

// ---------------------------------------------------------------------------------------------------------------------
// 1. The rule
// ---------------------------------------------------------------------------------------------------------------------

const dayOf = (o: Partial<DayState> = {}): DayState => ({
  date: WED, spentBeforeToday: 3000, spentToday: 0, allowanceToday: 3300, remainingWeek: 20000, daysLeftIncludingToday: 5,
  overToday: false, overWeek: false, ...o,
});
const facts = (o: Partial<ReminderFacts> = {}): ReminderFacts => ({
  today: WED, billsSoon: [], day: dayOf(), weekAmount: 23000, payNotCounted: [], freeEnds: null, eventsToday: [], ...o,
});

describe('1. reminderImportance: the one rule that says a morning reminder is important', () => {
  it('nothing important: null (the reminder is the day\'s one message)', () => {
    expect(reminderImportance(facts())).toBeNull();
  });

  it('a counted bill going out today or tomorrow (the soonest is named, then the biggest); the day after is not a reason', () => {
    expect(reminderImportance(facts({ billsSoon: [{ label: 'Rent', amount: 85000, due: '2026-11-12' }] })))
      .toEqual({ kind: 'bill', label: 'Rent', amount: 85000, due: '2026-11-12' });
    expect(reminderImportance(facts({ billsSoon: [{ label: 'Rent', amount: 85000, due: '2026-11-12' }, { label: 'Three', amount: 1800, due: WED }] })))
      .toEqual({ kind: 'bill', label: 'Three', amount: 1800, due: WED });
    expect(reminderImportance(facts({ billsSoon: [{ label: 'Rent', amount: 85000, due: '2026-11-13' }] }))).toBeNull();
  });

  it('the week already over: past it, or nothing left', () => {
    expect(reminderImportance(facts({ day: dayOf({ remainingWeek: -1200, overWeek: true }) }))).toEqual({ kind: 'week_over' });
    expect(reminderImportance(facts({ day: dayOf({ remainingWeek: 0 }) }))).toEqual({ kind: 'week_over' });
  });

  it('the week about to be over: at most WEEK_NEARLY_GONE_SHARE (10%) of the week left; a penny more is not', () => {
    expect(WEEK_NEARLY_GONE_SHARE).toBe(0.1);
    expect(reminderImportance(facts({ day: dayOf({ remainingWeek: 2300 }) }))).toEqual({ kind: 'week_nearly_gone' });
    expect(reminderImportance(facts({ day: dayOf({ remainingWeek: 2301 }) }))).toBeNull();
  });

  it('pay landed and not counted yet', () => {
    expect(reminderImportance(facts({ payNotCounted: [{ label: 'J SMITH', amount: 20000 }] })))
      .toEqual({ kind: 'pay_not_counted', label: 'J SMITH', amount: 20000 });
  });

  it('the free period ending today or tomorrow (founder words kept apart)', () => {
    expect(reminderImportance(facts({ freeEnds: { when: 'tomorrow', founder: false } }))).toEqual({ kind: 'free_ending', when: 'tomorrow', founder: false });
    expect(reminderImportance(facts({ freeEnds: { when: 'today', founder: true } }))).toEqual({ kind: 'free_ending', when: 'today', founder: true });
  });

  it('a promised plan today', () => {
    expect(reminderImportance(facts({ eventsToday: [{ label: 'Night out' }] }))).toEqual({ kind: 'event_today', label: 'Night out' });
  });

  it('one reason is said: the first in the list (bill, week, pay, free period, plan)', () => {
    const all = facts({
      billsSoon: [{ label: 'Rent', amount: 85000, due: WED }], day: dayOf({ remainingWeek: 100 }),
      payNotCounted: [{ label: 'J SMITH', amount: 20000 }], freeEnds: { when: 'today', founder: false }, eventsToday: [{ label: 'Night out' }],
    });
    expect(reminderImportance(all)?.kind).toBe('bill');
    expect(reminderImportance({ ...all, billsSoon: [] })?.kind).toBe('week_nearly_gone');
    expect(reminderImportance({ ...all, billsSoon: [], day: dayOf() })?.kind).toBe('pay_not_counted');
    expect(reminderImportance({ ...all, billsSoon: [], day: dayOf(), payNotCounted: [] })?.kind).toBe('free_ending');
    expect(reminderImportance({ ...all, billsSoon: [], day: dayOf(), payNotCounted: [], freeEnds: null })?.kind).toBe('event_today');
  });

  it('FAIL-SAFE: when unsure, not important (a nothing week, a nothing bill, an empty label, a figure that is not a number)', () => {
    expect(reminderImportance(facts({ weekAmount: 0, day: dayOf({ remainingWeek: 0, overWeek: true }) }))).toBeNull();
    expect(reminderImportance(facts({ weekAmount: Number.NaN, day: dayOf({ remainingWeek: 0 }) }))).toBeNull();
    expect(reminderImportance(facts({ day: dayOf({ remainingWeek: Number.NaN }) }))).toBeNull();
    expect(reminderImportance(facts({ billsSoon: [{ label: 'Rent', amount: 0, due: WED }] }))).toBeNull();
    expect(reminderImportance(facts({ payNotCounted: [{ label: 'J SMITH', amount: 0 }, { label: '  ', amount: 500 }] }))).toBeNull();
    expect(reminderImportance(facts({ eventsToday: [{ label: ' ' }] }))).toBeNull();
  });

  it('only an important reminder skips the cap: an unmarked one counts, and no other kind ever skips it', () => {
    expect(CAP_EXEMPT.has('reminder')).toBe(true);
    expect(capExempt({ kind: 'reminder', important: true })).toBe(true);
    expect(capExempt({ kind: 'reminder', important: false })).toBe(false);
    expect(capExempt({ kind: 'reminder' })).toBe(false);
    expect(capExempt({ kind: 'review', important: true })).toBe(false);
    expect(capExempt({ kind: 'sub_reminder', important: true })).toBe(false);
  });

  it('quiet hours hold an important reminder too (London and Lagos)', () => {
    const exempt = capExempt({ kind: 'reminder', important: true });
    for (const [tz, at] of [[LONDON, localAt(WED, '22:00', LONDON)], [LONDON, localAt(WED, '07:59', LONDON)], [LAGOS, localAt(WED, '21:31', LAGOS)]] as const) {
      expect(isQuietHours(at, tz)).toBe(true);
      expect(proactiveAllowed({ lastProactiveDay: undefined, day: WED, now: at, tz, exempt })).toBe(false);
    }
    // Outside them, an important one goes even when the day is used; one that is not important does not.
    const morning = localAt(WED, '08:30', LONDON);
    expect(proactiveAllowed({ lastProactiveDay: WED, day: WED, now: morning, tz: LONDON, exempt })).toBe(true);
    expect(proactiveAllowed({ lastProactiveDay: WED, day: WED, now: morning, tz: LONDON, exempt: capExempt({ kind: 'reminder' }) })).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// 2. The words
// ---------------------------------------------------------------------------------------------------------------------

const REASONS: { reason: ReminderReason; gbp: string; ngn: RegExp; template: string | null }[] = [
  { reason: { kind: 'bill', label: 'Rent', amount: 85000, due: '2026-11-12' }, gbp: 'Rent £850 goes out tomorrow.', ngn: /^Rent ₦850 goes out tomorrow\.$/, template: 'Rent £850 goes out tomorrow.' },
  { reason: { kind: 'week_nearly_gone' }, gbp: "Heads up, this week's money is nearly used up.", ngn: /nearly used up/, template: "Heads up, this week's money is nearly used up." },
  { reason: { kind: 'pay_not_counted', label: 'J SMITH', amount: 20000 }, gbp: "£200 came in from J SMITH, and I haven't counted it yet.", ngn: /^₦200 came in from J SMITH/, template: "£200 came in from J SMITH, and I haven't counted it yet." },
  { reason: { kind: 'free_ending', when: 'tomorrow', founder: false }, gbp: 'Your free week ends tomorrow.', ngn: /^Your free week ends tomorrow\.$/, template: 'Your free week ends tomorrow.' },
  { reason: { kind: 'free_ending', when: 'today', founder: true }, gbp: 'Your free founder months end today.', ngn: /founder months end today/, template: 'Your free founder months end today.' },
  { reason: { kind: 'event_today', label: 'Night out' }, gbp: 'Night out is today.', ngn: /^Night out is today\.$/, template: "You've got a plan on today." },
];

describe('2. an important reminder says why in its first sentence, in pounds and naira', () => {
  const day = dayOf();
  for (const r of REASONS) {
    it(`${r.reason.kind}${r.reason.kind === 'free_ending' ? ` (${r.reason.when})` : ''}`, () => {
      const text = copy.dailyReminder({ name: 'Sam', day, billsSoon: [], today: WED, why: r.reason });
      expect(text.split('\n')[0]).toBe(`Morning Sam ☀️ ${r.gbp}`);
      expect(checkMessage(text, 'daily_reminder')).toEqual([]);
      expect(text.length).toBeLessThanOrEqual(limitFor('daily_reminder'));
      withCurrency('NGN', () => {
        const ng = copy.reminderWhy(r.reason, WED)!;
        expect(ng).toMatch(r.ngn);
        expect(ng).not.toContain('£');
      });
      // The WhatsApp template says the same reason in its second variable (a plan's own label never goes in a variable).
      const t = dailyMorningTemplate('Sam', day, { reason: r.reason, today: WED })!;
      expect(t.name).toBe('stash_daily_morning_why');
      expect(t.vars).toEqual(['Sam', r.template, '£33', '£200']);
    });
  }

  it('the week already over: today\'s own line leads ("You\'re £12 past this week\'s amount."), and its template is the over-week one', () => {
    const over = dayOf({ remainingWeek: -1200, overWeek: true });
    const text = copy.dailyReminder({ name: 'Sam', day: over, billsSoon: [], today: WED, why: { kind: 'week_over' } });
    expect(text.split('\n')[0]).toMatch(/^Morning Sam ☀️ You're \*£12 past this week's amount\*\./);
    expect(dailyMorningTemplate('Sam', over, { reason: { kind: 'week_over' }, today: WED })?.name).toBe('stash_over_week');
    withCurrency('NGN', () => {
      expect(copy.dailyReminder({ name: 'Sam', day: over, billsSoon: [], today: WED, why: { kind: 'week_over' } }).split('\n')[0]).toContain('₦12 past');
    });
  });

  it('the bill it names is not said twice; a second bill still rides', () => {
    const billsSoon = [{ label: 'Rent', amount: 85000, due: '2026-11-12' }, { label: 'Three', amount: 1800, due: WED }];
    const why = reminderImportance(facts({ billsSoon }))!;
    const text = copy.dailyReminder({ name: 'Sam', day: dayOf(), billsSoon, today: WED, why });
    expect(text.split('\n')[0]).toBe('Morning Sam ☀️ Three £18 goes out today.');
    expect(text.match(/Three £18/g)).toHaveLength(1);
    expect(text).toContain('Rent £850 goes out tomorrow.');
  });

  it('a reminder with nothing important reads exactly as it did before (and its template is the plain morning one)', () => {
    const plain = copy.dailyReminder({ name: 'Sam', day: dayOf(), billsSoon: [], today: WED });
    expect(copy.dailyReminder({ name: 'Sam', day: dayOf(), billsSoon: [], today: WED, why: null })).toBe(plain);
    expect(plain).toBe('Morning Sam ☀️ *£33 to spend today.* £200 left this week.');
    expect(dailyMorningTemplate('Sam', dayOf(), null)?.name).toBe('stash_daily_morning');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// 3. The scheduler, on both clock paths
// ---------------------------------------------------------------------------------------------------------------------

type Mode = 'virtual' | 'real';
const MODES: Mode[] = ['virtual', 'real'];
const REAL_STEPS = ['07:59', '08:00', '08:30', '12:00', '13:00', '17:59', '18:00', '19:00', '20:30', '21:40'];
const NOT_PROACTIVE = ['welcome', 'question', 'reply', 'answer_ack', 'goal_confirm', 'goal_update', 'system'];

interface W {
  store: Store; deps: Deps; id: string; tz: string;
  state(): UserState;
  say(text: string): Promise<unknown>;
  goTo(day: string, hhmm: string): Promise<void>;
  sent(day?: string): OutboundMessage[];
  reminder(day: string): OutboundMessage | undefined;
}

const nextDay = (d: string) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };

async function world(mode: Mode, o: { phone?: string; currency?: CurrencyCode; persona?: 'sam' | 'alex' | 'jay' } = {}): Promise<W> {
  const startIso = '2026-11-09T09:00:00Z';
  let t = new Date(startIso).getTime();
  const store = createStore();
  const clock = mode === 'virtual' ? createClock(startIso) : createRealClock(() => new Date(t));
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: o.phone ?? UK_PHONE, personaId: o.persona ?? 'sam', consent: true });
  const s = store.require(userId);
  for (const q of s.questions) q.status = 'answered';
  if (o.currency) s.profile.currency = o.currency;
  store.put(s);
  const tz = timeZoneFor(store.require(userId).profile);
  const w: W = {
    store, deps, id: userId, tz,
    state: () => store.require(userId),
    say: (text) => handleInbound(deps, { userId, text, channel: 'simulator' }),
    async goTo(day, hhmm) {
      const target = localAt(day, hhmm, tz).getTime();
      if (mode === 'virtual') { await advanceTo(deps, new Date(target), NO_FEED); return; }
      const stops: number[] = [];
      for (let d = toLocalIsoDay(new Date(t), tz); d <= day; d = nextDay(d)) for (const x of REAL_STEPS) stops.push(localAt(d, x, tz).getTime() + 30_000);
      for (const s2 of stops.filter((x) => x > t && x < target).sort((a, b) => a - b).concat(target)) {
        t = s2;
        await tickAll(deps, new Date(t), NO_FEED);
      }
    },
    sent: (day) => store.require(userId).outbox.filter((m) => !NOT_PROACTIVE.includes(m.kind) && (!day || toLocalIsoDay(new Date(m.at), tz) === day)),
    reminder: (day) => w.sent(day).find((m) => m.kind === 'daily_reminder'),
  };
  if (mode === 'real') await tickAll(deps, new Date(t), NO_FEED); // first sight
  return w;
}

const spendTxn = (id: string, date: string, pence: number): Txn => ({ id, date, amount: -pence, description: 'AMAZON.CO.UK*2H7', type: 'card', category: 'Shopping' });

/** An important reminder went at 08:30, said why first, and left the day free: the 20:30 rebalance (daily texts on) still goes. */
function expectImportant(w: W, day: string, first: string | RegExp, o: { evening?: boolean } = {}) {
  const r = w.reminder(day);
  expect(r, `reminder on ${day}`).toBeDefined();
  expect(r!.at.slice(0, 16)).toBe(localAt(day, '08:30', w.tz).toISOString().slice(0, 16)); // the real clock ticks 30 seconds after
  const line = r!.text.split('\n')[0];
  if (typeof first === 'string') expect(line).toBe(first);
  else expect(line).toMatch(first);
  if (o.evening !== false) expect(w.sent(day).map((m) => m.kind)).toContain('eod_rebalance');
}

describe('3. the scheduler: important skips the cap and says why; nothing important is the day\'s one message', () => {
  for (const mode of MODES) {
    it(`[${mode}] nothing important (Tue): the reminder goes and uses the day, so no 20:30 rebalance follows`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await w.goTo('2026-11-10', '23:00');
      const r = w.reminder('2026-11-10')!;
      expect(r.text).toBe('Morning Sam ☀️ *£38 to spend today.* £230 left this week.');
      expect(w.state().flags.lastProactiveDay).toBe('2026-11-10');
      expect(w.sent('2026-11-10').map((m) => m.kind)).toEqual(['daily_reminder']);
    });

    it(`[${mode}] nothing important and the day already used: the reminder does not go`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await w.goTo('2026-11-10', '08:00');
      const s = w.state();
      s.flags.lastProactiveDay = '2026-11-10'; // something else went this morning
      w.store.put(s);
      await w.goTo('2026-11-10', '23:00');
      expect(w.sent('2026-11-10')).toEqual([]);
      expect(w.state().flags.reminderSentDay).toBe('2026-11-10'); // not tried again later that day
    });

    it(`[${mode}] nothing important on a Sunday: the reminder is the day's one message, and the promised review still goes as the second`, async () => {
      const w = await world(mode, { persona: 'alex' });
      await w.say('daily on');
      await w.goTo('2026-11-15', '23:00');
      expect(w.sent('2026-11-15').map((m) => m.kind)).toEqual(['daily_reminder', 'weekly_review']);
    });

    it(`[${mode}] a bill due tomorrow (Sat): says so first, and the day stays free`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await w.goTo('2026-11-14', '23:00');
      expectImportant(w, '2026-11-14', 'Morning Sam ☀️ Three £18 goes out tomorrow.');
      expect(w.reminder('2026-11-14')!.text.match(/Three £18/g)).toHaveLength(1);
      expect(w.reminder('2026-11-13')).toBeDefined(); // Fri: nothing important, it went and used the day
      expect(w.sent('2026-11-13').map((m) => m.kind)).toEqual(['daily_reminder']);
    });

    it(`[${mode}] pay landed and not counted (Wed, J Smith)`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await w.goTo(WED, '23:00');
      expectImportant(w, WED, "Morning Sam ☀️ £200 came in from J Smith, and I haven't counted it yet.");
    });

    it(`[${mode}] the week nearly used up`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await afterNewTxns(w.deps, w.id, [spendTxn('most', '2026-11-09', 21000)], { source: 'bank' });
      await w.goTo('2026-11-10', '23:00');
      expectImportant(w, '2026-11-10', "Morning Sam ☀️ Heads up, this week's money is nearly used up.");
    });

    it(`[${mode}] the week already over: today's own line says it, and the day stays free`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await afterNewTxns(w.deps, w.id, [spendTxn('all', '2026-11-09', 30000)], { source: 'bank' });
      await w.goTo('2026-11-10', '23:00');
      expectImportant(w, '2026-11-10', /^Morning Sam ☀️ You're \*£\d+ past this week's amount\*\./);
    });

    it(`[${mode}] the free week ending tomorrow, then today`, async () => {
      const w = await world(mode);
      const s = w.state();
      s.profile.trialEndsAt = '2026-11-13T12:00:00.000Z'; // last day Fri 13 Nov
      delete s.profile.paidAt;
      w.store.put(s);
      await w.say('daily on');
      await w.goTo('2026-11-12', '23:00');
      expectImportant(w, '2026-11-12', 'Morning Sam ☀️ Your free week ends tomorrow.', { evening: false });
      expect(w.sent('2026-11-12').map((m) => m.kind)).toContain('trial'); // the promised 18:00 notice still goes: the reminder used no day
      await w.goTo('2026-11-13', '09:00');
      expectImportant(w, '2026-11-13', 'Morning Sam ☀️ Your free week ends today.', { evening: false });
    });

    it(`[${mode}] a promised plan today`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await w.goTo('2026-11-12', '08:00');
      const s = w.state();
      s.memories = [{ id: 'm1', kind: 'event', key: 'event:2026-11-12:night out', label: 'Night out', day: '2026-11-12', at: '2026-11-12T07:00:00.000Z', status: 'active', promised: true }];
      w.store.put(s);
      await w.goTo('2026-11-12', '23:00');
      expectImportant(w, '2026-11-12', 'Morning Sam ☀️ Night out is today.');
      expect(w.reminder('2026-11-12')!.text).toContain('Have a good one 🎉'); // the promised plan line rides on it, as before
      expect(w.state().memories![0].nudgedAt).toBeDefined();
    });

    it(`[${mode}] naira: a Lagos person's reason is in ₦, at 08:30 Lagos time`, async () => {
      const w = await world(mode, { phone: LAGOS_PHONE, currency: 'NGN' });
      expect(w.tz).toBe(LAGOS);
      await w.say('daily on');
      await w.goTo('2026-11-14', '23:00');
      expectImportant(w, '2026-11-14', 'Morning Sam ☀️ Three ₦18 goes out tomorrow.');
      expect(w.reminder('2026-11-14')!.text).not.toContain('£');
      expect(w.sent('2026-11-13').map((m) => m.kind)).toEqual(['daily_reminder']); // Fri, nothing important: the day's one message
    });
  }

  for (const mode of MODES) {
    it(`[${mode}] a held over-alert still goes when the reminder does not (nothing important, the day already used): on its own, uncounted`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await w.goTo('2026-11-09', '22:00');
      await afterNewTxns(w.deps, w.id, [spendTxn('late', '2026-11-09', 6000)], { source: 'bank' });
      expect(w.state().flags.heldOverAlert).toBe(true); // quiet hours: held for the morning (the 08:30 reminder would carry it)
      await w.goTo('2026-11-10', '08:15');
      const s = w.state();
      s.flags.lastProactiveDay = '2026-11-10'; // something else went this morning
      w.store.put(s);
      await w.goTo('2026-11-10', '23:00');
      const tue = w.sent('2026-11-10');
      expect(tue.map((m) => m.kind)).toEqual(['over_alert']);
      expect(tue[0].at.slice(0, 16)).toBe(localAt('2026-11-10', '08:30', LONDON).toISOString().slice(0, 16));
      expect(tue[0].text).toContain('Yesterday you spent £60');
      expect(w.state().flags.heldOverAlert).toBe(false);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 3b. Rework round 1: a reminder with nothing important in it never loses a pay-landed text and never blocks a promised part
// ---------------------------------------------------------------------------------------------------------------------

const changeAt = async (w: W, day: string, hhmm: string, f: (s: UserState) => void) => {
  await w.goTo(day, hhmm);
  const s = w.state();
  f(s);
  w.store.put(s);
};

describe('3b. the plain reminder holds back nothing that matters', () => {
  for (const mode of MODES) {
    it(`[${mode}] pay landed after the reminder used the day: held, then carried by the next morning's reminder, once (Jay)`, async () => {
      const w = await world(mode, { persona: 'jay' });
      await w.say('daily on');
      await w.goTo('2026-11-10', '23:00');
      expect(w.sent('2026-11-10').map((m) => m.kind)).toEqual(['daily_reminder']); // Tue: the reminder was the day's one message
      expect(w.state().flags.heldPay?.map((h) => h.label)).toEqual([expect.stringMatching(/Deliveroo/)]); // held, not lost
      await w.goTo('2026-11-13', '23:00');
      const wed = w.reminder(WED)!;
      expect(wed.text).toContain('Your Deliveroo pay landed: £143, less than usual');
      expect(wed.text).toMatch(/Your week is now \*£\d+\*, down £\d+\./);
      // Said once, and the next pay (Uber, Wednesday) the same way on Thursday.
      expect(w.sent().filter((m) => m.text.includes('Deliveroo pay landed'))).toHaveLength(1);
      expect(w.reminder('2026-11-12')!.text).toContain('Your Uber pay landed: £347');
      expect(w.sent().filter((m) => m.text.includes('Uber pay landed'))).toHaveLength(1);
      expect(w.state().flags.heldPay ?? []).toEqual([]);
    });

    it(`[${mode}] a plan told after the reminder ("I'm going out on Friday" on Thu 10:00): the promised 18:00 text still goes, as the second`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await w.goTo('2026-11-12', '10:00');
      await w.say("I'm going out on Friday");
      await w.goTo('2026-11-12', '23:00');
      const thu = w.sent('2026-11-12');
      expect(thu.map((m) => m.kind)).toEqual(['daily_reminder', 'event_eve']);
      expect(thu[1].at.slice(0, 16)).toBe(localAt('2026-11-12', '18:00', LONDON).toISOString().slice(0, 16));
      expect(thu[1].text).toContain('Night out tomorrow');
      // The allowance is spent: nothing more that day (no 20:30), and Friday gets no second copy.
      await w.goTo('2026-11-13', '23:00');
      expect(w.sent().filter((m) => m.kind === 'event_eve')).toHaveLength(1);
    });

    it(`[${mode}] a subscription reminder switched on after the reminder (Alex, Disney+ tomorrow): still goes at 18:00`, async () => {
      const w = await world(mode, { persona: 'alex' });
      await w.say('daily on');
      await changeAt(w, '2026-11-10', '12:00', (s) => { s.flags.subReminders = true; });
      await w.goTo('2026-11-10', '23:00');
      const tue = w.sent('2026-11-10');
      expect(tue.map((m) => m.kind)).toEqual(['daily_reminder', 'sub_reminder']);
      expect(tue[1].text).toMatch(/Disney\+ £7\.99 comes out tomorrow/);
    });

    it(`[${mode}] a free-week notice that came due after the reminder: still goes at 18:00`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await changeAt(w, '2026-11-10', '12:00', (s) => { s.profile.trialEndsAt = '2026-11-11T12:00:00.000Z'; delete s.profile.paidAt; });
      await w.goTo('2026-11-10', '23:00');
      const tue = w.sent('2026-11-10');
      expect(tue.map((m) => m.kind)).toEqual(['daily_reminder', 'trial']);
      expect(tue[1].text).toContain('Your free week ends tomorrow');
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 4. WhatsApp outside the 24-hour window
// ---------------------------------------------------------------------------------------------------------------------

const BASE_ENV = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'twilio-secret', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: UK_PHONE,
};
const sidOf = (name: string, lang: string) => `HX${createHash('md5').update(`${name}:${lang}`).digest('hex')}`;
function sids(names: readonly string[] = TEMPLATE_NAMES): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of names) for (const l of TEMPLATE_LANGUAGES) out[templateEnvName(n as TemplateName, l)] = sidOf(n, l);
  return out;
}

async function waWorld(o: { env?: Record<string, string> } = {}) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00.000Z');
  const calls: { at: string; params: URLSearchParams }[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    calls.push({ at: clock.now().toISOString(), params: new URLSearchParams(String(init.body)) });
    return new Response(JSON.stringify({ sid: `SM${calls.length}` }), { status: 201 });
  }) as unknown as typeof fetch;
  const env: Record<string, string> = { ...BASE_ENV, ...(o.env ?? sids()) };
  const send = createSender({ store, clock, env, fetchImpl });
  const deps: Deps = { store, clock, llm: null, send, baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: UK_PHONE, personaId: 'sam', consent: true, sendToWhatsApp: true, channel: 'whatsapp' });
  const text = (t: string) => receiveInbound(deps, send, { phone: UK_PHONE, text: t, channel: 'whatsapp' });
  await text('Hi Stash');
  const s = store.require(userId);
  for (const q of s.questions) q.status = 'answered';
  store.put(s);
  return {
    deps, calls, text, id: userId,
    state: (): UserState => store.require(userId),
    goTo: (day: string, hhmm: string) => advanceTo(deps, londonAt(day, hhmm), NO_FEED),
    on: (day: string) => calls.filter((c) => c.at.slice(0, 10) === day),
    vars: (c: { params: URLSearchParams }) => Object.values(JSON.parse(c.params.get('ContentVariables')!) as Record<string, string>),
  };
}

describe('4. WhatsApp outside the window: the why is in the template, and never a second template', () => {
  it('an important reminder (Sat, a bill tomorrow) goes as stash_daily_morning_why with the reason; the 20:30 message gets no second template', async () => {
    const w = await waWorld();
    await w.text('daily on'); // Mon: the window closes on Tuesday
    await w.goTo('2026-11-14', '23:00');
    const sat = w.on('2026-11-14');
    expect(sat).toHaveLength(1);
    expect(sat[0].params.get('ContentSid')).toBe(sidOf('stash_daily_morning_why', 'en_GB'));
    expect(sat[0].params.has('Body')).toBe(false);
    expect(w.vars(sat[0]).slice(0, 2)).toEqual(['Sam', 'Three £18 goes out tomorrow.']);
    // The 20:30 rebalance was due (daily texts on, the day not used) but the day's one template had gone: nothing was sent.
    expect(w.state().flags.lastProactiveDay).not.toBe('2026-11-14');
    expect(w.state().flags.lastTemplateDay).toBe('2026-11-14');
    // Every day of the week: at most one template.
    const byDay = new Map<string, number>();
    for (const c of w.calls.filter((x) => x.params.has('ContentSid'))) byDay.set(c.at.slice(0, 10), (byDay.get(c.at.slice(0, 10)) ?? 0) + 1);
    for (const [d, n] of byDay) expect(n, d).toBe(1);
  });

  it('SAFE_TO_SPEND_ENABLED=1: the Monday 09:00 week message goes as the approved morning template, once, with today\'s amount and the week\'s', async () => {
    vi.stubEnv('SAFE_TO_SPEND_ENABLED', '1');
    try {
      const w = await waWorld();
      await w.goTo('2026-11-16', '12:00'); // the Monday after they joined: the window closed days ago
      const mon = w.on('2026-11-16');
      expect(mon.map((c) => [c.at, c.params.get('ContentSid')])).toEqual([['2026-11-16T09:00:00.000Z', sidOf('stash_daily_morning', 'en_GB')]]);
      expect(mon[0].params.has('Body')).toBe(false);
      expect(w.vars(mon[0])).toEqual(['Sam', '£32', '£230']);
      expect(w.state().flags.weekStartSentWeek).toBe('2026-11-16');
    } finally { vi.unstubAllEnvs(); }
  });

  it('nothing important (Thu): the plain morning template, and it uses the day', async () => {
    const w = await waWorld();
    await w.text('daily on');
    await w.goTo('2026-11-12', '23:00');
    const thu = w.on('2026-11-12');
    expect(thu.map((c) => c.params.get('ContentSid'))).toEqual([sidOf('stash_daily_morning', 'en_GB')]);
    expect(w.state().flags.lastProactiveDay).toBe('2026-11-12');
  });

  it('no SID for the why template yet: the important reminder does not go (no_template), the day is not used, nothing else is sent instead', async () => {
    const w = await waWorld({ env: sids(TEMPLATE_NAMES.filter((n) => n !== 'stash_daily_morning_why')) });
    await w.text('daily on');
    await w.goTo('2026-11-14', '09:00');
    expect(w.on('2026-11-14')).toHaveLength(0);
    const r = w.state().outbox.filter((m) => m.kind === 'daily_reminder').at(-1)!;
    expect(r.delivery).toMatchObject({ ok: false, status: 'no_template', template: { name: 'stash_daily_morning_why' } });
    expect(w.state().flags.lastProactiveDay).not.toBe('2026-11-14');
  });

  it('a held over-alert rides on an important reminder as the alert\'s own template, once, and is cleared', async () => {
    const w = await waWorld();
    await w.text('daily on');
    await w.goTo('2026-11-13', '23:00');
    await afterNewTxns(w.deps, w.id, [spendTxn('late_fri', '2026-11-13', 9000)], { source: 'bank' });
    expect(w.state().flags.heldOverAlert).toBe(true);
    await w.goTo('2026-11-14', '23:00');
    const sat = w.on('2026-11-14');
    expect(sat.map((c) => c.params.get('ContentSid'))).toEqual([sidOf('stash_over_yesterday', 'en_GB')]);
    expect(w.vars(sat[0]).slice(0, 2)).toEqual(['Sam', '£90']);
    expect(w.state().flags.heldOverAlert).toBe(false);
    expect(w.state().flags.overAlertDay).toBe('2026-11-13');
  });

  it('nothing important and the day already used: the held over-alert still goes on its own, as its template', async () => {
    const w = await waWorld();
    await w.text('daily on');
    await w.goTo(WED, '23:00');
    await afterNewTxns(w.deps, w.id, [spendTxn('late_wed', WED, 9000)], { source: 'bank' });
    expect(w.state().flags.heldOverAlert).toBe(true);
    await w.goTo('2026-11-12', '08:15');
    const s = w.state();
    s.flags.lastProactiveDay = '2026-11-12'; // something went this morning (inside the window, say)
    await w.goTo('2026-11-12', '09:00');
    const thu = w.state().outbox.filter((m) => toLocalIsoDay(new Date(m.at), LONDON) === '2026-11-12');
    expect(thu.map((m) => m.kind)).toEqual(['over_alert']);
    expect(w.on('2026-11-12').map((c) => c.params.get('ContentSid'))).toEqual([sidOf('stash_over_yesterday', 'en_GB')]);
    expect(w.state().flags.heldOverAlert).toBe(false);
  });
});
