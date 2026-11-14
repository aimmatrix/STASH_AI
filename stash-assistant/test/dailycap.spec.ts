// Task 1.3: ONE daily-cap rule for every proactive message. At most one proactive message a day per
// user (the over-budget alert and the opt-in daily reminder do not count), nothing inside the user's
// quiet hours, and what is due the same day is merged into that one message instead of dropped or
// doubled. Every scenario runs on BOTH clock paths (the simulator's advanceTo and the real-clock
// ticker, stepped at slot times) and must say the same thing on both.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, createRealClock, isQuietHours, localAt, toLocalIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { timeZoneFor } from '../src/bank/countries';
import { advanceTo, tickAll } from '../src/scheduler/scheduler';
import { CAP_EXEMPT, composeProactive, MESSAGE_KIND, PART_ORDER, PROMISED, proactiveAllowed, type Part } from '../src/scheduler/proactive';
import { checkMessage, limitFor, money } from '../src/copy/format';
import { refresh } from '../src/brain/context';
import type { Deps, OutboundMessage, Store, Txn, UserState } from '../src/types';

// The Lagos trial rows below are about the clock, not the price: give Nigeria a price so its trial runs (with no price a Nigerian trial
// has no pay link and no end: test/price.spec.ts).
process.env.PRICE_NG_MONTHLY = '300000';

const LONDON = 'Europe/London';
const LAGOS = 'Africa/Lagos';
const UK_PHONE = '+447700900123';
const LAGOS_PHONE = '+2348012345678';
const NO_FEED = { everyday: false } as const;
const START = '2026-11-09T09:00:00Z';
const z = (iso: string) => new Date(iso);

// ---------------------------------------------------------------------------
// A world that runs on either clock path
// ---------------------------------------------------------------------------

type Mode = 'virtual' | 'real';
const MODES: Mode[] = ['virtual', 'real'];
/** Local times a real-clock ticker passes through each day (a tick 30 seconds after each, plus a late-evening one). */
const REAL_STEPS = ['07:59', '08:00', '08:30', '12:00', '13:00', '17:59', '18:00', '19:00', '20:30', '21:40'];

interface W {
  mode: Mode; store: Store; deps: Deps; id: string; tz: string;
  state(): UserState;
  say(text: string): Promise<unknown>;
  /** Move to this instant, firing what is due on the way (simulator), or ticking through it (real clock). */
  goTo(iso: string): Promise<void>;
  /** Real clock only: one tick at exactly this instant (the clock reads it too). */
  tickAt(at: Date): Promise<OutboundMessage[]>;
  /** Proactive messages sent (not replies, welcome or questions). */
  sent(): OutboundMessage[];
  /**
   * The ones that count against the day's cap: everything but over alerts and the opt-in reminder. (Task 8.5: a reminder with nothing
   * important in it does count; the rows below avoid that case, and test/reminderImportance.spec.ts covers it.)
   */
  capped(day?: string): OutboundMessage[];
}

const NOT_PROACTIVE = ['welcome', 'question', 'reply', 'answer_ack', 'goal_confirm', 'goal_update', 'system'];

async function world(mode: Mode, o: { phone?: string; persona?: 'sam' | 'alex' | 'priya' | 'jay'; startIso?: string } = {}): Promise<W> {
  const startIso = o.startIso ?? START;
  let t = z(startIso).getTime();
  const store = createStore();
  const clock = mode === 'virtual' ? createClock(startIso) : createRealClock(() => new Date(t));
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: o.phone ?? UK_PHONE, personaId: o.persona ?? 'sam', consent: true });
  for (const q of store.require(userId).questions) q.status = 'answered';
  store.put(store.require(userId));
  const tz = timeZoneFor(store.require(userId).profile);
  const w: W = {
    mode, store, deps, id: userId, tz,
    state: () => store.require(userId),
    say: (text) => handleInbound(deps, { userId, text, channel: 'simulator' }),
    async goTo(iso) {
      const target = z(iso).getTime();
      if (mode === 'virtual') { await advanceTo(deps, z(iso), NO_FEED); return; }
      const first = toLocalIsoDay(new Date(t), tz);
      const last = toLocalIsoDay(z(iso), tz);
      const stops: number[] = [];
      for (let d = first; d <= last; d = nextDay(d)) {
        for (const hhmm of REAL_STEPS) stops.push(localAt(d, hhmm, tz).getTime() + 30_000);
      }
      for (const s of stops.filter((x) => x > t && x < target).sort((a, b) => a - b).concat(target)) {
        t = s;
        await tickAll(deps, new Date(t), NO_FEED);
      }
    },
    async tickAt(at) { t = at.getTime(); return tickAll(deps, at, NO_FEED); },
    sent: () => store.require(userId).outbox.filter((m) => !NOT_PROACTIVE.includes(m.kind)),
    capped: (day) => w.sent().filter((m) => m.kind !== 'over_alert' && m.kind !== 'daily_reminder'
      && (!day || toLocalIsoDay(new Date(m.at), tz) === day)),
  };
  if (mode === 'real') await tickAll(deps, new Date(t), NO_FEED); // first sight
  return w;
}

function nextDay(d: string): string {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}

const questionMarks = (text: string) => (text.match(/\?/g) ?? []).length;
const when = (w: W, day: string, hhmm: string) => localAt(day, hhmm, w.tz).toISOString();

// ---------------------------------------------------------------------------
// The table: a day where two or more things are due sends exactly one message
// ---------------------------------------------------------------------------

interface Row {
  name: string;
  phone?: string;
  persona?: 'sam' | 'alex' | 'priya' | 'jay';
  /** Applied right after sign-up on Mon 9 Nov, the same on both paths. */
  setup(w: W): Promise<void>;
  /** The local day under test. */
  day: string;
  /** The kind of the one message (the first part due leads). */
  kind: string;
  /** Lines that must all be in it (the riding parts). */
  says: RegExp[];
  /** Local time it goes out. */
  at?: string;
  /** Extra kinds that must NOT go that day. */
  never?: string[];
}

const trialEnds = (iso: string) => async (w: W) => {
  const s = w.state();
  s.profile.trialEndsAt = iso;
  delete s.profile.paidAt;
  w.store.put(s);
};

const ROWS: Row[] = [
  {
    name: 'trial notice + event text + bill heads-up (Thu, London)',
    persona: 'alex', day: '2026-11-12', kind: 'trial',
    setup: async (w) => { await trialEnds('2026-11-13T12:00:00.000Z')(w); await w.say("I'm going out on Friday"); },
    says: [/free week ends tomorrow/, /Night out tomorrow/, /Energy £110 goes out on Sat 14 Nov/],
  },
  {
    name: 'trial notice + event text (Thu, Lagos: 18:00 Lagos time, not London time)',
    phone: LAGOS_PHONE, day: '2026-11-12', kind: 'trial',
    setup: async (w) => { await trialEnds('2026-11-13T12:00:00.000Z')(w); await w.say("I'm going out on Friday"); },
    says: [/free week ends tomorrow/, /Night out tomorrow/],
  },
  {
    name: 'Sunday review + trial notice + subscription reminder + a plan on Monday',
    persona: 'priya', day: '2026-11-15', kind: 'weekly_review',
    setup: async (w) => {
      await trialEnds('2026-11-16T12:00:00.000Z')(w);
      const s = w.state();
      s.flags.subReminders = true;
      w.store.put(s);
      await w.say("I'm going out next Monday");
    },
    says: [/Next week/, /free week ends tomorrow/, /Duolingo £2\.99 comes out tomorrow/, /Night out tomorrow 🎉/],
  },
  {
    name: 'event text + subscription reminder (Wed)',
    persona: 'priya', day: '2026-11-11', kind: 'event_eve',
    setup: async (w) => { const s = w.state(); s.flags.subReminders = true; w.store.put(s); await w.say("I'm going out on Thursday"); },
    says: [/tomorrow 🎉/, /Spotify £5\.99 comes out tomorrow/],
  },
  {
    name: 'event text + bill heads-up (Thu)',
    persona: 'alex', day: '2026-11-12', kind: 'event_eve',
    setup: async (w) => { await w.say("I'm going out on Friday"); },
    says: [/Night out tomorrow/, /Energy £110 goes out on Sat 14 Nov/],
  },
  {
    name: 'subscription reminder alone is the day\'s message (daily texts on: no 20:30 rebalance after it)',
    persona: 'priya', day: '2026-11-11', kind: 'sub_reminder',
    setup: async (w) => { const s = w.state(); s.flags.subReminders = true; w.store.put(s); await w.say('daily on'); },
    says: [/Spotify £5\.99 comes out tomorrow/], never: ['eod_rebalance'],
  },
  {
    name: 'bill heads-up rides on the subscription reminder when the 20:30 message is coming',
    persona: 'alex', day: '2026-11-10', kind: 'sub_reminder',
    setup: async (w) => { const s = w.state(); s.flags.subReminders = true; w.store.put(s); await w.say('daily on'); },
    says: [/Disney\+ £7\.99 comes out tomorrow/], never: ['eod_rebalance'],
  },
  {
    name: 'bill heads-up alone, nothing else due (Thu)',
    persona: 'alex', day: '2026-11-12', kind: 'bill_heads_up',
    setup: async () => {},
    says: [/Energy £110 goes out on Sat 14 Nov/],
  },
  {
    name: 'the 20:30 rebalance alone (daily texts on)',
    day: '2026-11-10', kind: 'eod_rebalance', at: '20:30',
    // Switched on after Tuesday's 08:30: a morning reminder with nothing important in it would itself be the day's one message (task 8.5).
    setup: async (w) => { await w.goTo(when(w, '2026-11-10', '09:00')); await w.say('daily on'); },
    says: [/new daily amount/],
  },
];

/** What each row sent, per clock path (compared in the last test of the block, so the rows run once). */
const RESULT: Record<Mode, Map<string, string[]>> = { virtual: new Map(), real: new Map() };

describe('one proactive message a day, whatever is due', () => {
  for (const mode of MODES) {
    for (const row of ROWS) {
      it(`[${mode}] ${row.name}`, async () => {
        const w = await world(mode, { phone: row.phone, persona: row.persona });
        await row.setup(w);
        await w.goTo(when(w, row.day, '23:00'));
        const msgs = w.capped(row.day);
        // A pay link carries a random token (a different one on each path): the comparison is of everything but the token.
        RESULT[mode].set(row.name, msgs.map((m) => `${m.kind}: ${m.text.replace(/\/pay\/[A-Za-z0-9_-]+/g, '/pay/<token>')}`));
        expect(msgs.map((m) => m.kind)).toEqual([row.kind]);
        const [m] = msgs;
        for (const re of row.says) expect(m.text).toMatch(re);
        for (const k of row.never ?? []) expect(w.sent().filter((x) => x.kind === k && toLocalIsoDay(new Date(x.at), w.tz) === row.day)).toEqual([]);
        // Short, and never more than one question.
        expect(questionMarks(m.text)).toBeLessThanOrEqual(1);
        expect(m.text.length).toBeLessThanOrEqual(limitFor(m.kind));
        expect(checkMessage(m.text, m.kind).filter((p) => !p.startsWith('too long'))).toEqual([]);
        // Never inside quiet hours; it goes at its slot, in the user's own time.
        expect(isQuietHours(new Date(m.at), w.tz)).toBe(false);
        expect(toLocalIsoDay(new Date(m.at), w.tz)).toBe(row.day);
        if (mode === 'virtual') expect(m.at).toBe(when(w, row.day, row.at ?? '18:00'));
        expect(w.state().flags.lastProactiveDay).toBe(row.day);
      }, 30_000);
    }
  }

  it('the real clock says exactly what the simulator says, row for row', () => {
    for (const row of ROWS) expect(RESULT.real.get(row.name), row.name).toEqual(RESULT.virtual.get(row.name));
    expect(RESULT.real.size).toBe(ROWS.length);
  });
});

// ---------------------------------------------------------------------------
// Each owner default on its own
// ---------------------------------------------------------------------------

describe('trial notice and a promised event text', () => {
  for (const mode of MODES) {
    it(`[${mode}] the trial notice is the day's one message and carries the event line instead of dropping it`, async () => {
      const w = await world(mode);
      await trialEnds('2026-11-13T12:00:00.000Z')(w);
      await w.say("I'm going out on Friday");
      await w.say('daily on'); // the 20:30 rebalance would otherwise follow
      await w.goTo(when(w, '2026-11-12', '23:00'));
      const msgs = w.capped('2026-11-12');
      expect(msgs.map((m) => m.kind)).toEqual(['trial']);
      expect(msgs[0].text).toContain('Your free week ends tomorrow');
      expect(msgs[0].text).toContain('Night out tomorrow');
      expect(w.state().memories?.[0].nudgedAt).toBeDefined(); // the promise is kept: it is not owed any more
      // Nothing more is sent that evening, and Friday brings no second copy of the event text.
      await w.goTo(when(w, '2026-11-13', '10:00'));
      expect(w.sent().filter((m) => m.kind === 'event_eve')).toEqual([]);
    });
  }
});

describe('the Sunday review and a trial message on the same day', () => {
  for (const mode of MODES) {
    it(`[${mode}] one message: the review carries the trial line`, async () => {
      const w = await world(mode);
      await trialEnds('2026-11-16T12:00:00.000Z')(w);
      await w.goTo(when(w, '2026-11-15', '23:00'));
      const msgs = w.capped('2026-11-15');
      expect(msgs.map((m) => m.kind)).toEqual(['weekly_review']);
      expect(msgs[0].text).toContain('Next week');
      expect(msgs[0].text).toContain('Your free week ends tomorrow');
      expect(w.state().flags.trialNoticeSent).toBe(true);
      expect(w.state().flags.reviewSentWeek).toBe('2026-11-09');
      expect(w.sent().filter((m) => m.kind === 'trial')).toEqual([]);
    });

    it(`[${mode}] the day-after follow-up rides on a review that already asks a question, without asking its own`, async () => {
      const w = await world(mode);
      const s = w.state();
      s.profile.trialEndsAt = '2026-11-14T12:00:00.000Z'; // last day Sat 14 Nov, so Sunday is the follow-up day
      s.flags.trialNoticeSent = true;
      s.flags.trialLinkSent = true;
      w.store.put(s);
      await w.say('I want to save £400 for a holiday by March');
      await w.say('1');
      await w.goTo(when(w, '2026-11-15', '23:00'));
      const [review] = w.capped('2026-11-15');
      expect(review.kind).toBe('weekly_review');
      expect(review.text).toMatch(/Move the £\d+ you didn't spend into Holiday\?/); // the review's own question stays
      expect(review.text).toContain("here's the link again");
      expect(review.text).not.toContain('did the payment go through');
      expect(questionMarks(review.text)).toBe(1);
      expect(w.state().flags.trialFollowUpSent).toBe(true);
    });
  }

  it('the follow-up asks its own question when nothing else in the message does', async () => {
    const w = await world('virtual');
    const s = w.state();
    s.profile.trialEndsAt = '2026-11-11T12:00:00.000Z';
    s.flags.trialLinkSent = true;
    w.store.put(s);
    await w.goTo(when(w, '2026-11-12', '23:00'));
    const [m] = w.capped('2026-11-12');
    expect(m.kind).toBe('trial');
    expect(m.text).toContain('did the payment go through OK?');
    expect(questionMarks(m.text)).toBe(1);
  });
});

describe('the Sunday review is never lost, even if the day was somehow already used', () => {
  for (const mode of MODES) {
    it(`[${mode}] the week is settled, the text is kept, and it goes at the next allowed time with the Monday plan riding on it`, async () => {
      const w = await world(mode);
      await w.say('I want to save £400 for a holiday by March');
      await w.say('1');
      await w.say("I'm going out next Monday");
      await w.goTo(when(w, '2026-11-15', '12:00'));
      const savedBefore = w.state().goals[0].saved;
      w.state().flags.lastProactiveDay = '2026-11-15'; // something else went out today
      await w.goTo(when(w, '2026-11-15', '23:30'));
      expect(w.capped('2026-11-15')).toEqual([]);
      const f = w.state().flags;
      expect(f.reviewSentWeek).toBe('2026-11-09'); // settled: not run again, and the streak moved on
      expect(f.streak).toBe(1);
      expect(w.state().goals[0].saved).toBeGreaterThan(savedBefore); // the week's goal money still counts as saved
      expect(w.state().flow).toBeUndefined(); // the offer has not been sent yet
      expect(f.heldReview?.review.next.budget).toBeGreaterThan(0); // ...the review is kept, not lost
      await w.goTo(when(w, '2026-11-16', '09:00'));
      const msgs = w.capped('2026-11-16');
      expect(msgs.map((m) => m.kind)).toEqual(['weekly_review']);
      // Worded for the week it lands in: Monday's "this week", not Sunday's "next week".
      expect(msgs[0].text).toContain('This week: £');
      expect(msgs[0].text).toContain('Last week: ');
      expect(msgs[0].text).not.toContain('Next week');
      expect(msgs[0].text).not.toContain('Your week:');
      expect(msgs[0].text).toContain('Have a good one'); // the plan for Monday rides on it
      expect(msgs[0].text.length).toBeLessThanOrEqual(limitFor('weekly_review'));
      expect(w.state().flags.heldReview).toBeUndefined();
      expect(w.state().flow?.type).toBe('leftover'); // the leftover offer is set up when the review actually goes
      expect(w.capped('2026-11-16')).toHaveLength(1);
    });
  }
});

describe('the subscription reminder is not exempt from the cap', () => {
  for (const mode of MODES) {
    it(`[${mode}] it rides on that day's proactive message when there is one`, async () => {
      const w = await world(mode, { persona: 'priya' });
      const s = w.state();
      s.flags.subReminders = true;
      w.store.put(s);
      await w.say("I'm going out on Thursday");
      await w.goTo(when(w, '2026-11-11', '23:00'));
      const msgs = w.capped('2026-11-11');
      expect(msgs).toHaveLength(1);
      expect(msgs[0].text).toContain('Spotify £5.99 comes out tomorrow');
      expect(w.sent().filter((m) => m.kind === 'sub_reminder')).toEqual([]);
      expect(w.state().flags.subRemindersSent).toEqual([expect.stringContaining(':2026-11-12')]);
    });

    it(`[${mode}] it is the day's message when nothing else is due`, async () => {
      const w = await world(mode, { persona: 'priya' });
      const s = w.state();
      s.flags.subReminders = true;
      w.store.put(s);
      await w.goTo(when(w, '2026-11-11', '23:00'));
      expect(w.capped('2026-11-11').map((m) => m.kind)).toEqual(['sub_reminder']);
      expect(w.state().flags.lastProactiveDay).toBe('2026-11-11');
    });

    it(`[${mode}] when the day's one message has already gone it is not lost: it goes first thing on the day it comes out`, async () => {
      const w = await world(mode, { persona: 'priya' });
      const s = w.state();
      s.flags.subReminders = true;
      w.store.put(s);
      await w.goTo(when(w, '2026-11-11', '12:00'));
      w.state().flags.lastProactiveDay = '2026-11-11'; // something else went out today
      await w.goTo(when(w, '2026-11-11', '23:00'));
      expect(w.capped('2026-11-11')).toEqual([]); // one message a day
      expect(w.state().flags.subRemindersOwed).toEqual([expect.objectContaining({ day: '2026-11-12', label: 'Spotify' })]);
      await w.goTo(when(w, '2026-11-12', '09:00'));
      const [m] = w.capped('2026-11-12');
      expect(m.kind).toBe('sub_reminder');
      expect(m.text).toBe('Heads up: Spotify £5.99 comes out today.');
      expect(isQuietHours(new Date(m.at), w.tz)).toBe(false);
      expect(w.state().flags.subRemindersOwed).toEqual([]);
      expect(w.state().flags.subRemindersSent).toEqual([expect.stringContaining(':2026-11-12')]);
      await w.goTo(when(w, '2026-11-13', '09:00'));
      expect(w.sent().filter((x) => x.kind === 'sub_reminder')).toHaveLength(1); // said once
    });

    it(`[${mode}] the figure appears once: a review that already says "Duolingo £2.99 goes out Mon" does not get a second line for it`, async () => {
      const w = await world(mode, { persona: 'priya' });
      const s = w.state();
      s.flags.subReminders = true;
      w.store.put(s);
      await w.goTo(when(w, '2026-11-22', '23:00')); // Sunday 22 Nov: Duolingo comes out Mon 23 Nov
      const [m] = w.capped('2026-11-22');
      expect(m.kind).toBe('weekly_review');
      expect(m.text.match(/Duolingo £2\.99/g)).toHaveLength(1);
      expect(w.state().flags.subRemindersSent?.some((k) => k.endsWith(':2026-11-23'))).toBe(true); // counted as told
    });
  }
});

describe('a promised event text is never lost to the cap', () => {
  async function usedDay(mode: Mode, daily: boolean) {
    const w = await world(mode);
    await w.say("I'm going out on Friday");
    await w.goTo(when(w, '2026-11-12', '12:00'));
    // Switched on after Thursday's 08:30 (task 8.5): a Thursday reminder with nothing important in it would leave a promised part room for
    // a second message, and this test is about a day that something else used up.
    if (daily) await w.say('daily on');
    w.state().flags.lastProactiveDay = '2026-11-12'; // something else went out today
    return w;
  }

  for (const mode of MODES) {
    it(`[${mode}] the evening before is used up: nothing goes that night, the event text goes at 08:00 on the day`, async () => {
      const w = await usedDay(mode, false);
      await w.goTo(when(w, '2026-11-12', '23:30'));
      expect(w.capped('2026-11-12')).toEqual([]);
      expect(w.state().memories?.[0].nudgedAt).toBeUndefined(); // still owed
      await w.goTo(when(w, '2026-11-13', '07:55'));
      expect(w.capped('2026-11-13')).toEqual([]); // not in quiet hours
      await w.goTo(when(w, '2026-11-13', '09:00'));
      const [m] = w.capped('2026-11-13');
      expect(m.kind).toBe('event_eve');
      expect(m.text).toContain('Have a good one');
      expect(toLocalIsoDay(new Date(m.at), w.tz)).toBe('2026-11-13');
      expect(isQuietHours(new Date(m.at), w.tz)).toBe(false);
      if (mode === 'virtual') expect(m.at).toBe(when(w, '2026-11-13', '08:00'));
      expect(w.state().memories?.[0].nudgedAt).toBeDefined();
      // Said once: nothing again later that day or the next.
      await w.goTo(when(w, '2026-11-14', '12:00'));
      expect(w.sent().filter((x) => x.kind === 'event_eve')).toHaveLength(1);
    });

    it(`[${mode}] with daily texts on, the 08:30 reminder carries it (no extra message at 08:00)`, async () => {
      const w = await usedDay(mode, true);
      await w.goTo(when(w, '2026-11-13', '09:00'));
      expect(w.capped('2026-11-13')).toEqual([]);
      const reminder = w.sent().find((m) => m.kind === 'daily_reminder' && m.at.startsWith(when(w, '2026-11-13', '08:30').slice(0, 13)));
      expect(reminder).toBeDefined();
      expect(reminder!.text).toContain('Have a good one');
      expect(w.sent().filter((x) => x.kind === 'event_eve')).toEqual([]);
      expect(w.state().memories?.[0].nudgedAt).toBeDefined();
      // ...and it does not use up that evening's cap.
      expect(w.state().flags.lastProactiveDay).toBe('2026-11-12');
    });

    it(`[${mode}] Lagos: the same, in Lagos time (08:00 Lagos is 07:00 UTC)`, async () => {
      const w = await world(mode, { phone: LAGOS_PHONE });
      await w.say("I'm going out on Friday");
      await w.goTo(when(w, '2026-11-12', '12:00'));
      w.state().flags.lastProactiveDay = '2026-11-12';
      await w.goTo(when(w, '2026-11-13', '09:00'));
      const [m] = w.capped('2026-11-13');
      expect(m.kind).toBe('event_eve');
      expect(isQuietHours(new Date(m.at), LAGOS)).toBe(false);
      if (mode === 'virtual') expect(m.at).toBe('2026-11-13T07:00:00.000Z');
    });
  }

  it('real clock, down over 18:00 and back at 20:31: it rides on the 20:30 rebalance that evening', async () => {
    const w = await world('real');
    await w.say("I'm going out on Friday");
    await w.say('daily on');
    await w.goTo(when(w, '2026-11-12', '17:50'));
    const out = await w.tickAt(localAt('2026-11-12', '20:31', LONDON));
    expect(out.map((m) => m.kind)).toEqual(['eod_rebalance']);
    expect(out[0].text).toContain('Night out tomorrow');
    expect(questionMarks(out[0].text)).toBeLessThanOrEqual(1);
    expect(w.state().memories?.[0].nudgedAt).toBeDefined();
  });

  it('real clock, down over 18:00 and back at 18:50: the event text goes at the first tick, once, as the day\'s message', async () => {
    const w = await world('real');
    await w.say("I'm going out on Friday");
    await w.say('daily on');
    await w.goTo(when(w, '2026-11-12', '17:50'));
    const out = await w.tickAt(localAt('2026-11-12', '18:50', LONDON));
    expect(out.map((m) => m.kind)).toEqual(['event_eve']);
    expect(await w.tickAt(localAt('2026-11-12', '18:51', LONDON))).toEqual([]);
    expect(await w.tickAt(localAt('2026-11-12', '20:31', LONDON))).toEqual([]);
    expect(w.state().flags.lastProactiveDay).toBe('2026-11-12');
  });

  it('real clock, back only in quiet hours: nothing at night, and the text goes first thing on the day', async () => {
    const w = await world('real');
    await w.say("I'm going out on Friday");
    await w.goTo(when(w, '2026-11-12', '17:50'));
    expect(await w.tickAt(localAt('2026-11-12', '22:00', LONDON))).toEqual([]);
    expect(await w.tickAt(localAt('2026-11-13', '07:30', LONDON))).toEqual([]);
    const out = await w.tickAt(localAt('2026-11-13', '08:00', LONDON));
    expect(out.map((m) => m.kind)).toEqual(['event_eve']);
    expect(out[0].text).toContain('Have a good one');
  });

  it('real clock, back at 08:50 after a night down: the owed text goes at the first tick, once', async () => {
    const w = await world('real');
    await w.say("I'm going out on Friday");
    await w.goTo(when(w, '2026-11-12', '12:00'));
    w.state().flags.lastProactiveDay = '2026-11-12';
    await w.goTo(when(w, '2026-11-12', '21:40'));
    const out = await w.tickAt(localAt('2026-11-13', '08:50', LONDON)); // 08:00 slot is 50 minutes old
    expect(out.map((m) => m.kind)).toEqual(['event_eve']);
    expect(await w.tickAt(localAt('2026-11-13', '08:51', LONDON))).toEqual([]);
  });

  it('an event line that does not fit as a line is handed back, so it stays owed and goes first thing on the day', () => {
    const c = composeProactive([
      { kind: 'trial', lead: 'x'.repeat(580) },
      { kind: 'event', lead: 'Night out tomorrow 🎉 Your usual day is £20.' },
    ])!;
    expect(c.left.map((p) => p.kind)).toEqual(['event']);
    expect(c.carried.map((p) => p.kind)).toEqual(['trial']); // done() is only called for what rode
  });
});

describe('a missed trial message (day before) is not dropped by downtime', () => {
  async function trialWorld(phone = UK_PHONE, tz = LONDON) {
    const w = await world('real', { phone });
    await trialEnds('2026-11-11T12:00:00.000Z')(w);
    await w.say('daily on');
    await w.goTo(when(w, '2026-11-10', '17:50'));
    return { w, tz };
  }

  it('down 17:50 to 18:50 the day before: the "ends tomorrow" notice goes at the first tick, once, as that day\'s one message', async () => {
    const { w } = await trialWorld();
    const out = await w.tickAt(localAt('2026-11-10', '18:50', LONDON));
    expect(out.map((m) => m.kind)).toEqual(['trial']);
    expect(out[0].text).toContain('Your free week ends tomorrow');
    expect(w.state().flags.trialNoticeSent).toBe(true);
    expect(w.state().flags.lastProactiveDay).toBe('2026-11-10');
    expect(await w.tickAt(localAt('2026-11-10', '18:51', LONDON))).toEqual([]);
    expect(await w.tickAt(localAt('2026-11-10', '20:31', LONDON))).toEqual([]); // and no rebalance on top
    expect(w.sent().filter((m) => m.kind === 'trial')).toHaveLength(1);
    // Tomorrow the pay link goes as normal.
    const next = await w.tickAt(localAt('2026-11-11', '18:00', LONDON));
    expect(next.map((m) => m.kind)).toEqual(['trial']);
    expect(next[0].text).toContain('Your free week ends today');
  });

  it('recovered only in quiet hours: nothing at night; the last day then brings the link (the notice was never owed twice)', async () => {
    const { w } = await trialWorld();
    expect(await w.tickAt(localAt('2026-11-10', '22:00', LONDON))).toEqual([]);
    expect(await w.tickAt(localAt('2026-11-11', '07:00', LONDON))).toEqual([]);
    const next = await w.tickAt(localAt('2026-11-11', '18:00', LONDON));
    expect(next.map((m) => m.kind)).toEqual(['trial']);
    expect(next[0].text).toContain('Your free week ends today');
  });

  it('when the day\'s one message has already gone, the missed notice does not make a second one', async () => {
    const { w } = await trialWorld();
    w.state().flags.lastProactiveDay = '2026-11-10';
    expect(await w.tickAt(localAt('2026-11-10', '18:50', LONDON))).toEqual([]);
  });

  it('Lagos: down over 18:00 Lagos and back at 18:50 Lagos time (17:50 UTC)', async () => {
    const w = await world('real', { phone: LAGOS_PHONE });
    await trialEnds('2026-11-11T12:00:00.000Z')(w);
    await w.goTo(when(w, '2026-11-10', '17:50'));
    const out = await w.tickAt(localAt('2026-11-10', '18:50', LAGOS));
    expect(out.map((m) => m.kind)).toEqual(['trial']);
    expect(out[0].text).toContain('Your free week ends tomorrow');
    expect(out[0].at).toBe('2026-11-10T17:50:00.000Z');
  });

  it('a user who paid, or paused, gets no catch-up notice', async () => {
    const { w } = await trialWorld();
    w.state().profile.paidAt = '2026-11-10T10:00:00.000Z';
    expect(await w.tickAt(localAt('2026-11-10', '18:50', LONDON))).toEqual([]);
    const p = await trialWorld();
    p.w.state().profile.paused = true;
    expect(await p.w.tickAt(localAt('2026-11-10', '18:50', LONDON))).toEqual([]);
  });
});

describe('the over-budget alert is the one exception', () => {
  const big = (id: string, day: string): Txn => ({ id, date: day, amount: -40000, description: 'AMAZON.CO.UK*2H7', type: 'card', category: 'Shopping' });

  for (const mode of MODES) {
    it(`[${mode}] an over alert goes out in addition to the day's one message, before or after it`, async () => {
      const w = await world(mode);
      await trialEnds('2026-11-13T12:00:00.000Z')(w);
      await w.goTo(when(w, '2026-11-12', '12:00'));
      await afterNewTxns(w.deps, w.id, [big('big-a', '2026-11-12')], { source: 'bank' }); // 12:00: over alert (no cap use)
      await w.goTo(when(w, '2026-11-12', '18:30'));
      expect(w.sent().filter((m) => m.kind === 'over_alert')).toHaveLength(1);
      expect(w.capped('2026-11-12').map((m) => m.kind)).toEqual(['trial']);
      // A second alert the same evening (the week flips) is still allowed through; the cap is not touched.
      await w.goTo(when(w, '2026-11-12', '23:00'));
      expect(w.capped('2026-11-12')).toHaveLength(1);
    });
  }
});

// ---------------------------------------------------------------------------
// Follow-ups from task 1.2: the first-sight bank feed (a) and quiet-hours safety over weeks
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Rework round 1: nothing promised is lost because something else used the day
// ---------------------------------------------------------------------------

describe('a pay-landed text and a queued question do not use up the day before a promised message', () => {
  for (const mode of MODES) {
    it(`[${mode}] gig pay landing at 13:00 on both trial days: the notice goes on 10 Nov, the pay link on 11 Nov, one message each day`, async () => {
      const w = await world(mode, { persona: 'jay' });
      await trialEnds('2026-11-11T12:00:00.000Z')(w);
      await w.goTo(when(w, '2026-11-10', '23:30'));
      // The 13:00 feed brought pay that is not what was planned on: the text waits for the evening and rides on the notice.
      expect(w.state().flags.heldPay).toEqual([]); // used by the evening message
      const d10 = w.capped('2026-11-10');
      expect(d10.map((m) => m.kind)).toEqual(['trial']);
      expect(d10[0].text).toContain('Your free week ends tomorrow');
      expect(d10[0].text).toContain('Deliveroo pay landed');
      await w.goTo(when(w, '2026-11-11', '23:30'));
      const d11 = w.capped('2026-11-11');
      expect(d11.map((m) => m.kind)).toEqual(['trial']);
      expect(d11[0].text).toContain('Your free week ends today');
      expect(d11[0].text).toContain('/pay/');
      expect(d11[0].text).toContain('Uber pay landed');
      expect(d11[0].text).not.toContain('has ended');
      expect(w.state().flags.trialLinkSent).toBe(true);
      expect(w.sent().filter((m) => m.kind === 'income_landed')).toEqual([]); // never a separate message
      for (const m of [...d10, ...d11]) { expect(questionMarks(m.text)).toBeLessThanOrEqual(1); expect(m.text.length).toBeLessThanOrEqual(limitFor(m.kind)); }
    });

    it(`[${mode}] with nothing promised due, the pay-landed text still goes straight away and uses the day`, async () => {
      const w = await world(mode, { persona: 'jay' });
      await w.goTo(when(w, '2026-11-10', '14:00'));
      const [m] = w.capped('2026-11-10');
      expect(m.kind).toBe('income_landed');
      expect(w.state().flags.lastProactiveDay).toBe('2026-11-10');
    });
  }

  describe('the question about something new in the feed (brain/events.ts)', () => {
    const disney = (id: string, date: string): Txn => ({ id, date, amount: -799, description: 'DISNEYPLUS', type: 'card' });
    async function samAnswered(trialEnd?: string) {
      const store = createStore();
      const clock = createClock('2026-11-09T09:00:00Z');
      const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
      const { userId } = await onboardUser(deps, { name: 'Sam', phone: UK_PHONE, personaId: 'sam', consent: true });
      await handleInbound(deps, { userId, text: '1', channel: 'simulator' });
      await handleInbound(deps, { userId, text: '1', channel: 'simulator' });
      const state = store.require(userId);
      state.txns.push(disney('d1', '2026-10-10'));
      if (trialEnd) state.profile.trialEndsAt = trialEnd;
      return { store, deps, userId, state };
    }

    it('with nothing promised later it goes straight away and uses the day', async () => {
      const { deps, userId, state } = await samAnswered();
      const sent = await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')], { source: 'bank' });
      expect(sent.map((m) => m.kind)).toEqual(['question']);
      expect(state.flags.lastProactiveDay).toBe('2026-11-09');
    });

    it('with a promised message due later today (the trial notice) it stays queued: the day is kept for the notice', async () => {
      const { deps, userId, state } = await samAnswered('2026-11-10T12:00:00.000Z');
      const sent = await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')], { source: 'bank' });
      expect(sent).toEqual([]);
      expect(state.flags.lastProactiveDay).toBeUndefined();
      expect(state.questions.some((q) => q.id.includes('disney') && q.status === 'queued')).toBe(true);
      const evening = await advanceTo(deps, z('2026-11-09T18:00:00Z'), NO_FEED);
      expect(evening.map((m) => m.kind)).toEqual(['trial']);
    });

    it('when the day\'s one message has already gone it stays queued', async () => {
      const { deps, userId, state } = await samAnswered();
      state.flags.lastProactiveDay = '2026-11-09';
      expect(await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')], { source: 'bank' })).toEqual([]);
      expect(state.questions.some((q) => q.id.includes('disney') && q.status === 'queued')).toBe(true);
    });

    it('a text the user sent themselves (cash) is conversation, not proactive: it does not use the day', async () => {
      const { deps, userId, state } = await samAnswered('2026-11-10T12:00:00.000Z');
      const sent = await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')], { source: 'cash' });
      expect(sent.map((m) => m.kind)).toEqual(['question']);
      expect(state.flags.lastProactiveDay).toBeUndefined();
    });
  });
});

describe('an owed event text does not take the day when the day\'s main message is still to come', () => {
  it('real clock, down Sat 17:00 to Sun 08:00 with a plan on Sunday: the review goes at 18:00 with the event line riding, not an 08:00 event text', async () => {
    const w = await world('real');
    await w.say("I'm going out on Sunday");
    await w.goTo(when(w, '2026-11-14', '16:30'));
    const morning = await w.tickAt(localAt('2026-11-15', '08:00', LONDON)); // first tick after the outage
    expect(morning).toEqual([]); // the review is later today, so the event text waits for it
    expect(w.state().memories?.[0].nudgedAt).toBeUndefined();
    await w.goTo(when(w, '2026-11-15', '23:00'));
    const msgs = w.capped('2026-11-15');
    expect(msgs.map((m) => m.kind)).toEqual(['weekly_review']);
    expect(msgs[0].text).toContain('Next week');
    expect(msgs[0].text).toContain('Have a good one');
    expect(msgs[0].text.length).toBeLessThanOrEqual(limitFor('weekly_review'));
    expect(w.state().flags.heldReview).toBeUndefined();
    expect(w.state().memories?.[0].nudgedAt).toBeDefined();
  });

  it('the trial ends Friday and the event is Friday, down overnight: the pay link goes that evening with the event line riding, not on Saturday as a late link', async () => {
    const w = await world('real');
    await trialEnds('2026-11-13T12:00:00.000Z')(w);
    await w.say("I'm going out on Friday");
    await w.goTo(when(w, '2026-11-12', '17:00'));
    const morning = await w.tickAt(localAt('2026-11-13', '08:00', LONDON));
    expect(morning).toEqual([]);
    expect(w.capped('2026-11-13')).toEqual([]);
    await w.goTo(when(w, '2026-11-13', '23:00'));
    const msgs = w.capped('2026-11-13');
    expect(msgs.map((m) => m.kind)).toEqual(['trial']);
    expect(msgs[0].text).toContain('Your free week ends today');
    expect(msgs[0].text).toContain('/pay/');
    expect(msgs[0].text).toContain('Have a good one');
    await w.goTo(when(w, '2026-11-14', '19:00'));
    expect(w.sent().filter((m) => m.text.includes('has ended'))).toEqual([]);
  });
});

describe('only an event whose reply promised a text is owed on the day itself', () => {
  for (const mode of MODES) {
    it(`[${mode}] "spent 5 on coffee, drinks tonight" with daily texts on: no "Have a good one" at 18:00, only the 20:30 rebalance, as before`, async () => {
      const w = await world(mode);
      await w.say('daily on');
      await w.say('spent 5 on coffee, drinks tonight');
      const ev = w.state().memories?.find((m) => m.kind === 'event');
      expect(ev?.day).toBe('2026-11-09');
      expect(ev?.promised).toBe(false); // saved quietly: no text is owed on the day
      await w.goTo(when(w, '2026-11-09', '23:00'));
      expect(w.sent().filter((m) => m.kind === 'event_eve')).toEqual([]);
      expect(w.capped('2026-11-09').map((m) => m.kind)).toEqual(['eod_rebalance']);
      expect(w.capped('2026-11-09')[0].text).not.toContain('Have a good one');
    });

    it(`[${mode}] a plan the reply promised a text for is still owed (the reply said "I'll text you")`, async () => {
      const w = await world(mode);
      const out = (await w.say("I'm going out on Friday")) as OutboundMessage[];
      expect(out[0].text).toContain("I'll text you");
      expect(w.state().memories?.[0].promised).toBe(true);
    });
  }
});

// ---------------------------------------------------------------------------
// Rework round 2
// ---------------------------------------------------------------------------

describe('an owed subscription reminder never says something false', () => {
  for (const mode of MODES) {
    it(`[${mode}] it could not go the day before and waited for the evening message, but the debit landed at 13:00: it is not sent as "comes out today"`, async () => {
      const w = await world(mode, { persona: 'priya' });
      const s = w.state();
      s.flags.subReminders = true;
      s.profile.trialEndsAt = '2026-11-13T12:00:00.000Z'; // 12 Nov is the trial-notice day: the morning send waits for 18:00
      w.store.put(s);
      await w.goTo(when(w, '2026-11-11', '12:00'));
      w.state().flags.lastProactiveDay = '2026-11-11'; // the day-before reminder could not go
      await w.goTo(when(w, '2026-11-11', '23:00'));
      expect(w.state().flags.subRemindersOwed).toEqual([expect.objectContaining({ label: 'Spotify', day: '2026-11-12' })]);
      await w.goTo(when(w, '2026-11-12', '23:00'));
      expect(w.state().txns.some((t) => t.date === '2026-11-12' && /spotify/i.test(t.description))).toBe(true); // it landed at 13:00
      const msgs = w.capped('2026-11-12');
      expect(msgs.map((m) => m.kind)).toEqual(['trial']);
      expect(msgs[0].text).not.toMatch(/Spotify/);
      expect(msgs[0].text).not.toContain('comes out today');
      expect(w.state().flags.subRemindersOwed).toEqual([]); // moot: not retried
    });
  }
});

describe('every owed event whose time has come rides, not only the earliest', () => {
  for (const mode of MODES) {
    it(`[${mode}] Monday: the deferred review, the trial notice, Monday's own plan and the Tuesday plan promised for Monday evening are ONE message`, async () => {
      const w = await world(mode, { startIso: '2026-11-13T09:00:00Z' });
      await trialEnds('2026-11-17T12:00:00.000Z')(w); // Monday 16 Nov is the notice day, so the 08:00 text waits for 18:00
      await w.say("I'm going out on Monday");
      const reply = (await w.say("I'm going out next Tuesday")) as OutboundMessage[];
      expect(reply[0].text).toContain("I'll text you Mon evening");
      await w.goTo(when(w, '2026-11-15', '12:00'));
      w.state().flags.lastProactiveDay = '2026-11-15'; // Sunday's one message was used: the review (and Monday's plan) are deferred
      await w.goTo(when(w, '2026-11-16', '23:00'));
      const msgs = w.capped('2026-11-16');
      expect(msgs.map((m) => m.kind)).toEqual(['weekly_review']);
      expect(msgs[0].text).toContain('Your free week ends tomorrow');
      expect(msgs[0].text).toContain('Have a good one'); // Monday's own plan
      expect(msgs[0].text).toContain('tomorrow 🎉'); // Tuesday's plan: not left to arrive on Tuesday evening
      expect(msgs[0].text.length).toBeLessThanOrEqual(limitFor('weekly_review'));
      expect(questionMarks(msgs[0].text)).toBeLessThanOrEqual(1);
      expect(w.state().memories?.filter((m) => m.kind === 'event').every((m) => m.nudgedAt !== undefined)).toBe(true);
      await w.goTo(when(w, '2026-11-17', '23:00'));
      expect(w.sent().filter((m) => m.kind === 'event_eve')).toEqual([]);
    });
  }
});

describe('plans saved before "promised" was recorded still get their text', () => {
  it('real clock, a stored event with no promised field, down Thu 17:00 to Fri 08:00: the owed text goes at 08:00 Friday', async () => {
    const w = await world('real');
    await w.say("I'm going out on Friday");
    const s = w.state();
    delete s.memories![0].promised; // as stored before the field existed
    w.store.put(s);
    await w.goTo(when(w, '2026-11-12', '17:00'));
    const out = await w.tickAt(localAt('2026-11-13', '08:00', LONDON));
    expect(out.map((m) => m.kind)).toEqual(['event_eve']);
    expect(out[0].text).toContain('Have a good one');
  });

  it('a plan told quietly inside another text is recorded as not promised', async () => {
    const w = await world('virtual');
    await w.say('spent 5 on coffee, going out friday');
    expect(w.state().memories?.[0].promised).toBe(false);
  });
});

describe('a held pay-landed text is not lost: it goes at the next message that can carry it, with the figure made again', () => {
  it('real clock: held for an event text, down over the evening: the 08:00 message carries it with this week\'s amount as the engine has it now', async () => {
    const w = await world('real', { persona: 'jay' });
    await w.say("I'm going out on Wednesday"); // Tue 10 Nov 18:00 is promised, so Tuesday's 13:00 pay text is held for it
    await w.goTo(when(w, '2026-11-10', '13:30'));
    const held = w.state().flags.heldPay!;
    expect(held).toHaveLength(1);
    expect(held[0]).toMatchObject({ day: '2026-11-10' });
    expect(w.sent().filter((m) => m.kind === 'income_landed')).toEqual([]);
    await w.goTo(when(w, '2026-11-10', '17:50'));
    expect(await w.tickAt(localAt('2026-11-10', '22:00', LONDON))).toEqual([]); // back only in quiet hours
    expect(w.state().flags.heldPay).toHaveLength(1); // still held: not deleted
    const out = await w.tickAt(localAt('2026-11-11', '08:00', LONDON));
    expect(out.map((m) => m.kind)).toEqual(['event_eve']);
    expect(out[0].text).toContain('Have a good one');
    expect(out[0].text).toContain('Deliveroo pay landed');
    const plan = refresh(w.state(), localAt('2026-11-11', '08:00', LONDON)).plan;
    expect(out[0].text).toContain(money(plan.available)); // the engine's figure now, not a stored sentence
    expect(w.state().flags.heldPay).toEqual([]);
    expect(isQuietHours(new Date(out[0].at), LONDON)).toBe(false);
  });

  it('virtual clock: held for the notice, it rides on it at 18:00 and is cleared; and one that is not sent within two days is dropped', async () => {
    const w = await world('virtual', { persona: 'jay' });
    await trialEnds('2026-11-11T12:00:00.000Z')(w);
    await w.goTo(when(w, '2026-11-10', '14:00'));
    expect(w.state().flags.heldPay).toHaveLength(1);
    await w.goTo(when(w, '2026-11-10', '23:00'));
    expect(w.state().flags.heldPay).toEqual([]);
    const s = w.state();
    s.flags.heldPay = [{ day: '2026-11-01', weekStart: '2026-10-26', label: 'Uber', amount: 10000, estimate: 9000, before: 20000 }];
    w.store.put(s);
    await w.goTo(when(w, '2026-11-12', '12:00'));
    expect(w.state().flags.heldPay).toEqual([]); // stale: too old to say now
  });
});

describe('(a) the first real-clock sighting of an existing user lands that day\'s bank feed, silently', () => {
  it('simulator history to 14 Nov, first tick 15 Nov 14:00: same transactions as the simulator, no message', async () => {
    const store = createStore();
    const vclock = createClock(START);
    const vdeps: Deps = { store, clock: vclock, llm: null, send: createRecordingSender(store, vclock) };
    const { userId } = await onboardUser(vdeps, { name: 'Sam', phone: UK_PHONE, personaId: 'sam', consent: true });
    await advanceTo(vdeps, z('2026-11-14T23:00:00Z'));
    const outboxBefore = store.require(userId).outbox.length;
    expect(store.require(userId).flags.slotsFired).toBeUndefined();

    // The simulator over the same stretch, for the truth.
    const vs = createStore();
    const vc = createClock(START);
    const vd: Deps = { store: vs, clock: vc, llm: null, send: createRecordingSender(vs, vc) };
    const twin = await onboardUser(vd, { name: 'Sam', phone: UK_PHONE, personaId: 'sam', consent: true });
    await advanceTo(vd, z('2026-11-15T14:00:00Z'));

    // The same user, now on the real clock for the first time, after 13:00.
    let t = z('2026-11-15T14:00:00Z');
    const rclock = createRealClock(() => t);
    const rdeps: Deps = { store, clock: rclock, llm: null, send: createRecordingSender(store, rclock) };
    const out = await tickAll(rdeps, t);
    expect(out).toEqual([]);
    expect(store.require(userId).outbox.length).toBe(outboxBefore);
    const ids = (s: Store, u: string) => s.require(u).txns.map((x) => x.id).sort();
    expect(ids(store, userId)).toEqual(ids(vs, twin.userId));
    expect(store.require(userId).txns.length).toBe(vs.require(twin.userId).txns.length);
    // Nothing is doubled later: the 15 Nov feed has been handled, the next one is 16 Nov's.
    t = z('2026-11-15T15:00:00Z');
    expect(await tickAll(rdeps, t)).toEqual([]);
    expect(ids(store, userId)).toEqual(ids(vs, twin.userId));
  }, 30_000);

  it('a first sighting before 13:00 changes nothing: the feed still lands at 13:00 as usual', async () => {
    const w = await world('real', { startIso: '2026-11-12T09:00:00Z' });
    const before = w.state().txns.length;
    await w.goTo('2026-11-12T12:59:00Z');
    expect(w.state().txns.length).toBe(before);
  });
});

describe('across three weeks: one proactive message a day at most, on both paths, in London and Lagos', () => {
  for (const mode of MODES) {
    for (const phone of [UK_PHONE, LAGOS_PHONE]) {
      it(`[${mode}] ${phone === UK_PHONE ? 'London' : 'Lagos'}: trial, plans, subscriptions and daily texts together`, async () => {
        const w = await world(mode, { phone, persona: 'priya' });
        const s = w.state();
        s.flags.subReminders = true;
        s.profile.trialEndsAt = '2026-11-16T12:00:00.000Z';
        w.store.put(s);
        await w.say('daily on');
        await w.say("I'm going out on Thursday");
        await w.goTo(when(w, '2026-11-12', '12:00'));
        await w.say("I'm going out on Monday");
        await w.say('forget the drinks'); // leaves the Monday plan (and Thursday's) in different states
        await w.goTo(when(w, '2026-11-30', '23:00'));
        const byDay = new Map<string, OutboundMessage[]>();
        for (const m of w.capped()) {
          const day = toLocalIsoDay(new Date(m.at), w.tz);
          byDay.set(day, [...(byDay.get(day) ?? []), m]);
          expect(isQuietHours(new Date(m.at), w.tz), `${m.kind} ${m.at}`).toBe(false);
          expect(questionMarks(m.text), `${m.kind} ${m.at}`).toBeLessThanOrEqual(1);
        }
        for (const [day, list] of byDay) expect(list.map((m) => m.kind), day).toHaveLength(1);
        for (const m of w.sent().filter((x) => x.kind === 'daily_reminder' || x.kind === 'over_alert')) {
          expect(isQuietHours(new Date(m.at), w.tz)).toBe(false);
        }
        expect(byDay.size).toBeGreaterThan(5);
      }, 60_000);
    }
  }
});

// ---------------------------------------------------------------------------
// The rule itself (pure)
// ---------------------------------------------------------------------------

describe('composeProactive: the one place parts become the day\'s message', () => {
  const part = (kind: Part['kind'], lead: string, extra: Partial<Part> = {}): Part => ({ kind, lead, ...extra });

  it('nothing due is no message', () => {
    expect(composeProactive([])).toBeNull();
  });

  it('the first part in priority order leads and names the message; the rest ride as lines, in order', () => {
    const c = composeProactive([
      part('sub_reminder', 'Heads up: Spotify £5.99 comes out tomorrow.'),
      part('event', 'Night out tomorrow 🎉 Enjoy it.'),
      part('trial', 'Your free week ends tomorrow.'),
      part('review', 'Your week: £120 left.'),
    ])!;
    expect(c.kind).toBe('weekly_review');
    expect(c.text).toBe('Your week: £120 left.\n\nYour free week ends tomorrow.\n\nNight out tomorrow 🎉 Enjoy it.\n\nHeads up: Spotify £5.99 comes out tomorrow.');
    expect(c.left).toEqual([]);
    expect(c.carried).toHaveLength(4);
  });

  it('the priority order is review, eod, trial, event, subscription reminder, heads-up, pay-landed (daily reminder first)', () => {
    expect([...PART_ORDER]).toEqual(['reminder', 'review', 'eod', 'trial', 'event', 'sub_reminder', 'heads_up', 'income']);
    expect([...PROMISED].sort()).toEqual(['event', 'review', 'sub_reminder', 'trial']);
    expect(MESSAGE_KIND.trial).toBe('trial');
    expect(CAP_EXEMPT.has('reminder')).toBe(true);
    expect(CAP_EXEMPT.has('sub_reminder')).toBe(false);
    expect(CAP_EXEMPT.has('review')).toBe(false);
  });

  it('only one question: a rider with a question uses its plain wording, or stays behind', () => {
    const asks = part('review', 'Move the £20 you didn\'t spend into Holiday?');
    const withPlain = composeProactive([asks, part('trial', 'Did it go through OK?', { plain: 'Here is the link again.' })])!;
    expect(withPlain.text).toBe('Move the £20 you didn\'t spend into Holiday?\n\nHere is the link again.');
    expect(questionMarks(withPlain.text)).toBe(1);
    const without = composeProactive([asks, part('trial', 'Did it go through OK?')])!;
    expect(without.text).toBe('Move the £20 you didn\'t spend into Holiday?');
    expect(without.left.map((p) => p.kind)).toEqual(['trial']);
    // Two riders that both ask: the second stays behind once the first has asked.
    const two = composeProactive([part('eod', 'You spent £10.'), part('trial', 'Ok?'), part('event', 'Fun?')])!;
    expect(questionMarks(two.text)).toBe(1);
    expect(two.left.map((p) => p.kind)).toEqual(['event']);
  });

  it('the message keeps the length limit of the kind that leads it (600, or 700 for a review); the lowest-priority parts drop first', () => {
    const c = composeProactive([
      part('eod', 'a'.repeat(300)), part('income', 'i'.repeat(250)), part('heads_up', 'h'.repeat(100)), part('heads_up', 'g'.repeat(100)),
    ])!;
    expect(limitFor(c.kind)).toBe(600);
    expect(c.text.length).toBeLessThanOrEqual(600);
    // Priority: heads-ups before the pay-landed text, so the pay-landed text (lowest) is what does not fit.
    expect(c.carried.map((p) => p.kind)).toEqual(['eod', 'heads_up', 'heads_up']);
    expect(c.left.map((p) => p.kind)).toEqual(['income']);
    const r = composeProactive([part('review', 'r'.repeat(650)), part('heads_up', 'h'.repeat(100))])!;
    expect(r.text.length).toBe(650); // 700 for a review: 650 + 100 does not fit
    expect(r.left.map((p) => p.kind)).toEqual(['heads_up']);
    const banned = composeProactive([part('eod', 'Spent £10.'), part('event', 'You overspent.')])!;
    expect(banned.left.map((p) => p.kind)).toEqual(['event']);
  });

  it('a promised part is never dropped for room: the lead is shortened for it, and a promised part that still cannot ride is handed back to stay owed', () => {
    const fit = (max: number) => 'r'.repeat(Math.min(650, max));
    const lead: Part = { kind: 'review', lead: 'r'.repeat(650), fit };
    const trial = part('trial', 't'.repeat(200));
    const heads = part('heads_up', 'h'.repeat(60));
    const c = composeProactive([lead, heads, trial])!;
    expect(c.text.length).toBeLessThanOrEqual(700);
    expect(c.carried.map((p) => p.kind)).toEqual(['review', 'trial']); // the lead shrank for the promised part; the heads-up has no room left
    expect(c.left.map((p) => p.kind)).toEqual(['heads_up']);
    expect(c.text).toContain('t'.repeat(200));
    // A promised part that no shortening can fit (the lead cannot shrink) is not silently dropped: it is handed back.
    const stuck = composeProactive([part('review', 'r'.repeat(650)), trial])!;
    expect(stuck.left.map((p) => p.kind)).toEqual(['trial']);
    // ...and a non-promised part never takes the room a promised one needs.
    const crowded = composeProactive([{ kind: 'eod', lead: 'e'.repeat(300) }, part('income', 'i'.repeat(250)), part('event', 'v'.repeat(250))])!;
    expect(crowded.carried.map((p) => p.kind)).toEqual(['eod', 'event']);
    expect(crowded.left.map((p) => p.kind)).toEqual(['income']);
  });

  it('a heads-up the message already names counts as told and adds no line; same-kind heads-ups join with "And"', () => {
    const covered = composeProactive([
      part('review', 'Rent £850 goes out Tue.'),
      part('heads_up', 'Heads up: Rent £850 goes out on Tue.', { covered: 'Rent £850' }),
    ])!;
    expect(covered.text).toBe('Rent £850 goes out Tue.');
    expect(covered.carried).toHaveLength(2);
    const and = composeProactive([
      part('heads_up', 'Heads up: A £10 goes out tomorrow.', { and: 'And A2.' }),
      part('heads_up', 'Heads up: B £20 goes out tomorrow.', { and: 'And B £20 goes out tomorrow.' }),
    ])!;
    expect(and.text).toBe('Heads up: A £10 goes out tomorrow.\nAnd B £20 goes out tomorrow.');
  });
});

describe('proactiveAllowed: quiet hours and the day\'s cap, in the user\'s own time', () => {
  it('London: open at 08:00, shut from 21:30 until 08:00, shut when the day has had its message', () => {
    const ok = (iso: string, last?: string, exempt = false) => proactiveAllowed({ lastProactiveDay: last, day: '2026-11-12', now: z(iso), tz: LONDON, exempt });
    expect(ok('2026-11-12T08:00:00Z')).toBe(true);
    expect(ok('2026-11-12T07:59:00Z')).toBe(false);
    expect(ok('2026-11-12T21:29:00Z')).toBe(true);
    expect(ok('2026-11-12T21:30:00Z')).toBe(false);
    expect(ok('2026-11-12T12:00:00Z', '2026-11-12')).toBe(false);
    expect(ok('2026-11-12T12:00:00Z', '2026-11-11')).toBe(true);
    expect(ok('2026-11-12T12:00:00Z', '2026-11-12', true)).toBe(true); // the opt-in reminder is not counted
    expect(ok('2026-11-12T22:00:00Z', '2026-11-11', true)).toBe(false); // ...but it never goes in quiet hours
  });

  it('Lagos: 20:35 UTC is 21:35 Lagos time, quiet hours there', () => {
    const lagos = (iso: string) => proactiveAllowed({ lastProactiveDay: undefined, day: '2026-11-12', now: z(iso), tz: LAGOS });
    expect(lagos('2026-11-12T20:25:00Z')).toBe(true);
    expect(lagos('2026-11-12T20:35:00Z')).toBe(false);
    expect(lagos('2026-11-12T06:59:00Z')).toBe(false);
    expect(lagos('2026-11-12T07:00:00Z')).toBe(true);
  });
});
