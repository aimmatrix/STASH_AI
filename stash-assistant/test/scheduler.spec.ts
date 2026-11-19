import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, isQuietHours, londonAt, toIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { isEverydayDescription } from '../src/fixtures/generate';
import { advance, advanceTo, fireDue, setTime } from '../src/scheduler/scheduler';
import type { Deps, OutboundKind, OutboundMessage, StoreEvent, Txn } from '../src/types';

type PersonaId = 'sam' | 'priya' | 'jay' | 'alex';

const MON = '2026-11-09';
const at = (day: string, hhmm: string) => londonAt(day, hhmm);
const NO_FEED = { everyday: false } as const;

async function world(opts: { persona?: PersonaId; settle?: boolean; startIso?: string } = {}) {
  const store = createStore();
  const clock = createClock(opts.startIso ?? '2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, {
    name: 'Sam', phone: '+447700900123', personaId: opts.persona ?? 'sam', consent: true,
  });
  const state = store.require(userId);
  // 'settled': no question is waiting, so queued ones are not asked and replies are not read as answers.
  if (opts.settle !== false) for (const q of state.questions) q.status = 'answered';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const kinds = (list: OutboundMessage[]) => list.map((m) => m.kind);
  const ofKind = (kind: OutboundKind) => store.require(userId).outbox.filter((m) => m.kind === kind);
  return { store, clock, deps, userId, state, say, kinds, ofKind };
}

function setStatus(
  w: { state: { questions: { kind: string; status: string }[] } },
  statuses: Partial<Record<string, 'queued' | 'asked' | 'answered' | 'skipped'>>,
) {
  w.state.questions = w.state.questions.map((q) => (statuses[q.kind] ? { ...q, status: statuses[q.kind]! } : q)) as never;
}

function spend(id: string, day: string, pence: number, description = 'AMAZON.CO.UK*2H7'): Txn {
  return { id, date: day, amount: -pence, description, type: 'card', category: 'Shopping' };
}

describe('moving the clock', () => {
  it('advanceTo moves the clock, saves it in the store meta and announces it once', async () => {
    const { deps, store } = await world();
    const events: StoreEvent[] = [];
    store.onChange((e) => events.push(e));
    await advanceTo(deps, at('2026-11-10', '10:00'));
    expect(deps.clock.now().toISOString()).toBe(at('2026-11-10', '10:00').toISOString());
    expect(store.getMeta().clockIso).toBe(at('2026-11-10', '10:00').toISOString());
    expect(events.filter((e) => e.type === 'clock')).toEqual([{ type: 'clock', at: at('2026-11-10', '10:00').toISOString() }]);
  });

  it('advance moves by minutes and fires what is due on the way', async () => {
    const { deps, state } = await world();
    await advance(deps, 24 * 60, NO_FEED); // Mon 09:00 -> Tue 09:00: nothing proactive is due (reminders off)
    expect(deps.clock.now().toISOString()).toBe('2026-11-10T09:00:00.000Z');
    expect(state.outbox.filter((m) => m.kind !== 'welcome' && m.kind !== 'question')).toEqual([]);
    await expect(advance(deps, Number.NaN)).rejects.toThrow('Minutes must be a number.');
  });

  it('a time that is not later only sets the clock: nothing fires, and replaying a stretch already passed adds nothing', async () => {
    const { deps, say, state } = await world();
    await say('daily on');
    await advanceTo(deps, at('2026-11-10', '09:00'), NO_FEED); // Tue 08:30 reminder fires
    const before = state.outbox.length;
    await advanceTo(deps, at('2026-11-10', '08:45')); // back a little
    expect(deps.clock.now().toISOString()).toBe(at('2026-11-10', '08:45').toISOString());
    expect(state.outbox.length).toBe(before);
    await advanceTo(deps, at('2026-11-10', '09:00'), NO_FEED); // 08:30 is not in (08:45, 09:00]
    expect(state.outbox.filter((m) => m.kind === 'daily_reminder')).toHaveLength(1);
  });

  it('setTime fires going forward and just sets going backward', async () => {
    const { deps, say, state } = await world();
    await say('daily on');
    const out = await setTime(deps, at('2026-11-10', '09:00').toISOString());
    expect(out.map((m) => m.kind)).toEqual(['eod_rebalance', 'daily_reminder']);
    expect(await setTime(deps, at('2026-11-09', '12:00').toISOString())).toEqual([]);
    expect(deps.clock.now().toISOString()).toBe(at('2026-11-09', '12:00').toISOString());
    expect(state.outbox.filter((m) => m.kind === 'daily_reminder')).toHaveLength(1);
    await expect(setTime(deps, 'not a time')).rejects.toThrow('That time is not valid.');
  });

  it('refuses a jump of more than a year in one go, and leaves the clock alone', async () => {
    const { deps } = await world();
    await expect(advanceTo(deps, at('2028-01-01', '09:00'))).rejects.toThrow('too far ahead');
    expect(deps.clock.now().toISOString()).toBe('2026-11-09T09:00:00.000Z');
  });

  it('messages carry the instant they were due, in time order', async () => {
    const { deps, say, state, ofKind } = await world();
    await say('daily on');
    await advanceTo(deps, at('2026-11-12', '23:00'), NO_FEED);
    const times = state.outbox.map((m) => m.at);
    expect([...times].sort()).toEqual(times);
    expect(ofKind('daily_reminder').map((m) => m.at.slice(11, 16))).toEqual(['08:30', '08:30', '08:30']);
    // Task 8.5: a morning reminder with nothing important in it is the day's one message, so the 20:30 rebalance goes on Mon (no reminder
    // yet) and Wed (J SMITH's pay landed and is not counted: the reminder is important and does not use the day), not on Tue or Thu.
    expect(ofKind('eod_rebalance').map((m) => m.at.slice(0, 16))).toEqual([at(MON, '20:30'), at('2026-11-11', '20:30')].map((d) => d.toISOString().slice(0, 16)));
  });
});

describe('fireDue', () => {
  it('fires one user at exactly a slot time, and nothing at any other instant', async () => {
    const { deps, userId, say } = await world();
    await say('daily on');
    expect(await fireDue(deps, userId, at('2026-11-10', '08:31'))).toEqual([]);
    const out = await fireDue(deps, userId, at('2026-11-10', '08:30'));
    expect(out.map((m) => m.kind)).toEqual(['daily_reminder']);
    expect(out[0].at).toBe(at('2026-11-10', '08:30').toISOString());
  });

  it('an unknown user is ignored', async () => {
    const { deps } = await world();
    expect(await fireDue(deps, 'u_nobody', at('2026-11-10', '08:30'))).toEqual([]);
  });
});

describe('13:00 bank feed', () => {
  it('lands the persona\'s transactions for each day after sign-up, once', async () => {
    const { deps, state } = await world();
    await advanceTo(deps, at('2026-11-10', '12:59'));
    expect(state.txns.some((t) => t.id.startsWith('sam-2026-11-10-'))).toBe(false);
    await advanceTo(deps, at('2026-11-10', '13:00'));
    const tuesday = state.txns.filter((t) => t.id.startsWith('sam-2026-11-10-'));
    expect(tuesday.length).toBeGreaterThan(0);
    await setTime(deps, at('2026-11-09', '20:00').toISOString());
    await advanceTo(deps, at('2026-11-10', '14:00'));
    const ids = state.txns.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('brings no everyday spending for the sign-up day itself, only its bills and pay', async () => {
    const { deps, state } = await world({ persona: 'jay' });
    await advanceTo(deps, at('2026-11-10', '13:00'));
    const signupDay = state.txns.filter((t) => t.date === MON);
    expect(signupDay.length).toBeGreaterThan(0); // Klarna is due on the sign-up day
    expect(signupDay.every((t) => !isEverydayDescription(t.description))).toBe(true);
    expect(signupDay.some((t) => t.description.includes('KLARNA'))).toBe(true);
  });

  // One lean (bills-and-pay-only) month for Sam, shared by the next two tests, which only READ it. The first
  // advance stops at Mon 30 Nov 13:05 so that "pay has landed by payday" is read at the same instant as before.
  let leanMonth: Promise<{ w: Awaited<ReturnType<typeof world>>; salaryLandedByPayday: boolean }> | undefined;
  const lean = () => (leanMonth ??= (async () => {
    const w = await world();
    await advanceTo(w.deps, at('2026-11-30', '13:05'), NO_FEED);
    const salaryLandedByPayday = w.state.txns.some((t) => t.description === 'ACME LTD SALARY' && t.date === '2026-11-30');
    await advanceTo(w.deps, at('2026-12-01', '13:05'), NO_FEED);
    return { w, salaryLandedByPayday };
  })());

  it('everyday: false keeps only bills and pay, everyday: true adds the spending', async () => {
    const { w: leanWorld } = await lean();
    const leanOnDec1 = leanWorld.state.txns.filter((t) => t.date >= '2026-11-10');
    expect(leanOnDec1.length).toBeGreaterThan(0);
    expect(leanOnDec1.every((t) => !isEverydayDescription(t.description))).toBe(true);
    expect(leanOnDec1.some((t) => t.description === 'LANDLORD LTD RENT')).toBe(true);

    // Everyday spending shows from the very first feed (Tue 10 Nov 13:00), so one more day is enough to see it.
    const full = await world();
    await advanceTo(full.deps, at('2026-11-11', '13:05'));
    expect(full.state.txns.filter((t) => t.date >= '2026-11-10').some((t) => isEverydayDescription(t.description))).toBe(true);
  });

  it('pay lands on payday, so normal months just happen as time passes', async () => {
    expect((await lean()).salaryLandedByPayday).toBe(true);
  });

  it('keeps landing while paused, and says nothing', async () => {
    const { deps, say, state } = await world();
    await say('STOP');
    const before = state.outbox.length;
    const txns = state.txns.length;
    await advanceTo(deps, at('2026-11-16', '23:00'));
    expect(state.txns.length).toBeGreaterThan(txns);
    expect(state.outbox.length).toBe(before);
  });
});

describe('08:00 held over-alert and 08:30 daily reminder', () => {
  async function overInTheEvening(persona: PersonaId = 'sam') {
    const w = await world({ persona });
    await advanceTo(w.deps, at(MON, '22:00'), NO_FEED);
    await afterNewTxns(w.deps, w.userId, [spend('big-1', MON, 20000)], { source: 'bank' });
    return w;
  }

  it('quiet hours hold it, then one over_alert goes out at 08:00 when reminders are off', async () => {
    const { deps, state, ofKind } = await overInTheEvening();
    expect(state.flags.heldOverAlert).toBe(true);
    expect(ofKind('over_alert')).toHaveLength(0);
    await advanceTo(deps, at('2026-11-10', '07:59'), NO_FEED);
    expect(ofKind('over_alert')).toHaveLength(0);
    await advanceTo(deps, at('2026-11-10', '08:00'), NO_FEED);
    const [alert] = ofKind('over_alert');
    expect(alert.at).toBe(at('2026-11-10', '08:00').toISOString());
    expect(alert.text).toContain('Yesterday you spent £200');
    expect(alert.text).toContain('over your £32');
    expect(checkMessage(alert.text, 'over_alert')).toEqual([]);
    expect(state.flags.heldOverAlert).toBe(false);
    expect(state.flags.overAlertDay).toBe(MON);
    await advanceTo(deps, at('2026-11-10', '23:00'), NO_FEED);
    expect(ofKind('over_alert')).toHaveLength(1);
  });

  it('with reminders on, the 08:30 reminder carries it and there is no separate message', async () => {
    const w = await world();
    await w.say('daily on');
    await advanceTo(w.deps, at(MON, '22:00'), NO_FEED);
    await afterNewTxns(w.deps, w.userId, [spend('big-1', MON, 20000)], { source: 'bank' });
    await advanceTo(w.deps, at('2026-11-10', '08:00'), NO_FEED);
    expect(w.ofKind('over_alert')).toHaveLength(0);
    expect(w.state.flags.heldOverAlert).toBe(true);
    await advanceTo(w.deps, at('2026-11-10', '08:30'), NO_FEED);
    const [reminder] = w.ofKind('daily_reminder');
    expect(reminder.text).toContain('Yesterday you spent £200');
    expect(w.ofKind('over_alert')).toHaveLength(0);
    expect(w.state.flags.heldOverAlert).toBe(false);
  });

  it('something that went over after midnight is told from today\'s figures', async () => {
    const w = await world();
    await advanceTo(w.deps, at('2026-11-10', '03:00'), NO_FEED);
    await afterNewTxns(w.deps, w.userId, [spend('night-1', '2026-11-10', 15000)], { source: 'bank' });
    expect(w.state.flags.heldOverAlert).toBe(true);
    await advanceTo(w.deps, at('2026-11-10', '08:00'), NO_FEED);
    const [alert] = w.ofKind('over_alert');
    expect(alert.text).toMatch(/^Heads up: today's £150 is £\d+ over/);
    expect(w.state.flags.overAlertDay).toBe('2026-11-10');
  });

  it('a paused user just has it cleared', async () => {
    const w = await overInTheEvening();
    await w.say('STOP');
    await advanceTo(w.deps, at('2026-11-10', '09:00'), NO_FEED);
    expect(w.ofKind('over_alert')).toHaveLength(0);
    expect(w.state.flags.heldOverAlert).toBe(false);
  });

  it('nothing held means nothing at 08:00', async () => {
    const { deps, ofKind, state } = await world();
    await advanceTo(deps, at('2026-11-10', '08:15'), NO_FEED);
    expect(ofKind('over_alert')).toHaveLength(0);
    expect(state.flags.heldOverAlert).toBeFalsy();
  });

  // Wed 11 Nov: J SMITH's £200 lands and is not counted, so the reminder is important (task 8.5) and does not use the day.
  it('the daily reminder is opt-in, once a day, and does not use up the daily cap', async () => {
    const w = await world();
    await advanceTo(w.deps, at('2026-11-10', '09:00'), NO_FEED);
    expect(w.ofKind('daily_reminder')).toHaveLength(0);
    await w.say('daily on');
    await advanceTo(w.deps, at('2026-11-11', '09:00'), NO_FEED);
    expect(w.ofKind('daily_reminder')).toHaveLength(1);
    expect(w.state.flags.reminderSentDay).toBe('2026-11-11');
    expect(w.state.flags.lastProactiveDay).not.toBe('2026-11-11');
    await fireDue(w.deps, w.userId, at('2026-11-11', '08:30')); // again: not twice
    expect(w.ofKind('daily_reminder')).toHaveLength(1);
    await advanceTo(w.deps, at('2026-11-11', '21:00'), NO_FEED);
    expect(w.ofKind('eod_rebalance').filter((m) => m.at.startsWith('2026-11-11'))).toHaveLength(1); // reminder + rebalance the same day is fine
  });

  it('puts bills due today or tomorrow in the reminder', async () => {
    const w = await world();
    await w.say('daily on');
    await advanceTo(w.deps, at('2026-11-15', '09:00'), NO_FEED); // Three £18 goes out Sun 15 Nov
    const reminders = w.ofKind('daily_reminder');
    expect(reminders.find((m) => m.at.startsWith('2026-11-14'))!.text).toContain('Three £18 goes out tomorrow.');
    expect(reminders.find((m) => m.at.startsWith('2026-11-15'))!.text).toContain('Three £18 goes out today.');
    expect(reminders.find((m) => m.at.startsWith('2026-11-13'))!.text).not.toContain('Three');
  });

  it('a reminder is not sent to someone who has paused', async () => {
    const w = await world();
    await w.say('daily on');
    await w.say('STOP');
    await advanceTo(w.deps, at('2026-11-12', '09:00'), NO_FEED);
    expect(w.ofKind('daily_reminder')).toHaveLength(0);
  });
});

describe('18:00 bill heads-up', () => {
  // Alex pays Energy £110 on Sat 14 Nov; his week is £283, so it is 39% of it.
  it('sends one two days ahead for a bill that is big next to the week, once', async () => {
    const w = await world({ persona: 'alex' });
    await advanceTo(w.deps, at('2026-11-12', '17:59'), NO_FEED);
    expect(w.ofKind('bill_heads_up')).toHaveLength(0);
    await advanceTo(w.deps, at('2026-11-12', '18:00'), NO_FEED);
    const [h] = w.ofKind('bill_heads_up');
    expect(h.at).toBe(at('2026-11-12', '18:00').toISOString());
    expect(h.text).toContain('Energy £110 goes out on Sat 14 Nov');
    expect(checkMessage(h.text, 'bill_heads_up')).toEqual([]);
    expect(w.state.flags.headsUpSent).toHaveLength(1);
    expect(w.state.flags.lastProactiveDay).toBe('2026-11-12');
    await advanceTo(w.deps, at('2026-11-14', '23:00'), NO_FEED);
    expect(w.ofKind('bill_heads_up')).toHaveLength(1);
  });

  it('stays quiet for a bill under a quarter of the week', async () => {
    const w = await world(); // Sam: Three £18 on Sun 15 Nov, week £230
    await advanceTo(w.deps, at('2026-11-14', '23:00'), NO_FEED);
    expect(w.ofKind('bill_heads_up')).toHaveLength(0);
  });

  it('rides on the 20:30 message when one is coming that evening', async () => {
    const w = await world({ persona: 'alex' });
    // Daily texts switched on after Thursday's 08:30: no morning reminder used Thursday's one message (task 8.5), so the 20:30 one is coming.
    await advanceTo(w.deps, at('2026-11-12', '09:00'), NO_FEED);
    await w.say('daily on');
    await advanceTo(w.deps, at('2026-11-12', '18:30'), NO_FEED);
    expect(w.ofKind('bill_heads_up')).toHaveLength(0);
    await advanceTo(w.deps, at('2026-11-12', '20:30'), NO_FEED);
    const eod = w.ofKind('eod_rebalance').filter((m) => m.at.startsWith('2026-11-12'))[0];
    expect(eod.text).toContain('Heads up: Energy £110 goes out on Sat 14 Nov.');
    expect(w.ofKind('bill_heads_up')).toHaveLength(0);
    expect(checkMessage(eod.text, 'eod_rebalance')).toEqual([]);
    expect(w.state.flags.headsUpSent).toHaveLength(1);
  });

  it('is skipped when the day\'s one proactive message has been used', async () => {
    const w = await world({ persona: 'alex' });
    w.state.flags.lastProactiveDay = '2026-11-12';
    await advanceTo(w.deps, at('2026-11-12', '23:00'), NO_FEED);
    expect(w.ofKind('bill_heads_up')).toHaveLength(0);
    expect(w.state.flags.headsUpSent).toHaveLength(0);
  });

  it('is folded into the Sunday review (no separate message) when the bill is two days after it', async () => {
    const w = await world(); // Rent £850 goes out Tue 1 Dec, two days after Sun 29 Nov
    await advanceTo(w.deps, at('2026-11-29', '18:00'), NO_FEED);
    expect(w.ofKind('bill_heads_up')).toHaveLength(0);
    const reviews = w.ofKind('weekly_review');
    const review = reviews[reviews.length - 1];
    expect(review.at).toBe(at('2026-11-29', '18:00').toISOString());
    expect(review.text).toContain('Rent £850');
    expect(w.state.flags.headsUpSent.some((k) => k.endsWith(':2026-12-01'))).toBe(true);
  });

  it('a heads-up that was waiting for the 20:30 message is still sent if that message turns out not to be due', async () => {
    const w = await world({ persona: 'alex' });
    await advanceTo(w.deps, at('2026-11-12', '09:00'), NO_FEED); // after Thursday's 08:30 (see above)
    await w.say('daily on');
    await advanceTo(w.deps, at('2026-11-12', '18:30'), NO_FEED); // deferred: a 20:30 message was expected
    expect(w.ofKind('bill_heads_up')).toHaveLength(0);
    await w.say('daily off'); // ... and now it is not coming
    await advanceTo(w.deps, at('2026-11-12', '20:30'), NO_FEED);
    const [h] = w.ofKind('bill_heads_up');
    expect(h.at).toBe(at('2026-11-12', '20:30').toISOString());
    expect(h.text).toContain('Energy £110');
    expect(w.ofKind('eod_rebalance').filter((m) => m.at.startsWith('2026-11-12'))).toHaveLength(0);
  });
});

describe('Sunday 18:00 weekly review', () => {
  it('always comes, creates next week\'s plan, and records the streak', async () => {
    const w = await world();
    await advanceTo(w.deps, at('2026-11-15', '17:59'), NO_FEED);
    expect(w.ofKind('weekly_review')).toHaveLength(0);
    await advanceTo(w.deps, at('2026-11-15', '18:00'), NO_FEED);
    const [review] = w.ofKind('weekly_review');
    expect(review.at).toBe(at('2026-11-15', '18:00').toISOString());
    expect(review.text).toContain('Next week: £230');
    expect(checkMessage(review.text, 'weekly_review')).toEqual([]);
    expect(w.state.flags.reviewSentWeek).toBe('2026-11-09');
    expect(w.state.flags.streak).toBe(1); // spent nothing: under budget
    expect(w.state.flags.lastProactiveDay).toBe('2026-11-15');
  });

  it('is sent once a week, even if the same instant fires again', async () => {
    const w = await world();
    await advanceTo(w.deps, at('2026-11-15', '18:00'), NO_FEED);
    await fireDue(w.deps, w.userId, at('2026-11-15', '18:00'));
    expect(w.ofKind('weekly_review')).toHaveLength(1);
  });

  it('builds on the streak from the weeks before, and an over week resets it', async () => {
    const w = await world();
    w.state.flags.streak = 2;
    await advanceTo(w.deps, at('2026-11-15', '18:00'), NO_FEED);
    expect(w.ofKind('weekly_review')[0].text).toContain('3 weeks in a row');
    expect(w.state.flags.streak).toBe(3);

    await advanceTo(w.deps, at('2026-11-17', '12:00'), NO_FEED);
    await afterNewTxns(w.deps, w.userId, [spend('big-2', '2026-11-17', 40000)], { source: 'bank' });
    await advanceTo(w.deps, at('2026-11-22', '18:00'), NO_FEED);
    const second = w.ofKind('weekly_review')[1];
    // (Live findings L9, 19 Nov 2026: £170 over a £230 week is no small overshoot: the figure is said plainly, no "no stress".)
    expect(second.text).toContain('£170 over.');
    expect(second.text).not.toContain('no stress');
    expect(w.state.flags.streak).toBe(0);
  });

  it('offers the leftover for a goal and sets the leftover flow, replacing a stale one', async () => {
    const w = await world();
    await w.say('I want to save £400 for a holiday by March');
    await w.say('1');
    expect(w.state.goals).toHaveLength(1);
    w.state.flow = { type: 'leftover', amount: 100, goalId: 'g_old' };
    await advanceTo(w.deps, at('2026-11-15', '18:00'), NO_FEED);
    const [review] = w.ofKind('weekly_review');
    expect(review.text).toMatch(/Move the £\d+ you didn't spend into Holiday\?/);
    // (Merge M4, MR2b N3: the flow also keeps the week it was offered from and that week's left, so a yes moves only what is left now.)
    expect(w.state.flow).toEqual({ type: 'leftover', amount: expect.any(Number), goalId: w.state.goals[0].id, at: expect.any(String), weekStart: '2026-11-09', left: expect.any(Number) }); // task 4.1 rework: every flow is stamped with when it asked
    expect((w.state.flow as { amount: number }).amount).not.toBe(100);
    const out = await w.say('1');
    expect(out[0].text).toContain('moved into Holiday');
  });

  it('does not ask a second thing when the review already offers the leftover', async () => {
    const w = await world();
    await w.say('I want to save £400 for a holiday by March');
    await w.say('1');
    setStatus(w, { amount_changed: 'queued' });
    await advanceTo(w.deps, at('2026-11-15', '18:00'), NO_FEED);
    expect(w.ofKind('weekly_review')[0].text).not.toContain('Quick one');
    expect(w.state.questions.find((q) => q.kind === 'amount_changed')?.status).toBe('queued');
  });

  it('carries the day\'s queued question when there is no leftover offer', async () => {
    const w = await world();
    setStatus(w, { amount_changed: 'queued' });
    await advanceTo(w.deps, at('2026-11-15', '18:00'), NO_FEED);
    const [review] = w.ofKind('weekly_review');
    expect(review.text).toContain('Quick one: Netflix went from');
    expect((review.text.match(/\?/g) ?? []).length).toBe(1);
    expect(checkMessage(review.text, 'weekly_review')).toEqual([]);
    expect(w.state.questions.find((q) => q.kind === 'amount_changed')?.status).toBe('asked');
    expect(w.state.flags.lastQueuedQuestionDay).toBe('2026-11-15');
  });

  it('is not sent to someone who has paused, and there is no separate 20:30 message on Sunday', async () => {
    const paused = await world();
    await paused.say('STOP');
    await advanceTo(paused.deps, at('2026-11-15', '23:00'), NO_FEED);
    expect(paused.ofKind('weekly_review')).toHaveLength(0);

    const daily = await world();
    await daily.say('daily on');
    await advanceTo(daily.deps, at('2026-11-15', '23:00'), NO_FEED);
    expect(daily.ofKind('weekly_review')).toHaveLength(1);
    expect(daily.ofKind('eod_rebalance').every((m) => !m.at.startsWith('2026-11-15'))).toBe(true);
  });
});

describe('20:30 end-of-day rebalance', () => {
  it('only comes when they went over today or have daily reminders on', async () => {
    const quiet = await world();
    await advanceTo(quiet.deps, at('2026-11-10', '21:00'), NO_FEED);
    expect(quiet.ofKind('eod_rebalance')).toHaveLength(0);

    const over = await world();
    await advanceTo(over.deps, at('2026-11-10', '12:00'), NO_FEED);
    await afterNewTxns(over.deps, over.userId, [spend('o1', '2026-11-10', 6000)], { source: 'bank' });
    await advanceTo(over.deps, at('2026-11-10', '21:00'), NO_FEED);
    const [eod] = over.ofKind('eod_rebalance');
    expect(eod.at).toBe(at('2026-11-10', '20:30').toISOString());
    expect(eod.text).toContain('Today: £60.');
    expect(eod.text).toMatch(/Your new daily amount is \*£\d+\* for the next 5 days\./);
    expect(over.state.flags.eodSentDay).toBe('2026-11-10');
    expect(over.state.flags.lastProactiveDay).toBe('2026-11-10');
  });

  it('comes in the evening for daily reminder users when the morning did not use up the day, but never twice in a day', async () => {
    const w = await world();
    await w.say('daily on');
    await advanceTo(w.deps, at('2026-11-11', '21:00'), NO_FEED);
    // Task 8.5: Mon has no reminder yet; Tue's has nothing important (it is the day's one message); Wed's is important (J SMITH's pay
    // landed and is not counted), so it does not use the day.
    expect(w.ofKind('eod_rebalance').map((m) => m.at.slice(0, 10))).toEqual(['2026-11-09', '2026-11-11']);
    await fireDue(w.deps, w.userId, at('2026-11-11', '20:30'));
    expect(w.ofKind('eod_rebalance')).toHaveLength(2);
  });

  it('is skipped when the day\'s one proactive message has been used (income_landed, a heads-up ...)', async () => {
    const w = await world();
    await w.say('daily on');
    w.state.flags.lastProactiveDay = '2026-11-09';
    await advanceTo(w.deps, at('2026-11-09', '21:00'), NO_FEED);
    expect(w.ofKind('eod_rebalance')).toHaveLength(0);
  });

  it('after the over-the-week alert, no extra evening message (unless they asked for daily texts)', async () => {
    const w = await world();
    await advanceTo(w.deps, at('2026-11-10', '12:00'), NO_FEED);
    await afterNewTxns(w.deps, w.userId, [spend('huge', '2026-11-10', 30000)], { source: 'bank' });
    await advanceTo(w.deps, at('2026-11-12', '21:00'), NO_FEED);
    await afterNewTxns(w.deps, w.userId, [spend('more', '2026-11-12', 2000)], { source: 'bank' });
    await advanceTo(w.deps, at('2026-11-13', '21:00'), NO_FEED);
    expect(w.ofKind('over_alert')).toHaveLength(1);
    expect(w.ofKind('eod_rebalance')).toHaveLength(0);
  });

  it('says it plainly when they are past the week (daily texts on)', async () => {
    const w = await world();
    await advanceTo(w.deps, at('2026-11-10', '12:00'), NO_FEED);
    await w.say('daily on'); // after Tuesday's 08:30: no morning reminder used the day (task 8.5)
    await afterNewTxns(w.deps, w.userId, [spend('huge', '2026-11-10', 30000)], { source: 'bank' });
    await advanceTo(w.deps, at('2026-11-10', '21:00'), NO_FEED);
    expect(w.ofKind('eod_rebalance').at(-1)!.text).toMatch(/You're \*£\d+\* past this week's amount\. Next week starts fresh on Monday\./);
  });

  it('a paused user gets nothing', async () => {
    const w = await world();
    await w.say('daily on');
    await w.say('STOP');
    await advanceTo(w.deps, at('2026-11-10', '21:00'), NO_FEED);
    expect(w.ofKind('eod_rebalance')).toHaveLength(0);
  });
});

describe('queued questions ride on messages that were going out anyway', () => {
  // Sam has two real questions (J SMITH, Netflix); the world starts with both answered.
  async function morning(statuses: Parameters<typeof setStatus>[1]) {
    const w = await world();
    w.state.flags.onboardingQuestionsAsked = 3; // the first chat is over: later questions wait for a message
    await advanceTo(w.deps, at('2026-11-10', '08:00'), NO_FEED);
    setStatus(w, statuses);
    await w.say('daily on');
    return w;
  }

  it('on the daily reminder: marks it asked, once a day', async () => {
    const w = await morning({ amount_changed: 'queued' });
    await advanceTo(w.deps, at('2026-11-10', '09:00'), NO_FEED);
    const [reminder] = w.ofKind('daily_reminder');
    expect(reminder.text).toContain('Quick one: Netflix');
    expect(w.state.questions.find((q) => q.kind === 'amount_changed')?.status).toBe('asked');
    expect(w.state.flags.lastQueuedQuestionDay).toBe('2026-11-10');
    expect(checkMessage(reminder.text, 'daily_reminder')).toEqual([]);
  });

  it('never while a question is already waiting for an answer', async () => {
    const w = await morning({ amount_changed: 'queued', p2p_in: 'asked' });
    await advanceTo(w.deps, at('2026-11-10', '09:00'), NO_FEED);
    expect(w.ofKind('daily_reminder')[0].text).not.toContain('Quick one');
    expect(w.state.questions.find((q) => q.kind === 'amount_changed')?.status).toBe('queued');
  });

  it('not twice in one day, and the next one waits for the next message', async () => {
    const w = await morning({ amount_changed: 'queued', p2p_in: 'queued' });
    // Task 4.1: a bare "2" only answers a question asked in the last OPEN_QUESTION_MS, so it is answered ten minutes after the
    // 08:30 reminder (not twelve hours later, when it would just be noted). Everything the test checks is unchanged.
    // Task 8.5: the week nearly used up makes Tuesday's reminder important, so it does not use the day and the 20:30 message still goes.
    await afterNewTxns(w.deps, w.userId, [spend('most-of-it', MON, 21000)], { source: 'bank' });
    await advanceTo(w.deps, at('2026-11-10', '08:40'), NO_FEED); // reminder (question), sent at 08:30
    expect(w.ofKind('daily_reminder')[0].text).toMatch(/^Morning Sam ☀️ Heads up, this week's money is nearly used up\./);
    expect(w.ofKind('daily_reminder')[0].text).toContain('Quick one: You get about £200 from J SMITH');
    // Answering frees the slot, but the day's one question has been used: the evening message carries none, tomorrow's carries the next.
    await w.say('2');
    await advanceTo(w.deps, at('2026-11-10', '21:00'), NO_FEED); // 20:30
    expect(w.ofKind('eod_rebalance').filter((m) => m.at.startsWith('2026-11-10'))[0].text).not.toContain('Quick one');
    await advanceTo(w.deps, at('2026-11-11', '09:00'), NO_FEED);
    expect(w.ofKind('daily_reminder')[1].text).toContain('Quick one: Netflix');
  });

  it('on the Sunday review too (when it has no leftover offer of its own)', async () => {
    const w = await world();
    await advanceTo(w.deps, at('2026-11-14', '12:00'), NO_FEED);
    setStatus(w, { amount_changed: 'queued' });
    await advanceTo(w.deps, at('2026-11-15', '18:00'), NO_FEED);
    expect(w.ofKind('weekly_review')[0].text).toContain('Quick one: Netflix');
  });
});

describe('quiet hours and the anti-spam rules over longer stretches', () => {
  const PROACTIVE_ONE_A_DAY = ['eod_rebalance', 'weekly_review', 'bill_heads_up', 'income_landed'];
  const UNPROMPTED = ['daily_reminder', 'over_alert', ...PROACTIVE_ONE_A_DAY];

  for (const persona of ['sam', 'priya', 'jay', 'alex'] as PersonaId[]) {
    for (const daily of [false, true]) {
      it(`${persona}, three weeks, daily reminders ${daily ? 'on' : 'off'}`, async () => {
        const w = await world({ persona, settle: false });
        // Answer onboarding by hand so the queued questions flow like a real week.
        for (let i = 0; i < 4; i++) await w.say('1');
        if (daily) await w.say('daily on');
        const start = w.state.outbox.length;
        await advance(w.deps, 21 * 24 * 60);
        const sent = w.state.outbox.slice(start);

        expect(sent.length).toBeGreaterThan(0);
        for (const m of sent) {
          expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
          expect((m.text.match(/\?/g) ?? []).length).toBeLessThanOrEqual(1);
          if (UNPROMPTED.includes(m.kind) || m.text.includes('Quick one:')) {
            expect(isQuietHours(new Date(m.at)), `${m.at} ${m.kind}`).toBe(false);
          }
        }
        const perDay = new Map<string, OutboundMessage[]>();
        for (const m of sent) perDay.set(toIsoDay(new Date(m.at)), [...(perDay.get(toIsoDay(new Date(m.at))) ?? []), m]);
        for (const [day, list] of perDay) {
          expect(list.filter((m) => PROACTIVE_ONE_A_DAY.includes(m.kind)).length, day).toBeLessThanOrEqual(1);
          expect(list.filter((m) => m.text.includes('Quick one:')).length, day).toBeLessThanOrEqual(1);
          expect(list.filter((m) => m.kind === 'daily_reminder').length, day).toBeLessThanOrEqual(1);
        }
        // Three Sundays, three reviews, all at 18:00.
        const reviews = sent.filter((m) => m.kind === 'weekly_review');
        expect(reviews.map((m) => m.at.slice(0, 10))).toEqual(['2026-11-15', '2026-11-22', '2026-11-29']);
        expect(reviews.every((m) => m.at.slice(11, 16) === '18:00')).toBe(true);
        // A reminder only for those who asked for one.
        expect(sent.some((m) => m.kind === 'daily_reminder')).toBe(daily);
      });
    }
  }

  it('is deterministic: the same world gives the same messages', async () => {
    const run = async () => {
      const w = await world({ persona: 'jay', settle: false });
      await w.say('daily on');
      await advance(w.deps, 14 * 24 * 60);
      return w.state.outbox.map((m) => `${m.at} ${m.kind} ${m.text}`);
    };
    expect(await run()).toEqual(await run());
  });

  it('refresh keeps working after a long jump (the week plan rolls forward)', async () => {
    const w = await world();
    await advance(w.deps, 15 * 24 * 60, NO_FEED);
    const snap = refresh(w.state, w.deps.clock.now());
    expect(snap.plan.weekStart).toBe('2026-11-23');
  });
});
