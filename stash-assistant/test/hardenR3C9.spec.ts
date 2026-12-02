// Hardening C9 (PLAN section 5; UX-2, UX-3, UX-4, UX-16), finished in round 3: sign-up answers help and safety at the bank-link step,
// says when reading the bank is slow, starts a goal only for goal-like text, takes skip or later at the reminders question, and gives
// the week's figure with the bank digest, before the goal question.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import * as lc from '../src/copy/linking';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink, READING_SLOW_MS } from '../src/brain/linking';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const START = '2026-11-09T09:00:00Z';

async function signUp() {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  const link = async () => {
    const linked = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
    const before = store.require(userId).outbox.length;
    await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
    return store.require(userId).outbox.slice(before).map((m) => m.text);
  };
  return { store, clock, deps, userId, say, link, s: () => store.require(userId) };
}

describe('C9 / UX-2: the bank-link step', () => {
  it('"help" gets what Stash does and the next step', async () => {
    const w = await signUp();
    expect(await w.say('help')).toEqual([lc.LINK_HELP]);
  });
  it.each(['is this safe?', 'is it secure', 'can you take my money'])('"%s" gets the safety line', async (text) => {
    const w = await signUp();
    expect(await w.say(text)).toEqual(["You approve the link in your own bank. Stash reads your payments, and no money moves without your approval at your bank. Text STOP any time to leave."]);
  });
  it('anything else still gets the nudge', async () => {
    const w = await signUp();
    expect(await w.say('hello')).toEqual([lc.linkNudge()]);
  });
  it('reading the bank: the usual line, then the slow line once it has taken over two minutes', async () => {
    const w = await signUp();
    const st = w.s();
    st.onboarding!.step = 'reading';
    st.onboarding!.linkedAt = w.clock.now().toISOString();
    w.store.put(st);
    expect(await w.say('hello')).toEqual([lc.readingNudge()]);
    w.clock.advanceMinutes(READING_SLOW_MS / 60_000 + 1);
    expect(await w.say('hello?')).toEqual(["This is taking longer than usual. I'll text you as soon as it's done."]);
  });
});

describe('C9 / UX-4: the week\'s figure comes with the digest, before the goal question', () => {
  it('the digest names the week, then asks the goal question last', async () => {
    const w = await signUp();
    const out = await w.link();
    const digest = out.find((m) => m.startsWith("Here's your last 30 days:"))!;
    expect(digest).toMatch(/• You can spend about \*£\d[\d,]*\* this week\n\nIs there something you're saving for\?/);
  });
});

describe('C9 / UX-3: the goal question starts a goal only for goal-like text', () => {
  it.each(['what can I spend today?', 'help', 'hi'])('"%s" is answered as itself; no goal is started and the step stays', async (text) => {
    const w = await signUp();
    await w.link();
    const out = await w.say(text);
    expect(w.s().flow?.type).not.toBe('goal');
    expect(w.s().onboarding!.step).toBe('goal');
    expect(out.join('\n')).not.toMatch(/How much do you want to save|What's it for/);
  });
  it('a status question is answered, then the goal question is offered again in one line', async () => {
    const w = await signUp();
    await w.link();
    const out = await w.say('how am I doing');
    expect(out.at(-1)).toBe('Still want to set a goal? Reply with something like "£400 for a holiday", or SKIP.');
  });
  it.each(['£400 for a holiday by March', 'a new car', 'save for Italy'])('"%s" starts a goal, as before', async (text) => {
    const w = await signUp();
    await w.link();
    await w.say(text);
    expect(w.s().flow?.type === 'goal' || w.s().goals.length > 0).toBe(true);
  });
});

describe('C9 / UX-16: the reminders question takes skip and later as a no', () => {
  it.each(['skip', 'later', 'not now', 'stop asking'])('"%s" is a no, and sign-up carries on', async (text) => {
    const w = await signUp();
    await w.link();
    await w.say('skip'); // the goal question
    expect(w.s().onboarding!.step).toBe('reminders'); // (sam has subscriptions, so the question is asked)
    const out = await w.say(text);
    expect(out[0]).toBe(lc.remindersOff());
    expect(w.s().flags.subReminders).toBe(false);
    expect(w.s().onboarding!.step).toBe('done');
  });
});
