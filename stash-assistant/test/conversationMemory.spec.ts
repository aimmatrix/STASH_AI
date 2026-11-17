// Conversation memory (15 Nov 2026): a reply to Stash's own question is read against what the person asked before it.
// Seen live: "Is it a smart move for me to go to Dubai in 3 weeks?" -> "What's the plan cost-wise?" -> "It costs £1000" got
// "Thanks. I haven't counted £1,000 as spending." because the rules read "costs £1000" alone. Now it is the trip's price.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound, OPEN_QUESTION_MS } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import type { Deps, OutboundMessage } from '../src/types';

const START = '2026-11-09T10:00:00Z'; // a Monday

async function world(llm: Deps['llm'] = null) {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  for (const q of store.require(userId).questions) q.status = 'skipped';
  const say = (text: string): Promise<OutboundMessage[]> => handleInbound(deps, { userId, text, channel: 'simulator' });
  const ask = (text: string) => deps.send(userId, 'reply', text);
  const txns = () => store.require(userId).txns.length;
  return { store, clock, deps, userId, say, ask, txns };
}

const AFFORD = /would leave you|would use up|more than the|already used/;

describe('a price given after Stash asks back about the person\'s question', () => {
  it('Dubai: "It costs £1000" is the trip\'s price (afford answer), not "haven\'t counted"', async () => {
    const w = await world();
    await w.say('Is it a smart move for me to go to Dubai in 3 weeks');
    await w.ask("What's the plan cost-wise?");
    const before = w.txns();
    const out = await w.say('It costs £1000');
    expect(out).toHaveLength(1);
    expect(out[0].text).not.toMatch(/haven't counted/);
    expect(out[0].text).toMatch(AFFORD);
    expect(out[0].text).toMatch(/^A £1,000 Dubai trip in 3 weeks is about £334 a week, more than the £\d+ you have to spend each week\. You've got £\d+ left today and £\d+ this week\. It's your call\.$/); // (round 5, R4-T1 SPEND-21: what is left now is said too)
    expect(w.txns()).toBe(before);
  });

  it('a bare "about £1000" works the same', async () => {
    const w = await world();
    await w.say('Should I go to Dubai in 3 weeks?');
    await w.ask('How much would it cost?');
    expect((await w.say('about £1000'))[0].text).toMatch(AFFORD);
  });

  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20) changed this: whether a price fits is the code's answer, with its figures; the
  // model is never asked it ("That fits this week." with no figure was a model reply).
  it('a fitting price is answered by the code with its figures; the model is not asked', async () => {
    const llm = new FakeLlm({ reply: 'That fits this week.' });
    const w = await world(llm);
    await w.say('Can I go to Brighton this weekend?');
    await w.ask('How much is it?');
    const calls = llm.replyCalls.length;
    const out = await w.say("it's £5");
    expect(out[0].text).not.toContain('That fits this week.');
    expect(out[0].text).toMatch(/£5 .*left today.*\*£[\d,]+\* for the rest of the week/);
    expect(llm.replyCalls).toHaveLength(calls);
  });

  it('money they HAVE ("I\'ve got £1000 saved") is not taken as the price', async () => {
    const w = await world();
    await w.say('Is it a smart move to go to Dubai in 3 weeks?');
    await w.ask("What's the plan cost-wise?");
    expect((await w.say("I've got £1000 saved"))[0].text).not.toMatch(AFFORD);
  });

  it('with no earlier question from the person, "£650" after a Stash question is still just noted', async () => {
    const w = await world();
    await w.ask('How much is your rent?');
    expect((await w.say('£650'))[0].text).toBe("Thanks. I haven't counted £650 as spending.");
  });

  it('a stale ask-back (over 30 minutes) is not joined up', async () => {
    const w = await world();
    await w.say('Is it a smart move to go to Dubai in 3 weeks?');
    await w.ask("What's the plan cost-wise?");
    w.clock.advanceMinutes(OPEN_QUESTION_MS / 60_000 + 1);
    expect((await w.say('It costs £1000'))[0].text).not.toMatch(AFFORD);
  });
});

describe('a worded reply to Stash\'s ask-back', () => {
  it('goes to the model with the thread, not a "did you mean" menu', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'No worries, tell me once you know.' });
    const w = await world(llm);
    await w.say('Is it a smart move for me to go to Dubai in 3 weeks?');
    await w.ask("What's the plan cost-wise?");
    const out = await w.say('not sure yet');
    expect(out[0].text).toBe('No worries, tell me once you know.');
    expect(out[0].text).not.toMatch(/Did you mean/);
    expect(llm.replyCalls.at(-1)!.ctx.recent.map((r) => r.text)).toContain('Is it a smart move for me to go to Dubai in 3 weeks?');
  });
});

describe('15 Nov fixes from the use-case run', () => {
  it('a price quoted with no question before it is never logged ("It costs £1000", "the ticket costs £60")', async () => {
    const w = await world();
    const before = w.txns();
    expect((await w.say('It costs £1000'))[0].text).toBe("Thanks. I haven't counted £1,000 as spending.");
    expect((await w.say('the ticket costs £60'))[0].text).toMatch(/haven't counted/);
    expect((await w.say("it'll cost about £900"))[0].text).toMatch(/haven't counted/);
    expect(w.txns()).toBe(before);
  });

  it('a past price or "cost me" is still logged', async () => {
    const w = await world();
    const before = w.txns();
    await w.say('lunch cost me £12');
    expect(w.txns()).toBe(before + 1);
  });

  it('a trip weeks away that fits says what it would leave each week', async () => {
    const w = await world();
    await w.say('Can I go to Paris in 4 weeks?');
    await w.ask('How much is it?');
    expect((await w.say('£200'))[0].text).toMatch(/^A £200 Paris trip in 4 weeks is about £50 a week, which would leave you \*?£\d+\*? a week to spend\. You've got £\d+ left today and £\d+ this week\.$/); // (round 5, R4-T1 SPEND-21)
  });

  it('a monthly cost is checked against each week', async () => {
    const w = await world();
    await w.say('Can I afford a gym membership?');
    await w.ask('How much is it?');
    expect((await w.say('£40 a month'))[0].text).toMatch(/^£40 a month is about £10 a week, which would leave you/);
  });

  it('loose prices: "about a grand", "around £900ish", parts added up', async () => {
    for (const [reply, figure] of [['about a grand', '£1,000'], ['around £900ish', '£900'], ['flights £400 and hotel £600', '£1,000']]) {
      const w = await world();
      await w.say('Can I go to Rome in 4 weeks?');
      await w.ask('How much would it cost?');
      const before = w.txns();
      const text = (await w.say(reply))[0].text;
      expect(text, reply).toMatch(/more than the|would leave you|already used/);
      expect(text, reply).toContain(figure);
      expect(w.txns()).toBe(before);
    }
  });

  it('a range or choice ("£800 or £1000") is not added up', async () => {
    const w = await world();
    await w.say('Can I afford a new phone?');
    await w.ask('How much would it cost?');
    expect((await w.say('£800 or £1000'))[0].text).not.toContain('£1,800');
  });

  it('Bugbot #254: a length of time is not a recurring cost ("£1000 for a week" is a one-off, spread to the trip)', async () => {
    const w = await world();
    await w.say('Should I go to Dubai in 3 weeks?');
    await w.ask('How much would it cost?');
    const text = (await w.say('£1000 for a week'))[0].text;
    expect(text).toMatch(/^A £1,000 Dubai trip in 3 weeks is about £334 a week/);
    expect(text).not.toMatch(/£1,000 a week/);
  });

  it('Bugbot #254: a unit price ("£40 each", "£80 a night") is not taken as the whole cost', async () => {
    for (const reply of ['£40 each', '£80 a night', '£25 per person']) {
      const w = await world();
      await w.say('Can I afford concert tickets?');
      await w.ask('How much are they?');
      const before = w.txns();
      const text = (await w.say(reply))[0].text;
      expect(text, reply).not.toMatch(/would leave you|more than the|already used/);
      expect(w.txns(), reply).toBe(before);
    }
  });

  it('Bugbot #254 round 2: "each month" is a cadence, a total that names a ticket is a total, "or so" is one figure', async () => {
    const cases: [string, RegExp][] = [
      ['£40 each month', /^£40 a month is about £10 a week/],
      ['£120 for a ticket', /£120|more than the|would leave you|already used/],
      ['£1000 or so', /more than the|would leave you|already used/],
    ];
    for (const [reply, want] of cases) {
      const w = await world();
      await w.say('Can I afford concert tickets?');
      await w.ask('How much are they?');
      expect((await w.say(reply))[0].text, reply).toMatch(want);
    }
  });

  it('Bugbot #254 round 3: a hedged choice is not added up; unit prices in other words are not totals', async () => {
    for (const reply of ['£800 or maybe £1000', '40 quid each', 'about £40ish each', '50 pounds a pop']) {
      const w = await world();
      await w.say('Can I afford concert tickets?');
      await w.ask('How much are they?');
      const text = (await w.say(reply))[0].text;
      expect(text, reply).not.toMatch(/£1,800|would leave you|more than the|already used/);
    }
  });
});
