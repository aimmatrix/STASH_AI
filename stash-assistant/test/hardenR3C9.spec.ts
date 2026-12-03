// Hardening C9 (PLAN section 5; UX-2, UX-3, UX-4, UX-16), finished in round 3: sign-up answers help and safety at the bank-link step,
// says when reading the bank is slow, starts a goal only for goal-like text, takes skip or later at the reminders question, and gives
// the week's figure with the bank digest, before the goal question.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import * as lc from '../src/copy/linking';
import { checkMessage } from '../src/copy/format';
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
  it('a text none of the rules read still gets the nudge', async () => {
    const w = await signUp();
    expect(await w.say('asdf qwerty')).toEqual([lc.linkNudge()]);
  });
  // 3 Dec 2026 (WhatsApp testers who had not linked yet got the same nudge to every text): what they asked is answered, then the next step.
  it.each([
    ['hi', 'Hi Sam 👋 One step to go, then I can show you where you stand.'],
    ['Hello!', 'Hi Sam 👋 One step to go, then I can show you where you stand.'],
    ['check my subscriptions', lc.LINK_QUESTION],
    ['whats my balance', lc.LINK_QUESTION],
    ['what did i spend this month?', lc.LINK_QUESTION],
    ['why do you need my bank', lc.LINK_WHY],
    ['what banks do you support', lc.LINK_BANKS],
    ['i bank with monzo', lc.LINK_BANKS],
    ['i dont want to link my bank', lc.LINK_NO_RUSH],
    ['maybe later', lc.LINK_NO_RUSH],
    ["i'll do it tomorrow", lc.LINK_NO_RUSH],
    ['whats due tomorrow', lc.LINK_QUESTION],
    ['what bills are coming out later this month', lc.LINK_QUESTION],
    ['how do i link my bank', lc.LINK_HOW],
    ['how long does it take', lc.LINK_HOW],
    ['done', lc.LINK_NOT_SEEN],
    ["I've linked it", lc.LINK_NOT_SEEN],
  ])('"%s" gets its own answer, then the next step', async (text, body) => {
    const w = await signUp();
    const token = w.s().onboarding!.linkToken;
    expect(await w.say(text)).toEqual([`${body}\n\n${lc.LINK_TAIL_ABOVE}`]);
    expect(w.s().onboarding!.linkToken).toBe(token); // the link they may be half way through still works
    expect(w.s().onboarding!.step).toBe('link');
  });
  it.each(['the link doesnt work', "it won't open", 'i got an error', 'my bank is not there'])('"%s" gets a new link at once', async (text) => {
    const w = await signUp();
    const old = w.s().onboarding!.linkToken;
    const [reply] = await w.say(text);
    const token = w.s().onboarding!.linkToken;
    expect(token).not.toBe(old);
    expect(reply).toBe(lc.linkTrouble(`https://stash.test/link/${token}`));
  });
  it('once the link is two messages up, the answer carries the same link again instead of "the link above"', async () => {
    const w = await signUp();
    const token = w.s().onboarding!.linkToken;
    await w.say('hi');
    await w.say('why do you need my bank');
    expect(await w.say('whats my balance')).toEqual([`${lc.LINK_QUESTION}\n\n${lc.linkTailAgain(`https://stash.test/link/${token}`)}`]);
    // The link is the last thing above again, so the next answer points up at it.
    expect(await w.say('what banks do you support')).toEqual([`${lc.LINK_BANKS}\n\n${lc.LINK_TAIL_ABOVE}`]);
    await w.say('asdf qwerty');
    expect(await w.say('zxcv')).toEqual([lc.linkTailAgain(`https://stash.test/link/${token}`)]);
    expect(w.s().onboarding!.linkToken).toBe(token);
  });
  it('a send is left to the plain nudge, and every link-step answer passes the message checks', async () => {
    const w = await signUp();
    expect(await w.say('send £20 to jay')).toEqual([lc.linkNudge()]);
    for (const text of [lc.linkHello('Sam'), lc.LINK_WHY, lc.LINK_BANKS, lc.LINK_NO_RUSH, lc.LINK_QUESTION, lc.LINK_HOW, lc.LINK_NOT_SEEN]) {
      expect(checkMessage(`${text}\n\n${lc.LINK_TAIL_ABOVE}`, 'reply'), text).toEqual([]);
    }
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
