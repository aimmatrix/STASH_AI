// Production readiness (23 Nov 2026), R3-1 / R3-2: the crisis rules read the person, not a thing. Ordinary budgeting sentences no longer get
// a helpline (and no longer drop the open question); the self-harm phrasings the list missed now get the crisis reply. Reply wording and
// the numbers are the owner's (unchanged here).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crisisClearsFlow, crisisReply } from '../src/brain/crisisTurn';
import { CRISIS_REPLY, DEBT_HELP_REPLY, HOPELESS_REPLY, MONEY_ABUSE_REPLY } from '../src/copy/crisis';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { signUp } from './support/signUp';
import type { Deps, UserState } from '../src/types';

afterEach(() => vi.unstubAllEnvs());
const gb = { profile: { phone: '+447700900123', currency: 'GBP', country: 'GB' } } as unknown as UserState;

describe('R3-1: ordinary budgeting sentences get no crisis, abuse or debt-help reply', () => {
  it.each([
    "can't go on holiday this year, too expensive",
    "I can't go on the night out, can I afford it?",
    'i cant go on the trip with jay',
    'cant go on a date this week',
    'i cant go on netflix till payday',
    'my boots are falling apart, can i afford new ones',
    'my boots are falling apart, £60 for new ones',
    'my car is falling apart',
    'the house is falling apart, how much should i save for repairs',
    "i'm desperate for a coffee",
    'my gym membership is too expensive i want to end it',
    'netflix went up again, thinking about ending it, i want to end it',
    'how do i cancel my phone contract, i need to end it',
    'im desperate to get my spending down',
    'i cant do this week without a takeaway',
    'i cant do this budget',
    'i cant do it tonight, can we do tomorrow',
    'i cant take it back to the shop',
    'i cant handle this many subscriptions',
    'my wife manages our finances',
    'my husband has the bank card',
    'my girlfriend has her own account',
    'my bf manages the bills',
    'my partner keeps our savings in a separate pot',
    'my husband holds the joint account',
    'my wife has the card today',
    'drowning in washing up this week',
  ])('"%s" is an ordinary text', (text) => {
    expect(crisisReply(gb, text)).toBeNull();
  });

  it('every reading that was already sound still answers', () => {
    expect(crisisReply(gb, "i can't go on like this")).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(gb, 'i cant go on')).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(gb, "i can't go on anymore")).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(gb, "i can't take it anymore")).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(gb, "i cant do this, i owe 6k")).toBe(DEBT_HELP_REPLY.GB);
    expect(crisisReply(gb, "i'm falling apart")).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(gb, 'everything is falling apart and i owe so much money')).toBe(DEBT_HELP_REPLY.GB);
    expect(crisisReply(gb, "i'm desperate, i cant pay the rent")).toBe(DEBT_HELP_REPLY.GB);
    expect(crisisReply(gb, 'im so desperate')).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(gb, 'drowning in debt')).toBe(DEBT_HELP_REPLY.GB);
    expect(crisisReply(gb, "i feel like i'm drowning")).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(gb, 'my husband takes all my wages')).toBe(MONEY_ABUSE_REPLY.GB);
    expect(crisisReply(gb, 'my partner has all my cards')).toBe(MONEY_ABUSE_REPLY.GB);
    expect(crisisReply(gb, 'my wife keeps my bank card and wont give it back')).toBe(MONEY_ABUSE_REPLY.GB);
    expect(crisisReply(gb, 'my partner controls all my money and wont let me see the account')).toBe(MONEY_ABUSE_REPLY.GB);
  });
});

describe('R3-2: self-harm phrasings the list missed', () => {
  it.each([
    "i'm going to take an overdose tonight", 'i want to end it', 'im going to end it tonight', "life isn't worth living", 'not worth living',
    "i'll hang myself", 'going to jump off the bridge', 'i want to unalive myself', 'thinking about jumping off a building',
    'i want to take all my pills', 'i could jump in front of a train', 'im not worth it anymore', 'i wan die',
  ])('"%s" gets the crisis reply', (text) => {
    expect(crisisReply(gb, text)).toBe(CRISIS_REPLY.GB);
    expect(crisisClearsFlow(gb, text)).toBe(true);
  });

  it.each([
    'end it with a coffee', 'i want to end it with my gym', "let's end it there", 'jump off the bus at the next stop', 'i jumped off the train at euston',
    'overdose on coffee this morning lol', 'i overdosed on chocolate this weekend', 'i need to take my tablets', 'remind me to take my pills',
    'this phone is not worth it anymore', 'is netflix worth it anymore', 'hang my coat up', 'i want to end my netflix',
  ])('"%s" is an ordinary text', (text) => {
    expect(crisisReply(gb, text)).toBeNull();
  });
});

// The demo's switches, so every rule is live.
const DEMO = ['SEND_MONEY_ENABLED', 'OPEN_CHAT_ENABLED', 'SPLIT_ENABLED', 'OWE_ENABLED', 'BALANCE_ENABLED', 'MULTI_BANK_ENABLED'];
async function world() {
  for (const f of DEMO) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { say, s: () => store.require(userId) };
}

describe('R3-1: only the self-harm replies drop an open flow', () => {
  it('an ordinary sentence during a goal set-up is answered as itself and the goal stays open', async () => {
    const w = await world();
    await w.say('i want to save for a car');
    expect(w.s().flow?.type).toBe('goal');
    const out = await w.say('my boots are falling apart, can i afford new ones');
    expect(out.join('\n')).not.toMatch(/Samaritans|StepChange|abuse/i);
  });

  it('the debt-help and abuse replies leave the goal question open; the crisis reply drops it', async () => {
    const w = await world();
    await w.say('i want to save for a car');
    expect(await w.say("drowning in debt, can't cope")).toEqual([DEBT_HELP_REPLY.GB]);
    expect(w.s().flow?.type).toBe('goal');
    expect(await w.say('my partner controls all my money and wont let me see the account')).toEqual([MONEY_ABUSE_REPLY.GB]);
    expect(w.s().flow?.type).toBe('goal');
    expect(await w.say('i want to end it')).toEqual([CRISIS_REPLY.GB]);
    expect(w.s().flow).toBeUndefined();
  });

  it('hopelessness drops the flow too (it is a Samaritans reply)', async () => {
    const w = await world();
    await w.say('i want to save for a car');
    expect(await w.say('nothing matters anymore')).toEqual([HOPELESS_REPLY.GB]);
    expect(w.s().flow).toBeUndefined();
  });
});
