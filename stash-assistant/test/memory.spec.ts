import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import { shortenReply, MAX_REPLY_WORDS } from '../src/brain/guard';
import { captureMemories, eventRoom, parseEventDay, type MemoryItem } from '../src/brain/memory';
import type { Deps } from '../src/types';

const MON = '2026-11-09'; // a Monday
const NOW = new Date('2026-11-09T10:00:00Z');

function capture(text: string, today = MON, memories: MemoryItem[] = []) {
  const got = captureMemories(memories, text, today, NOW);
  return { got, memories };
}

describe('what Stash remembers', () => {
  it('"going out for an event on Friday" is a plan on Friday', () => {
    const { got } = capture("I'm going out for an event on Friday");
    expect(got.saved).toHaveLength(1);
    expect(got.saved[0]).toMatchObject({ kind: 'event', day: '2026-11-13', status: 'active' });
    expect(got.eventOnly).toBe(true);
  });

  it.each([
    ['drinks tmrw', '2026-11-10', 'Drinks'],
    ['birthday drinks tomorrow night', '2026-11-10', 'Birthday plans'],
    ['off to a gig this weekend', '2026-11-14', 'Gig'],
    ['going out tonight', MON, 'Night out'],
    ['wedding on 21 Nov', '2026-11-21', 'Wedding'],
    ['house party on sat', '2026-11-14', 'Party'],
  ])('%s', (text, day, label) => {
    const { got } = capture(text);
    expect(got.saved[0]).toMatchObject({ kind: 'event', day, label });
  });

  it.each([
    'are you going out friday?',
    'my brother is going out friday',
    'I go out every friday',
    'spent £20 on drinks tonight',
    'went out last night',
    'going out friday if I get paid',
    'I sat on the sofa all day',
    'back from the gym, knackered',
    'how much is a ps5',
  ])('nothing saved for "%s"', (text) => {
    const { got } = capture(text);
    expect(got.saved.filter((m) => m.kind === 'event')).toEqual([]);
  });

  it('"what can I spend on my night out tomorrow?" is a question AND their plan', () => {
    const { got } = capture('what can I spend on my night out tomorrow?');
    expect(got.saved[0]).toMatchObject({ kind: 'event', day: '2026-11-10' });
    expect(got.eventOnly).toBe(false);
  });

  it('"just got back from university" keeps the lasting fact, not the trip', () => {
    const { got } = capture('just got back from university');
    expect(got.saved).toEqual([expect.objectContaining({ kind: 'fact', key: 'fact:student', label: 'University student' })]);
  });

  it.each([
    ['my shift ran late', 'fact:shifts'],
    ['filled up the car with petrol', 'fact:car'],
    ['my dog needs food', 'fact:pet'],
    ['I live with my parents', 'fact:home'],
  ])('fact from "%s"', (text, key) => {
    expect(capture(text).got.saved.map((m) => m.key)).toContain(key);
  });

  it.each(['my sister is at uni', 'when I was at uni I ate pasta', 'do you know about uni discounts?'])('no fact from "%s"', (text) => {
    expect(capture(text).got.saved).toEqual([]);
  });

  it('a re-mention does not duplicate; calling it off takes it off', () => {
    const memories: MemoryItem[] = [];
    capture('going out friday', MON, memories);
    capture('going out on friday', MON, memories);
    expect(memories.filter((m) => m.status === 'active')).toHaveLength(1);
    const off = capture('not going out friday anymore', MON, memories);
    expect(off.got.cancelled).toHaveLength(1);
    expect(memories[0].status).toBe('cancelled');
  });
});

describe('parseEventDay', () => {
  it('weekend on a Sunday is today; next weekend is the one after', () => {
    expect(parseEventDay('out this weekend', '2026-11-15')).toEqual({ day: '2026-11-15', endDay: '2026-11-15' });
    expect(parseEventDay('out next weekend', MON)).toEqual({ day: '2026-11-21', endDay: '2026-11-22' });
  });
  it('a far-off or vague date is not a plan day', () => {
    expect(parseEventDay('party next summer', MON)).toBeNull();
    expect(parseEventDay('party in March', MON)).toBeNull();
  });
});

describe('eventRoom: the usual day and a one-off stretch', () => {
  it('stretches from the other days, each keeping at least 60% of a normal day', () => {
    const r = eventRoom(10000, 5)!; // £100 over 5 days
    expect(r.usual).toBe(2000);
    expect(r.othersEach! * r.otherDays + r.stretch).toBeLessThanOrEqual(10000);
    expect(r.othersEach).toBeGreaterThanOrEqual(1200);
    expect(r.stretch).toBeGreaterThan(r.usual);
  });
  it('the last day of the week gets what is left; nothing left is null; little room means no second number', () => {
    expect(eventRoom(3000, 1)).toEqual({ usual: 3000, stretch: 3000, othersEach: null, otherDays: 0 });
    expect(eventRoom(0, 3)).toBeNull();
    const tight = eventRoom(900, 3)!;
    expect(tight.stretch).toBe(tight.usual);
  });
});

describe('shortenReply', () => {
  it('keeps whole sentences up to the word cap', () => {
    const long = `You've got £20 today. ${'That should be plenty for a quiet one. '.repeat(6)}`;
    const out = shortenReply(long)!;
    expect(out.startsWith("You've got £20 today.")).toBe(true);
    expect(out.split(/\s+/).length).toBeLessThanOrEqual(MAX_REPLY_WORDS);
  });
  it('rejects a single run-on sentence', () => {
    expect(shortenReply(`${'word '.repeat(80)}.`)).toBeNull(); // (quality push: over the 70-word default)
  });
});

describe('in the chat', () => {
  async function setup(startIso = '2026-11-09T10:00:00Z') {
    const store = createStore();
    const clock = createClock(startIso);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const state = store.require(userId);
    for (const q of state.questions) q.status = 'skipped';
    const say = async (text: string) => {
      const out = await handleInbound(deps, { userId, text, channel: 'simulator' });
      for (const m of out) expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
      return out;
    };
    return { deps, state, say, store, userId };
  }

  it('a plan gets one short line saying when Stash will be back, then the evening-before text', async () => {
    const { deps, say, state } = await setup();
    const out = await say("I'm going out for an event on Friday");
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("Nice, night out on Fri 🎉 I'll text you Thu evening with what you can spend on it.");
    expect(out[0].text.split(/\s+/).length).toBeLessThanOrEqual(20);

    const sent = await advanceTo(deps, londonAt('2026-11-12', '18:30'), { everyday: false });
    const eve = sent.filter((m) => m.kind === 'event_eve');
    expect(eve).toHaveLength(1);
    expect(eve[0].text).toMatch(/^Night out tomorrow 🎉 Your usual day is £\d+\./);
    expect(eve[0].text).toMatch(/As a one-off you could go up to £\d+, and the other 2 days get £\d+ each\.$/);
    expect(eve[0].at.startsWith('2026-11-12T18:00')).toBe(true);
    // Never twice, and no 20:30 rebalance on top of it.
    const later = await advanceTo(deps, londonAt('2026-11-13', '09:00'), { everyday: false });
    expect(later.filter((m) => m.kind === 'event_eve' || m.kind === 'eod_rebalance')).toEqual([]);
    expect(state.memories?.[0].nudgedAt).toBeDefined();
  });

  it('a plan for tonight gets the figures straight away', async () => {
    const { say } = await setup();
    const [m] = await say('going out tonight');
    expect(m.text).toMatch(/^Have a good one 🎉 Today's £\d+\./);
  });

  it('a plan in the middle of another question is remembered quietly', async () => {
    const { say, state } = await setup();
    const out = await say('what can I spend today? going out friday');
    expect(out).toHaveLength(1);
    expect(out[0].text).not.toContain('🎉');
    expect(state.memories?.some((m) => m.kind === 'event' && m.day === '2026-11-13')).toBe(true);
  });

  it('what do you remember / forget', async () => {
    const { say } = await setup();
    await say('just got back from uni');
    await say('drinks tmrw');
    const [list] = await say('what do you remember about me?');
    // Quality push (17 Nov 2026): the shared list layout (copy/memory.ts rememberedList).
    expect(list.text).toBe("Here's what I know:\n\n• Drinks tomorrow\n• University student\n\nTo remove one, say forget and what it is.");
    expect((await say('forget the drinks'))[0].text).toBe('Done, forgotten.');
    expect((await say('what do you know about me'))[0].text).toBe("Here's what I know:\n\n• University student\n\nTo remove one, say forget and what it is.");
    expect((await say('forget everything'))[0].text).toBe('Done, forgotten.');
  });

  it('calling it off gets a short ack and no evening text', async () => {
    const { deps, say } = await setup();
    await say('party on thursday');
    expect((await say('party is cancelled'))[0].text).toBe("No worries, I've taken it off.");
    const sent = await advanceTo(deps, londonAt('2026-11-11', '19:00'), { everyday: false });
    expect(sent.filter((m) => m.kind === 'event_eve')).toEqual([]);
  });

  it('a Monday plan rides on the Sunday review', async () => {
    const { deps, say } = await setup('2026-11-14T10:00:00Z');
    await say('drinks on monday');
    const sent = await advanceTo(deps, londonAt('2026-11-15', '18:30'), { everyday: false });
    const review = sent.find((m) => m.kind === 'weekly_review');
    expect(review?.text).toMatch(/Drinks tomorrow 🎉/);
  });
});
