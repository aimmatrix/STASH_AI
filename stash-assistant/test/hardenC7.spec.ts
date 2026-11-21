// Hardening C7 (UX-1) and C8 (UX-5, rig T2): a late "yes" says the question timed out; "cancel" closes a waiting question, never billing.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { londonAt } from '../src/clock';
import { TIMED_OUT, DROPPED } from '../src/copy/interrupt';
import { chat } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

describe('C7: a late yes', () => {
// (Owner test, 21 Nov 2026, brain/shelf.ts: a late answer to the question that is still the last thing said answers it, up to SHELF_KEEP_MS.)
  it.each(['yes', '1'])('"%s" an hour after a goal proposal, nothing said since: the goal starts (owner, 21 Nov)', async (text) => {
    const w = await chat();
    await w.say('save £500 for a bike by March');
    w.clock.set(londonAt('2026-11-10', '13:30').toISOString());
    expect(await w.say(text)).not.toEqual([TIMED_OUT]);
    expect(w.s().goals).toHaveLength(1);
  });
  it.each(['yes', '1'])('"%s" more than a day after a goal proposal: timed out, nothing saved', async (text) => {
    const w = await chat();
    await w.say('save £500 for a bike by March');
    w.clock.set(londonAt('2026-11-11', '14:30').toISOString());
    expect(await w.say(text)).toEqual([TIMED_OUT]);
    expect(w.s().goals).toEqual([]);
  });
  it('a stray yes with no question before it is just noted', async () => {
    const w = await chat();
    await w.say('spent £5 on coffee');
    expect((await w.say('yes'))[0]).not.toBe(TIMED_OUT);
  });
});

describe('C8: cancel closes the waiting question', () => {
  it('rig T2: "cancel" after Stash asked who a split is with', async () => {
    const w = await chat({ switches: ['SPLIT_ENABLED'] });
    await w.say('split £90 three ways');
    expect(await w.say('cancel')).toEqual([DROPPED]);
    expect(w.s().splitAsk).toBeUndefined();
  });
  it('with nothing waiting, "cancel" is still the billing answer', async () => {
    const w = await chat();
    expect((await w.say('cancel'))[0]).not.toBe(DROPPED);
  });
});
