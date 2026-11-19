// The memory brain next to the product rules it must not break: naira, the trial, pausing, one
// proactive message a day, quiet hours, and the number guard on shorter replies.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import { buildChatContext, refresh } from '../src/brain/context';
import { guardReply, shortenReply } from '../src/brain/guard';
import { FakeLlm } from '../src/brain/llm';
import type { Deps, LlmClient } from '../src/types';

async function setup(llm: LlmClient | null = null) {
  const store = createStore();
  const clock = createClock('2026-11-09T10:00:00Z');
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { deps, state, say };
}

const FRIDAY_EVE = () => londonAt('2026-11-12', '18:30');

describe('evening-before event text and the product rules', () => {
  it('uses the user\'s currency: a naira user sees ₦, never £', async () => {
    const { deps, state, say } = await setup();
    state.profile.currency = 'NGN';
    await say("I'm going out on Friday");
    const eve = (await advanceTo(deps, FRIDAY_EVE(), { everyday: false })).filter((m) => m.kind === 'event_eve');
    expect(eve).toHaveLength(1);
    expect(eve[0].text).toContain('₦');
    expect(eve[0].text).not.toContain('£');
  });

  it('sends nothing to a paused user, and nothing after an unpaid trial has ended', async () => {
    const paused = await setup();
    await paused.say('going out friday');
    paused.state.profile.paused = true;
    expect((await advanceTo(paused.deps, FRIDAY_EVE(), { everyday: false })).filter((m) => m.kind === 'event_eve')).toEqual([]);

    const ended = await setup();
    await ended.say('going out friday');
    ended.state.profile.trialEndsAt = '2026-11-10T00:00:00.000Z';
    delete ended.state.profile.paidAt;
    expect((await advanceTo(ended.deps, FRIDAY_EVE(), { everyday: false })).filter((m) => m.kind === 'event_eve')).toEqual([]);
  });

  it('is the day\'s one proactive message: not sent when one already went today, and it replaces the rebalance', async () => {
    const used = await setup();
    await used.say('going out friday');
    used.state.flags.lastProactiveDay = '2026-11-12';
    expect((await advanceTo(used.deps, FRIDAY_EVE(), { everyday: false })).filter((m) => m.kind === 'event_eve')).toEqual([]);

    const fresh = await setup();
    await fresh.say('going out friday');
    const sent = await advanceTo(fresh.deps, londonAt('2026-11-12', '21:00'), { everyday: false });
    expect(sent.filter((m) => ['event_eve', 'bill_heads_up', 'eod_rebalance'].includes(m.kind)).map((m) => m.kind)).toEqual(['event_eve']);
  });

  it('only ever goes at 18:00 London: nothing in quiet hours (21:30 to 08:00)', async () => {
    const { deps, say } = await setup();
    await say('going out friday');
    const sent = await advanceTo(deps, londonAt('2026-11-13', '09:00'), { everyday: false });
    for (const m of sent.filter((x) => x.kind === 'event_eve')) expect(m.at.slice(11, 16)).toBe('18:00');
  });

  it('asks nothing: the one-line plan reply and the evening text carry no question', async () => {
    const { deps, say } = await setup();
    const [plan] = await say('going out friday');
    expect(plan.text).not.toContain('?');
    const eve = (await advanceTo(deps, FRIDAY_EVE(), { everyday: false })).find((m) => m.kind === 'event_eve');
    expect(eve?.text).not.toContain('?');
  });
});

describe('shorter replies never let a model-made number through', () => {
  it('shortening only removes whole sentences, so it cannot add a figure', async () => {
    const { state } = await setup();
    // Quality push (17 Nov 2026): the 40-word cut is the 'short' length now (a person who asked for short replies).
    const ctx = { ...buildChatContext(state, refresh(state, new Date('2026-11-09T10:00:00Z'))), replyDetail: 'short' as const };
    // Task 4.3: three sentences at most (more is rejected, not cut); this one is still far over 40 words, so the cut happens.
    const long = `You have £230 this week. ${'That is plenty for a quiet one so enjoy it and do not worry about the rest of the week at all. '.repeat(2)}`.trim();
    const v = guardReply(long, ctx);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.text.startsWith('You have £230 this week.')).toBe(true);
      expect(v.text.split(/\s+/).length).toBeLessThanOrEqual(40);
      expect(v.text.endsWith('.')).toBe(true);
      expect(v.text.match(/£\d+/g)).toEqual(['£230']);
    }
    expect(shortenReply('A. B.')).toBe('A. B.');
  });

  it('a figure the engine did not give is still refused before any shortening', async () => {
    const { state } = await setup();
    const ctx = buildChatContext(state, refresh(state, new Date('2026-11-09T10:00:00Z')));
    expect(guardReply('You have £777 this week.', ctx).ok).toBe(false);
    // Task 4.3: one long sentence after it (not thirty short ones, which would now be refused for length), so the figure is what is refused.
    const wordy = guardReply(`You have £777 this week. ${'Fine and well '.repeat(15)}done.`, ctx);
    expect(!wordy.ok && wordy.reason).toContain('£777');
  });

  it('a wordy model answer in the chat is cut to whole sentences and still passes the guard', async () => {
    // Quality push (17 Nov 2026): the default length is 'normal' (70 words, 6 sentences); this answer is 5 sentences and over 70 words.
    const llm = new FakeLlm({ reply: `You have £230 this week. ${'Treat yourself and enjoy it a lot, you have plenty of room for it this week without worrying. '.repeat(4)}`.trim() });
    const { say } = await setup(llm);
    const out = await say('is it normal to want a takeaway tonight?'); // (hardening round 4: an afford answer no longer calls a model, so an open question reaches it)
    expect(out).toHaveLength(1);
    expect(out[0].text.split(/\s+/).length).toBeLessThanOrEqual(70);
    expect(out[0].text.split(/\s+/).length).toBeGreaterThan(40);
    expect(out[0].text.startsWith('You have £230 this week.')).toBe(true);
  });
});
