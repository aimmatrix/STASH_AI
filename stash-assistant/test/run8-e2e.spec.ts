// Combined-feature acceptance journeys. All network access remains blocked by test/setup.ts;
// bankWorld injects a fixture bank through the real linking path. Final independent review is separate.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addBankUser, bankWorld } from './support/fakeBank';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { loyaltyOf } from '../src/brain/knowledge';
import { FEATURE_FLAGS } from '../src/features';
import { splitLinkLive } from '../src/split/token';
import { sendUrgent } from '../src/brain/urgent';

const START = '2026-11-11T12:00:00.000Z';
afterEach(() => vi.unstubAllEnvs());
async function journey(on: boolean) {
  for (const flag of FEATURE_FLAGS) vi.stubEnv(flag, on ? '1' : '0');
  for (const key of ['PARALLEL_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY']) vi.stubEnv(key, '');
  const w = await bankWorld({ clock: 'virtual', start: START });
  const state = () => w.store.require(w.userId);
  const say = async (text: string) => (await handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' })).map(m => m.text).join('\n');
  const spent = () => refresh(state(), w.clock.now()).day.spentToday;
  return { ...w, state, say, spent };
}

describe('run 8: all switches on, through the same linked-bank conversation', () => {
  it('remembers loyalty, requires confirmation to forget, and treats an intervening spend as fresh input', async () => {
    const w = await journey(true);
    await w.say("I've got a Clubcard");
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
    expect(await w.say('forget everything')).toContain('Reply yes');
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
    const before = w.spent();
    await w.say('spent £5 cash on lunch');
    expect(w.spent()).toBe(before + 500);
    await w.say('yes');
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
    await w.say('forget everything');
    await w.say('yes');
    expect(loyaltyOf(w.state(), 'clubcard')).toBeUndefined();
    expect(w.spent()).toBe(before + 500);
  });

  it('records an obligation alongside a split without moving or double-counting money; STOP permanently ends its page', async () => {
    const w = await journey(true);
    const before = w.spent();
    expect(await w.say('I owe Jay £20 for dinner')).toContain('When does Jay need it');
    await w.say('today');
    expect(w.state().owes).toMatchObject([{ name: 'Jay', amountMinor: 2000, status: 'open' }]);
    expect(w.spent()).toBe(before);
    await w.say('paid Jay');
    expect(w.state().owes![0].status).toBe('paid');
    expect(w.spent()).toBe(before);
    expect(await w.say('split £60 dinner with Priya and Max')).toMatch(/yes|split/i);
    await w.say('yes');
    expect(w.state().splits).toHaveLength(1);
    expect(w.spent()).toBe(before + 6000); // the newly confirmed bill counts once
    const split = w.state().splits![0];
    expect(splitLinkLive(split, w.clock.now())).toBe(true);
    await w.say('STOP');
    expect(splitLinkLive(w.state().splits![0], w.clock.now())).toBe(false);
    await w.say('START');
    expect(splitLinkLive(w.state().splits![0], w.clock.now())).toBe(false);
    expect(w.state().owes![0].status).toBe('paid');
  });

  it('runway is an answer only, blocked search saves nothing, and another user sees no obligations', async () => {
    const w = await journey(true);
    const before = JSON.stringify({ txns: w.state().txns, plan: w.state().categoryPlan });
    const answer = await w.say("I've got £120 until the 15th");
    expect(answer).toMatch(/£/);
    expect(answer).toMatch(/15 Nov/);
    await w.say('find me a vape under £30');
    expect(w.state().searchUse).toBeUndefined();
    expect(JSON.stringify({ txns: w.state().txns, plan: w.state().categoryPlan })).toBe(before);
    await w.say('I owe Jay £20');
    await w.say('today');
    const otherId = await addBankUser(w, '+447700900456');
    const otherReply = await handleInbound(w.deps, { userId: otherId, text: 'what do I owe', channel: 'simulator' });
    expect(otherReply.map(m => m.text).join(' ')).not.toContain('Jay');
    expect(w.store.require(otherId).owes ?? []).toEqual([]);
    expect(w.state().owes).toMatchObject([{ name: 'Jay', amountMinor: 2000 }]);
  });

  it('expired bank grace blocks new feature mutations and urgent messages, while STOP remains available', async () => {
    const w = await journey(true);
    await w.say('I owe Jay £20');
    await w.say('no rush');
    const s = w.state();
    s.bank!.status = 'needs_relink';
    s.bank!.graceFrom = '2026-11-01';
    w.store.put(s);
    const obligations = JSON.stringify(s.owes);
    const txns = JSON.stringify(s.txns);
    expect(await w.say('I owe Priya £30')).toMatch(/link|bank/i);
    await w.say('spent £5 cash on lunch');
    expect(JSON.stringify(w.state().owes)).toBe(obligations);
    expect(JSON.stringify(w.state().txns)).toBe(txns);
    const count = w.state().outbox.length;
    await sendUrgent(w.deps, w.state(), w.clock.now());
    expect(w.state().outbox).toHaveLength(count);
    await w.say('STOP');
    expect(w.state().profile.paused).toBe(true);
  });
});

it('all switches off: preserves the run-8 baseline without creating owe, split or plan state', async () => {
  const w = await journey(false);
  const before = w.spent();
  for (const text of ['I owe Jay £20', 'split £60 dinner with Priya and Max', "I've got £120 until the 15th", 'turn on automatic budget changes']) await w.say(text);
  expect(w.state().owes ?? []).toEqual([]);
  expect(w.state().splits ?? []).toEqual([]);
  expect(w.state().categoryPlan).toBeUndefined();
  // Reproduced on run-8 base 7ae26dc1: legacy parsing counts the £120 runway
  // sentence as spending when the feature is off. Preserve the required off-mode
  // baseline and expose this existing limit explicitly for final review.
  expect(w.spent()).toBe(before + 12000);
});
