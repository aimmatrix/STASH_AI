// Task 4.4: memory only saves a plan the person is actually making. The sentence table: sentences that SAVE a plan (with the item
// and day saved) and sentences that must save NOTHING and get no plan reply, in both currencies where money appears. Then the
// same rules in the chat (no "I'll text you" reply, no evening text), a flow's answer never saved as a plan, MemoryItem.promised
// always explicit, "forget it", and the transfer question showing the exact amount.
//
// FAIL-SAFE (a user's sentence): when it is not clear the person is GOING to the occasion, nothing is saved and nothing is
// said. A wrongly missed plan costs one evening text; a wrongly saved one sends a text about something that is not happening.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt, toLocalIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import { captureMemories, forgetRequest, isNeverMind, type MemoryItem } from '../src/brain/memory';
import { analyse } from '../src/engine/analyse';
import { formatExact, withCurrency } from '../src/money';
import { mapMonoTxn, type MonoTxn } from '../src/bank/mono';
import { mapTrueLayerTxn, type TlAccountRef, type TlTxn } from '../src/bank/truelayer';
import type { Deps, IsoDay, Txn } from '../src/types';

const MON = '2026-11-09'; // a Monday
const NOW = new Date('2026-11-09T10:00:00Z');

function capture(text: string, memories: MemoryItem[] = []) {
  return { got: captureMemories(memories, text, MON, NOW), memories };
}
const events = (text: string) => capture(text).got.saved.filter((m) => m.kind === 'event');

// ---------------------------------------------------------------------------
// The table: SAVE
// ---------------------------------------------------------------------------
export const SAVE: [text: string, label: string, day: IsoDay][] = [
  ['going out friday', 'Night out', '2026-11-13'],
  ["I'm going out for an event on Friday", 'Night out', '2026-11-13'],
  ['drinks tmrw', 'Drinks', '2026-11-10'],
  ['birthday drinks tomorrow night', 'Birthday plans', '2026-11-10'],
  ['off to a gig this weekend', 'Gig', '2026-11-14'],
  ['wedding on 21 Nov', 'Wedding', '2026-11-21'],
  ['house party on sat', 'Party', '2026-11-14'],
  ["we're going to the match on saturday", 'The match', '2026-11-14'],
  ['dinner with my mum on sunday', 'Meal out', '2026-11-15'],
  ['going to the cinema on thursday', 'Show', '2026-11-12'],
  ['booked a table for dinner friday', 'Meal out', '2026-11-13'],
  ['going to watch the match at the pub on saturday', 'Drinks', '2026-11-14'],
  ['I can\'t wait for the party on saturday', 'Party', '2026-11-14'],
  ['just got paid, going out friday', 'Night out', '2026-11-13'],
  ['leaving do on friday', 'Leaving do', '2026-11-13'],
  ['Jo and I are going out saturday', 'Night out', '2026-11-14'],
  ['drinks with Jo on thursday', 'Drinks', '2026-11-12'],
  ['Me and Jo are going out saturday', 'Night out', '2026-11-14'],
  ['Party on saturday', 'Party', '2026-11-14'],
  ['Dinner with Mum on friday', 'Meal out', '2026-11-13'],
  ['got tickets for a gig on thursday', 'Gig', '2026-11-12'],
  // money in the sentence, both currencies
  ['going out tonight, got about £50 for it', 'Night out', MON],
  ['going out tonight, got about ₦20,000 for it', 'Night out', MON],
  ['what can I spend on my night out tomorrow?', 'Night out', '2026-11-10'],
];

// ---------------------------------------------------------------------------
// The table: NOT a plan (these save nothing)
// ---------------------------------------------------------------------------
export const NOT_PLANS: string[] = [
  // item 1: not going to it
  'cooking dinner tonight',
  'making dinner for my mum tomorrow',
  'watching the game tonight on tv',
  'no drinks for me this weekend',
  'not going out friday',
  'skipping the party on saturday',
  "staying in tonight, no drinks",
  "I'm not going to the wedding on 21 Nov",
  "baking for the party on saturday",
  "hosting a dinner on saturday",
  'playing football on saturday',
  'ordering a takeaway for the match tonight',
  // item 2: the past
  'went out friday',
  'last friday was a great night out',
  'drinks were £25 last friday',
  'drinks were ₦5,000 last friday',
  'dinner cost me £30 on friday',
  'holiday in june cost me 900',
  'we were at the pub on saturday',
  'had drinks on friday',
  'a night out yesterday, going home now',
  // not mine, a question, a habit, a maybe
  'are you going out friday?',
  'my brother is going out friday',
  'I go out every friday',
  'going out friday if I get paid',
  // not sure, not them, a greeting, food at home, a wish
  'maybe going out friday',
  'thinking about going to a gig on friday',
  'wanna go out friday',
  "they're going out friday",
  "Jo's going out saturday",
  'Sarah is having a party on friday',
  'Tom and Ana are going out friday',
  'Mum and Dad are going out friday',
  'happy birthday to my mum today',
  'having pasta for dinner tonight',
  'i watched the game on friday',
  "i can't make it to drinks on friday",
  'we had a leaving do last week',
  'should i go to the party on saturday?',
  // facts that are only wanted
  'i need petrol',
];

describe('the sentence table: what SAVES a plan', () => {
  it('has at least 10 sentences, in both currencies', () => {
    expect(SAVE.length).toBeGreaterThanOrEqual(10);
    expect(SAVE.some(([t]) => t.includes('£'))).toBe(true);
    expect(SAVE.some(([t]) => t.includes('₦'))).toBe(true);
  });
  it.each(SAVE)('"%s" saves %s on %s', (text, label, day) => {
    const saved = events(text);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: 'event', label, day, status: 'active' });
  });
});

describe('the sentence table: what saves NOTHING', () => {
  it('has at least 10 sentences, in both currencies', () => {
    expect(NOT_PLANS.length).toBeGreaterThanOrEqual(10);
    expect(NOT_PLANS.some((t) => t.includes('£'))).toBe(true);
    expect(NOT_PLANS.some((t) => t.includes('₦'))).toBe(true);
  });
  it.each(NOT_PLANS)('"%s" saves nothing', (text) => {
    const { got, memories } = capture(text);
    expect(got.saved).toEqual([]);
    expect(got.cancelled).toEqual([]);
    expect(memories).toEqual([]);
  });
  it('"i need petrol" does not store Drives, but owning a car still does', () => {
    expect(capture('i need petrol').got.saved).toEqual([]);
    expect(capture('i need some diesel for the weekend').got.saved).toEqual([]);
    expect(capture('filled up the car with petrol').got.saved.map((m) => m.label)).toEqual(['Drives']);
    expect(capture('my car needs an MOT').got.saved.map((m) => m.label)).toEqual(['Drives']);
  });
  it('a "no" to a plan that is saved takes it off; a "no" with nothing saved does nothing', () => {
    const memories: MemoryItem[] = [];
    capture('drinks on saturday', memories);
    const off = capture('no drinks for me this weekend', memories);
    expect(off.got.cancelled).toHaveLength(1);
    expect(memories[0].status).toBe('cancelled');
    expect(capture('no drinks for me this weekend').got.cancelled).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// In the chat
// ---------------------------------------------------------------------------
async function setup(startIso = '2026-11-09T10:00:00Z') {
  const store = createStore();
  const clock = createClock(startIso);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { deps, state, say, store };
}
const planReply = (texts: string[]) => texts.some((t) => /🎉|I'll text you|Have a good one|taken it off/.test(t));

describe('in the chat: no plan reply and no evening text', () => {
  it.each([
    'cooking dinner tonight',
    'making dinner for my mum tomorrow',
    'watching the game tonight on tv',
    'no drinks for me this weekend',
    'went out friday',
    'drinks were £25 last friday',
    'holiday in june cost me 900',
    'i need petrol',
  ])('"%s"', async (text) => {
    const { say, state } = await setup();
    const out = await say(text);
    expect(planReply(out.map((m) => m.text)), out.map((m) => m.text).join(' | ')).toBe(false);
    expect(state.memories ?? []).toEqual([]);
  });

  // (Terra fix, 20 Nov 2026, T1#10: "last friday" is a day of the last week: the spend goes on THAT Friday, never today.)
  it('"drinks were £25 last friday" is not logged as today\'s spending and no text goes out on Thursday evening', async () => {
    const { deps, say, state } = await setup();
    const today = toLocalIsoDay(deps.clock.now(), 'Europe/London');
    const out = await say('drinks were £25 last friday');
    expect(out[0].text).not.toContain('Nice, drinks');
    expect(state.txns.filter((t) => t.type === 'cash_manual' && t.date === today)).toEqual([]);
    const sent = await advanceTo(deps, londonAt('2026-11-12', '19:00'), { everyday: false });
    expect(sent.filter((m) => m.kind === 'event_eve')).toEqual([]);
  });

  it('"holiday in june cost me 900" is not logged as today\'s spending', async () => {
    const { say, state } = await setup();
    await say('holiday in june cost me 900');
    expect(state.txns.filter((t) => t.type === 'cash_manual')).toEqual([]);
  });

  it('a real plan still gets its reply and its evening text', async () => {
    const { deps, say } = await setup();
    expect((await say('going out friday'))[0].text).toBe("Nice, night out on Fri 🎉 I'll text you Thu evening with what you can spend on it.");
    const sent = await advanceTo(deps, londonAt('2026-11-12', '18:30'), { everyday: false });
    expect(sent.filter((m) => m.kind === 'event_eve')).toHaveLength(1);
  });
});

describe('a call-off still works while a flow is open', () => {
  const eveSent = async (deps: Deps) => (await advanceTo(deps, londonAt('2026-11-12', '18:30'), { everyday: false })).filter((m) => m.kind === 'event_eve');

  it('goal flow at the name step', async () => {
    const { deps, say, state } = await setup();
    await say('going out friday');
    await say('I want to save £500');
    expect(state.flow).toMatchObject({ type: 'goal', awaiting: 'name' });
    await say('not going out friday anymore');
    expect(state.memories?.[0].status).toBe('cancelled');
    expect(await eveSent(deps)).toEqual([]);
  });

  it('goal flow at the confirm step', async () => {
    const { deps, say, state } = await setup();
    await say('going out friday');
    state.flow = { type: 'goal', awaiting: 'confirm', draft: { name: 'Holiday', target: 50000, targetDate: null }, at: deps.clock.now().toISOString() };
    await say('not going out friday anymore');
    expect(state.memories?.[0].status).toBe('cancelled');
    expect(await eveSent(deps)).toEqual([]);
  });

  it('a leftover offer open', async () => {
    const { deps, say, state } = await setup();
    await say('going out friday');
    state.flow = { type: 'leftover', amount: 5000, goalId: 'g1', at: deps.clock.now().toISOString() };
    await say('not going out friday anymore');
    expect(state.memories?.[0].status).toBe('cancelled');
    expect(await eveSent(deps)).toEqual([]);
  });

  it('but a new plan said inside the flow is still not saved', async () => {
    const { say, state } = await setup();
    await say('I want to save £500');
    await say('going out friday');
    expect(state.memories ?? []).toEqual([]);
  });
});

describe('"no X for me" takes off only the plan it names', () => {
  it.each([
    ['dinner with mum on friday', 'no starter for me at dinner friday', '2026-11-13', '2026-11-12'],
    ['birthday party on saturday', "no drinks for me saturday, I'm driving", '2026-11-14', '2026-11-13'],
    ['wedding on 21 Nov', 'no drinks for me on 21 Nov', '2026-11-21', '2026-11-20'],
  ])('"%s" then "%s" leaves the plan and its evening text', async (plan, no, day, eveDay) => {
    const { deps, say, state } = await setup();
    await say(plan);
    const out = await say(no);
    expect(out.map((m) => m.text).join(' ')).not.toContain('taken it off');
    expect(state.memories?.[0]).toMatchObject({ status: 'active', day });
    const eve = (await advanceTo(deps, londonAt(eveDay, '18:30'), { everyday: false })).filter((m) => m.kind === 'event_eve');
    expect(eve).toHaveLength(1);
  });

  it('"drinks on saturday" then "no drinks for me this weekend" still takes the drinks off', async () => {
    const { say, state } = await setup();
    await say('drinks on saturday');
    expect((await say('no drinks for me this weekend'))[0].text).toBe("No worries, I've taken it off.");
    expect(state.memories?.[0].status).toBe('cancelled');
  });

  // FAIL-SAFE (a call-off): "no ... for me" counts only when the words between are the occasion itself. An idiom ("no worries",
  // "no problem", "no idea") or an answering "No," is not a call-off, so the plan and its evening text stay.
  it.each([
    ['drinks friday', 'No worries, drinks for me friday then', '2026-11-12'],
    ['party on saturday', 'No, the party is for me on saturday', '2026-11-13'],
    ['drinks friday', 'No problem, drinks for me friday is fine', '2026-11-12'],
    ['dinner friday', 'no idea what dinner for me friday will cost', '2026-11-12'],
    ['drinks friday', 'no worries drinks for me friday then', '2026-11-12'],
    ['party on saturday', 'no, party for me saturday', '2026-11-13'],
  ])('"%s" then "%s" is not a call-off: the plan and its evening text stay', async (plan, text, eveDay) => {
    const { deps, say, state } = await setup();
    await say(plan);
    const out = await say(text);
    expect(out.map((m) => m.text).join(' ')).not.toContain('taken it off');
    expect(state.memories?.filter((m) => m.kind === 'event')).toMatchObject([{ status: 'active' }]);
    const eve = (await advanceTo(deps, londonAt(eveDay, '18:30'), { everyday: false })).filter((m) => m.kind === 'event_eve');
    expect(eve).toHaveLength(1);
  });

  it.each([
    ['drinks on friday', 'no drinks for me friday', '2026-11-12'],
    ['party on saturday', 'no party for me saturday', '2026-11-13'],
    ['drinks on friday', 'no more drinks for me this week', '2026-11-12'],
    ['going out friday', 'no more nights out for me', '2026-11-12'],
  ])('"%s" then "%s" names only the occasion: it is taken off', async (plan, text, eveDay) => {
    const { deps, say, state } = await setup();
    await say(plan);
    expect((await say(text))[0].text).toBe("No worries, I've taken it off.");
    expect(state.memories?.filter((m) => m.kind === 'event')).toMatchObject([{ status: 'cancelled' }]);
    const eve = (await advanceTo(deps, londonAt(eveDay, '18:30'), { everyday: false })).filter((m) => m.kind === 'event_eve');
    expect(eve).toEqual([]);
  });

  // FAIL-SAFE (a call-off): "no drinks for me" takes off a Drinks plan only. A night out the person is still going on stays,
  // with its evening text.
  it.each([
    ['going out friday', "no drinks for me friday, I'm driving", '2026-11-12'],
    ['going out friday', 'no drinks for me friday, still coming out though', '2026-11-12'],
    ['going out friday', 'No more drinks for me', '2026-11-12'],
  ])('"%s" then "%s": the night out and its evening text stay', async (plan, text, eveDay) => {
    const { deps, say, state } = await setup();
    await say(plan);
    const out = await say(text);
    expect(out.map((m) => m.text).join(' ')).not.toContain('taken it off');
    expect(state.memories?.filter((m) => m.kind === 'event' && m.label === 'Night out')).toMatchObject([{ status: 'active' }]);
    const eve = (await advanceTo(deps, londonAt(eveDay, '18:30'), { everyday: false })).filter((m) => m.kind === 'event_eve');
    expect(eve).toHaveLength(1);
  });

  // A phone capitalises the first word: an occasion word or "Me" there is never read as another person's name.
  it.each([
    ['party on saturday', "Party's off now", '2026-11-13'],
    ['dinner with mum on friday', 'Dinner is not going ahead friday', '2026-11-12'],
    ['drinks on saturday', 'Drinks are off now', '2026-11-13'],
    ['Jo and I are going out saturday', 'Me and Jo are not going out saturday anymore', '2026-11-13'],
  ])('"%s" then "%s": the plan is cancelled and no evening text goes', async (plan, off, eveDay) => {
    const { deps, say, state } = await setup();
    await say(plan);
    expect(state.memories?.[0].status).toBe('active');
    await say(off);
    expect(state.memories?.[0].status).toBe('cancelled');
    const eve = (await advanceTo(deps, londonAt(eveDay, '18:30'), { everyday: false })).filter((m) => m.kind === 'event_eve');
    expect(eve).toEqual([]);
  });

  it("someone else's \"not going\" does not take off the person's own plan", async () => {
    const { say, state } = await setup();
    await say('going out friday');
    await say("Jo's not going out friday");
    expect(state.memories?.[0].status).toBe('active');
  });
});

// FAIL-SAFE (a call-off): when the person's own words say it is off for them, it is cancelled, even in a message that also says
// someone else is not going; when only someone else is not going (or staying in, or skipping it), the person's plan stays.
describe("a call-off in the person's own words counts even when someone else is named in the same message", () => {
  it.each([
    ['going out with Jo friday', "Jo's not going so I'm not going out friday either", '2026-11-12'],
    ['going out friday', "Jo's not going out friday so I'm staying in", '2026-11-12'],
    ['drinks on friday', "Jo's off sick so drinks are cancelled friday", '2026-11-12'],
    ['dinner with Jo on friday', "Jo's heading home so dinner friday is cancelled", '2026-11-12'],
    ["Sam's party on saturday", "Sam's not having the party saturday anymore, it's cancelled", '2026-11-13'],
    ['going out friday', "she's not going so I'm not going out friday either", '2026-11-12'],
    ['drinks on friday', "they're off sick so drinks are cancelled friday", '2026-11-12'],
    // the person's own "me too", said short
    ['going out friday', "Jo's not going out friday so neither am I", '2026-11-12'],
    ['drinks on friday', "she's off sick friday, so no drinks for me", '2026-11-12'],
    ['going out friday', "Jo's not going out friday and I'm not either", '2026-11-12'],
    // "they" can be the plan itself: "they're off now" is the person calling it off
    ['drinks on friday', "drinks friday? they're off now", '2026-11-12'],
  ])('"%s" then "%s": the plan is cancelled and no evening text goes', async (plan, off, eveDay) => {
    const { deps, say, state } = await setup();
    await say(plan);
    expect(state.memories?.filter((m) => m.kind === 'event')).toMatchObject([{ status: 'active' }]);
    await say(off);
    expect(state.memories?.filter((m) => m.kind === 'event')).toMatchObject([{ status: 'cancelled' }]);
    const eve = (await advanceTo(deps, londonAt(eveDay, '18:30'), { everyday: false })).filter((m) => m.kind === 'event_eve');
    expect(eve).toEqual([]);
  });

  it.each([
    ['going out friday', "Jo's not going out friday", '2026-11-12'],
    ['going out friday', "she's not going out friday", '2026-11-12'],
    ['going out friday', "Jo's staying in friday", '2026-11-12'],
    ['drinks on friday', "Jo's skipping drinks friday", '2026-11-12'],
    ['going out friday', "they're staying in on friday", '2026-11-12'],
    ['drinks on friday', "Jo's bailing on drinks friday", '2026-11-12'],
    ['party on saturday', "she's skipping the party saturday", '2026-11-13'],
  ])('"%s" then "%s" (only someone else is out): the plan and its evening text stay', async (plan, other, eveDay) => {
    const { deps, say, state } = await setup();
    await say(plan);
    const out = await say(other);
    expect(out.map((m) => m.text).join(' ')).not.toContain('taken it off');
    expect(state.memories?.filter((m) => m.kind === 'event')).toMatchObject([{ status: 'active' }]);
    const eve = (await advanceTo(deps, londonAt(eveDay, '18:30'), { everyday: false })).filter((m) => m.kind === 'event_eve');
    expect(eve).toHaveLength(1);
  });

  it("someone else's plan alone still saves nothing, even with a call-off word about them", () => {
    for (const text of ["Jo's going out saturday", "Jo's not going so she's cancelled drinks friday", "they're staying in friday"]) {
      expect(events(text), text).toEqual([]);
    }
  });
});

describe('an answer to a question a flow just asked is never a plan', () => {
  it('answering "What\'s it for?" with "party on saturday" names the goal and saves no Saturday plan', async () => {
    const { deps, say, state } = await setup();
    const ask = await say('I want to save £500');
    expect(ask[0].text).toContain("What's it for?");
    const out = await say('party on saturday');
    expect(out[0].text).toContain('£500 for Party on saturday');
    expect(planReply(out.map((m) => m.text))).toBe(false);
    expect(state.flow).toMatchObject({ type: 'goal', draft: { name: 'Party on saturday' } });
    expect(state.memories ?? []).toEqual([]);
    // No evening text on Friday about a party nobody is having.
    const sent = await advanceTo(deps, londonAt('2026-11-13', '19:00'), { everyday: false });
    expect(sent.filter((m) => m.kind === 'event_eve')).toEqual([]);
  });

  it('the same text with no flow open is a plan', async () => {
    const { say, state } = await setup();
    await say('party on saturday');
    expect(state.memories?.map((m) => m.label)).toEqual(['Party']);
  });

  it('a lasting fact in a flow\'s answer is not saved either', async () => {
    const { say, state } = await setup();
    await say('I want to save £500');
    await say('my car insurance');
    expect(state.memories ?? []).toEqual([]);
  });
});

describe('MemoryItem.promised is explicit wherever a plan is saved', () => {
  it('a plan the reply promised a text for is true; one saved quietly is false (never undefined)', async () => {
    const { say, state } = await setup();
    await say('going out friday');
    await say('what can I spend today? drinks on saturday');
    const events = (state.memories ?? []).filter((m) => m.kind === 'event');
    expect(events.map((m) => [m.label, m.promised])).toEqual([['Night out', true], ['Drinks', false]]);
  });

  it('a plan saved by captureMemories itself starts as not promised', () => {
    expect(events('going out friday')[0].promised).toBe(false);
  });

  it('a re-mention does not change a stored value, and an old item with none still counts as promised', async () => {
    const { say, state } = await setup();
    await say('going out friday');
    const item = state.memories![0];
    await say('what can I spend today? going out friday');
    expect(item.promised).toBe(true);
  });
});

describe('"forget it" with nothing open means never mind', () => {
  it.each(['forget it', 'Forget it.', 'forget about it', 'ok forget it', 'no, forget it please'])('"%s" deletes nothing and says one short line', async (text) => {
    const { say, state } = await setup();
    await say('going out friday');
    await say('just got back from uni');
    const out = await say(text);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("No problem, I've left everything as it is.");
    expect(state.memories?.every((m) => m.status === 'active')).toBe(true);
  });

  it('with nothing saved it is the same one line', async () => {
    const { say } = await setup();
    expect((await say('forget it'))[0].text).toBe("No problem, I've left everything as it is.");
  });

  it('naming the thing still removes it', async () => {
    const { say, state } = await setup();
    await say('going out friday');
    expect((await say('forget the night out'))[0].text).toBe('Done, forgotten.');
    // Run 9 task 24.1: forget DELETES the plan (it used to stay, marked forgotten).
    expect(state.memories ?? []).toHaveLength(0);
  });

  it('the matchers: a bare "forget it" is never mind, anything naming something is a forget', () => {
    expect(isNeverMind('forget it')).toBe(true);
    expect(isNeverMind('forget the drinks')).toBe(false);
    expect(isNeverMind('forget everything')).toBe(false);
    const memories: MemoryItem[] = [];
    capture('going out friday', memories);
    expect(forgetRequest(memories, 'forget it', NOW)).toBeNull();
    expect(memories[0].status).toBe('active');
  });
});

describe('the memory list wording', () => {
  it('tells the person how to remove one', async () => {
    const { say } = await setup();
    await say('drinks tmrw');
    expect((await say('what do you remember about me?'))[0].text).toBe("Here's what I know:\n\n• Drinks tomorrow\n\nTo remove one, say forget and what it is."); // (quality push: list layout)
  });
});

// ---------------------------------------------------------------------------
// The transfer question shows the exact amount (the answer is kept for that amount)
// ---------------------------------------------------------------------------
const CUR: TlAccountRef = { id: 'cur', card: false };
function tlRow(id: string, day: IsoDay, description: string, pounds: number): TlTxn {
  return {
    transaction_id: id, timestamp: `${day}T10:00:00Z`, description, amount: Math.abs(pounds), currency: 'GBP',
    transaction_type: pounds < 0 ? 'DEBIT' : 'CREDIT', transaction_category: 'TRANSFER',
  };
}
function monoRow(id: string, day: IsoDay, narration: string, naira: number): MonoTxn {
  return { id, narration, amount: Math.round(Math.abs(naira) * 100), type: naira < 0 ? 'debit' : 'credit', date: `${day}T10:00:00Z` };
}
const ownOrSpend = (txns: Txn[]) => analyse({ txns, asOf: '2026-11-12', rules: [] }).questions.filter((q) => q.kind === 'own_or_spend');

describe('the own-account-or-spending question shows the amount to the penny', () => {
  it('£150.50 is "£150.50", not "£151"', () => {
    const qs = ownOrSpend([mapTrueLayerTxn(tlRow('u1', '2026-11-10', 'TO MARCUS', -150.5), [], CUR)]);
    expect(qs).toHaveLength(1);
    expect(qs[0].prompt).toBe('Was the £150.50 to MARCUS your own account, or spending?');
  });
  it('£1,234.56 and a whole £150 keep their form', () => {
    expect(ownOrSpend([mapTrueLayerTxn(tlRow('u2', '2026-11-10', 'TO MARCUS', -1234.56), [], CUR)])[0].prompt).toBe('Was the £1,234.56 to MARCUS your own account, or spending?');
    expect(ownOrSpend([mapTrueLayerTxn(tlRow('u3', '2026-11-10', 'TO MARCUS', -150), [], CUR)])[0].prompt).toBe('Was the £150 to MARCUS your own account, or spending?');
  });
  it('naira uses the exact form too (whole naira with commas)', () => {
    const qs = withCurrency('NGN', () => ownOrSpend([mapMonoTxn(monoRow('n1', '2026-11-10', 'TRANSFER TO MARCUS', -150500), [])]));
    expect(qs).toHaveLength(1);
    expect(qs[0].prompt).toBe(`Was the ${withCurrency('NGN', () => formatExact(15050000))} to MARCUS your own account, or spending?`);
    expect(qs[0].prompt).toContain('₦150,500');
  });
});
