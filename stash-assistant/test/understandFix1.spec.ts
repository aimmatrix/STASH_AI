// Review fixes on feat/ahr-understanding (17 Nov 2026). The principle for all of it: Stash never changes or removes something on a loose
// reading. Reading loosely is for SHOWING things; anything that changes state acts at once only when the person's words are unmistakable,
// and otherwise asks one clear yes/no. A sentence that is ordinary English, not a command, is left alone.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { parseGoalCancel } from '../src/brain/goalCancel';
import { readGoalPick, resolveGoal } from '../src/brain/goalResolve';
import { COMMANDS, checkCommand } from '../src/brain/commands';
import { accountsAsk, balanceTurn } from '../src/brain/balanceTurn';
import { balances as balancesCopy, type BalanceLine } from '../src/copy/balance';
import { checkMessage, limitFor } from '../src/copy/format';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { plaidBalance } from '../src/bank/plaid';
import type { BankSync, Goal, IntentResult, UserState } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];
let n = 0;
const g = (name: string, target = 50000, saved = 5000): Goal => ({ id: `g${++n}`, name, target, saved, weeklyContribution: 1500, status: 'active', createdAt: '2026-11-01T00:00:00Z' });
const said = (command: string, confidence = 0.9): IntentResult => ({ intent: { type: 'unknown' }, confidence, source: 'llm', command });

async function world(goalNames?: string[], o: { classify?: IntentResult | null | ((t: string) => IntentResult | null); switches?: string[] } = {}) {
  const llm = o.classify === undefined ? null : new FakeLlm({ classify: o.classify as never, reply: null, structured: null });
  const w = await chat({ switches: o.switches ?? SWITCHES, llm });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  if (goalNames) st.goals = goalNames.map((x) => g(x));
  w.store.put(st);
  const say = async (t: string) => (await w.say(t)).join('\n');
  const active = () => w.s().goals.filter((x) => x.status === 'active').map((x) => x.name);
  const w_raw = (t: string) => handleInbound(w.deps, { userId: w.userId, text: t, channel: 'simulator' });
  return { ...w, say, active, w_raw };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 1: ordinary sentences never cancel a goal; a cancel is done at once only when plainly a goal-cancel naming the whole name.
// ---------------------------------------------------------------------------------------------------------------------------------

const MANY = ['Holiday', 'Car', 'House deposit', 'Gym', 'Kids', 'Christmas', 'Emergency fund', 'Phone', 'Bike', 'Wedding'];

/** Ordinary English (or a cancel of something that is not a goal): never read as a goal cancel, never even asked about. */
const NOT_A_CANCEL = [
  'end of the holiday', 'stop the car', 'remove the kids', 'drop the kids at school', 'forget the gym today', 'close the house door',
  'kill the lights', 'drop car', 'end gym', 'stop the kids', 'end the holiday', 'can you stop the car', 'stop the car please',
  'drop me at the car', 'kill time before the gym', 'remove the car seat', 'close the car door', 'end the call', 'stop talking about the holiday',
  'forget about the wedding', 'drop the phone', 'cancel the holiday booking', 'cancel my phone contract', 'cancel the gym membership',
  'cancel christmas dinner plans', 'delete the kids photos', 'scrap the car idea', 'stop the bike', 'close the emergency exit',
  'end of the wedding', 'cancel the wedding venue', 'drop the deposit off', 'forget the house', 'kill the car engine', 'stop at the gym',
  'end the gym session', 'remove the bike lights', 'cancel the car wash', 'delete the holiday photos', "cancel tonight's gym",
  'close the holiday tab', 'drop the holiday chat', 'remove the phone case', 'end goal', 'kill the kids', 'forget christmas',
  'end the wedding speech', 'stop the house alarm', 'drop the gym', 'remove the wedding ring',
];

describe('finding 1: parseGoalCancel leaves ordinary sentences alone', () => {
  it.each(NOT_A_CANCEL)('"%s" is not a goal cancel', (t) => {
    expect(parseGoalCancel(t, MANY)).toBeNull();
  });
  it('there are 40+ of them', () => { expect(NOT_A_CANCEL.length).toBeGreaterThanOrEqual(40); });
  it.each([
    ['cancel my holiday goal', { name: 'holiday', all: false, explicit: true }],
    ['delete the car goal', { name: 'car', all: false, explicit: true }],
    ['stop saving for a car', { name: 'car', all: false, explicit: true }],
    ['i dont want my gym goal anymore', { name: 'gym', all: false, explicit: true }],
    ['cancel holiday', { name: 'holiday', all: false, explicit: false }],
    ['cancel the gym', { name: 'gym', all: false, explicit: false }],
    ['delete house deposit', { name: 'house deposit', all: false, explicit: false }],
    ['scrap christmas', { name: 'christmas', all: false, explicit: false }],
    ['cancel the italy one', { name: 'italy', all: false, explicit: false }],
  ])('"%s" is a goal cancel', (t, want) => {
    expect(parseGoalCancel(t, [...MANY, 'Italy holiday'])).toEqual(want);
  });
});

describe('finding 1: the router', () => {
  it.each(NOT_A_CANCEL)('"%s": nothing changes, nothing is asked about a goal', async (t) => {
    const w = await world(MANY);
    const out = await w.say(t);
    expect(out).not.toMatch(/Cancel your|dropped|Which goal/);
    expect(w.active()).toEqual(MANY);
    expect(w.s().goalAsk).toBeUndefined();
  });

  it.each([
    ['cancel holiday', ['Italy holiday', 'Car'], 'Italy holiday'],
    ['cancel house', ['House deposit'], 'House deposit'],
    ['cancel the deposit', ['House deposit'], 'House deposit'],
    ['cancel the gym', ['Gym', 'Car'], 'Gym'],
    ['cancel christmas', ['Christmas', 'Car'], 'Christmas'],
    ['cancel car', ['Car', 'Gym'], 'Car'],
    ['close the emergency fund', ['Emergency fund', 'Car'], 'Emergency fund'],
    ['cancel my italy goal', ['Italy holiday', 'Holiday'], 'Italy holiday'],
    ['cancel the italy one', ['Italy holiday', 'Holiday'], 'Italy holiday'],
  ])('"%s" asks first (Cancel your %s goal?) and a yes cancels', async (t, goals, name) => {
    const w = await world(goals);
    expect(await w.say(t)).toMatch(new RegExp(`^Cancel your ${name} \\(£50 of £500\\) goal\\? Reply yes or no\\.$`));
    expect(w.active()).toEqual(goals);
    expect(await w.say('yes')).toMatch(new RegExp(`^Okay, I've dropped ${name}\\.`));
    expect(w.active()).toEqual(goals.filter((x) => x !== name));
  });

  it.each([
    ['cancel my Holiday goal', ['Italy holiday', 'Holiday'], 'Holiday'],
    ['delete the car goal', ['Car', 'Gym'], 'Car'],
    ['stop saving for a car', ['Car', 'Gym'], 'Car'],
    ['cancel my goal', ['Car'], 'Car'],
    ['get rid of the italy holiday goal', ['Italy holiday', 'Holiday'], 'Italy holiday'],
  ])('"%s" is plainly a goal cancel naming the whole name: done at once', async (t, goals, name) => {
    const w = await world(goals);
    expect(await w.say(t)).toMatch(new RegExp(`^Okay, I've dropped ${name}\\.`));
  });

  // (Second review, 17 Nov 2026, finding 5: the goals list is no licence to cancel; a bare "cancel holiday" after it is asked about.)
  it('straight after the goals list, "cancel holiday" (a whole name) is that goal, asked about first', async () => {
    const w = await world(['Italy holiday', 'Holiday']);
    expect(await w.say('show me my goals')).toMatch(/^Your goals:/);
    expect(await w.say('cancel holiday')).toMatch(/^Cancel your Holiday \([^)]*\) goal\? Reply yes or no\.$/);
    expect(w.active()).toEqual(['Italy holiday', 'Holiday']);
    expect(await w.say('yes')).toMatch(/^Okay, I've dropped Holiday\./);
    expect(w.active()).toEqual(['Italy holiday']);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 2: a goal name inside a longer phrase is loose (asked), or not a goal at all (a bill).
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 2: extra words beyond a goal\'s name', () => {
  it('the resolver: only the whole name is "name"; part of it, or more than it, is never acted on', () => {
    const CAR = g('Car'); const ITALY = g('Italy holiday'); const HOL = g('Holiday');
    expect(resolveGoal([ITALY, HOL], 'holiday')).toMatchObject({ kind: 'one', goal: HOL, how: 'name' });
    expect(resolveGoal([ITALY, HOL], 'italy')).toMatchObject({ kind: 'one', goal: ITALY, how: 'part' });
    expect(resolveGoal([CAR], 'car wash')).toMatchObject({ kind: 'one', goal: CAR, how: 'loose' });
    expect(resolveGoal([CAR], 'car insurance')).toEqual({ kind: 'none' });
    expect(resolveGoal([g('Phone')], 'phone contract')).toEqual({ kind: 'none' });
  });

  it('"cancel my car insurance goal": a bill, not the Car goal; nothing dropped, nothing asked', async () => {
    const w = await world(['Car', 'Gym']);
    const out = await w.say('cancel my car insurance goal');
    expect(out).not.toMatch(/dropped|Cancel your/);
    expect(out).toMatch(/can't find that goal/);
    expect(w.active()).toEqual(['Car', 'Gym']);
  });

  it('"cancel my phone contract goal": not the Phone goal', async () => {
    const w = await world(['Phone']);
    expect(await w.say('cancel my phone contract goal')).not.toMatch(/dropped|Cancel your/);
    expect(w.active()).toEqual(['Phone']);
  });

  it.each([
    ['stop saving for a car wash', ['Car'], 'Car'],
    ['remove the bike lights goal', ['Bike'], 'Bike'],
  ])('"%s" asks first', async (t, goals, name) => {
    const w = await world(goals);
    expect(await w.say(t)).toMatch(new RegExp(`^Cancel your ${name} .*goal\\? Reply yes or no\\.$`));
    expect(w.active()).toEqual(goals);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 3: "add a bank" needs the word bank, a bank-linking "account", or a real bank's name.
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 3: add-a-bank lookalikes', () => {
  it.each(['link my card', 'connect my spotify', 'plug in my phone', 'i need to connect', 'link my partner', 'hook up my mates', 'link my credit card',
    'connect my phone', 'add my mum', 'connect with my mates', 'link me up', 'hook up my account', 'link my account', 'plug in my laptop', 'connect my speaker',
    'can you link my notes', 'connect my netflix'])(
    '"%s": no link, no new token', async (t) => {
      const w = await world();
      const before = w.s().addBank?.token;
      const out = await w.say(t);
      expect(out).not.toMatch(/https?:\/\//);
      expect(w.s().addBank?.token).toBe(before);
    },
  );
  // (Second review, 17 Nov 2026: "can i add my barclays" and "how do i link another bank" are questions: they get how, and no link,
  // test/understandFix2.spec.ts.)
  it.each(['add another bank', 'i want to connect my monzo too', 'can you add my barclays', 'link my bank', 'connect another account',
    'link my savings account', 'connect my other bank account', 'add my halifax', 'connect my santander'])(
    '"%s": the add-a-bank link', async (t) => {
      const w = await world();
      const out = await w.say(t);
      expect(out).toMatch(/https?:\/\//);
      expect(w.s().addBank?.token).toBeTruthy();
    },
  );
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 4: a model command that starts something or creates a link is offered, never run.
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 4: run-directly vs offer-only', () => {
  const SHOW_ONLY = new Set(['what were my top {count} spends {period}', 'show my goals', 'show my accounts', 'how much is in my {account}', 'what do I owe on my credit card', 'show my banks',
    'how much have I spent on {category}', 'what was my biggest spend {period}', 'list everything I spent {period}', "what's coming out this week",
    'what can I spend today', 'how am I doing this week', 'how did you work that out', 'who owes me', 'what do you remember about me', 'help',
    // Conversation push (17 Nov 2026): the question read's shapes, each a pure "show me" answered by code (brain/askAnswers.ts).
    'how much have I spent on {category} {period}', 'where did my money go {period}', 'how much have I spent today', 'how much is left this week',
    'how is my {goal} goal doing', 'is my {goal} goal on track', 'what bills are due before payday', 'how much money have I got']);

  it('every catalogue entry is classified, and only pure "show me" commands run directly', () => {
    for (const c of COMMANDS) {
      expect(['show', 'offer'], c.shape).toContain(c.run);
      expect(c.run, c.shape).toBe(SHOW_ONLY.has(c.shape) ? 'show' : 'offer');
    }
    expect(COMMANDS.filter((c) => c.run === 'offer').map((c) => c.shape)).toEqual(['add a bank', 'cancel my {goal} goal']);
  });

  it('every run-directly command, run, changes nothing: no flow, no question kept, no link or token, goals as they were', async () => {
    for (const c of COMMANDS.filter((x) => x.run === 'show')) {
      const sentence = c.shape.replace('{account}', 'savings').replace('{category}', 'food').replace('{period}', 'this week').replace('{count}', '3');
      const w = await world(undefined, { classify: said(sentence) });
      const before = JSON.stringify({ goals: w.s().goals, addBank: w.s().addBank });
      const out = await w.say(c.shape.includes('{count}') ? 'blorp 3 wibble' : 'blorp wibble');
      expect(out, sentence).not.toMatch(/https?:\/\/|Reply yes or no|Did you mean/);
      expect(JSON.stringify({ goals: w.s().goals, addBank: w.s().addBank }), sentence).toBe(before);
      expect(w.s().flow, sentence).toBeUndefined();
      expect(w.s().goalAsk, sentence).toBeUndefined();
      expect(w.s().bankRemoveAsk, sentence).toBeUndefined();
    }
  });

  // (Second review, 17 Nov 2026, the 80-sentence sweep: a model's 'offer' goes in a menu only when the person's own words ground it.
  // "my bank is rubbish tbh" has no linking word, so it is not offered at all; "need another bank on here" is.)
  it('"my bank is rubbish tbh" + the model says "add a bank" at 0.95: not even offered', async () => {
    const w = await world(undefined, { classify: said('add a bank', 0.95) });
    const out = await w.say('my bank is rubbish tbh');
    expect(out).not.toMatch(/https?:\/\/|Link another bank/);
    expect(w.s().addBank).toBeUndefined();
  });

  it('"need another bank on here" + the model says "add a bank" at 0.95: offered only, no link, no token', async () => {
    const w = await world(undefined, { classify: said('add a bank', 0.95) });
    const out = await w.say('need another bank on here');
    expect(out).not.toMatch(/https?:\/\//);
    expect(w.s().addBank).toBeUndefined();
    expect(out).toMatch(/Did you mean[\s\S]*Link another bank/);
    expect(await w.say('1')).toMatch(/https?:\/\//);
    expect(w.s().addBank?.token).toBeTruthy();
  });

  it('a model "cancel my Holiday goal goal" at 0.95 is offered, and picking it still asks yes or no', async () => {
    const w = await world(['Italy holiday', 'Holiday'], { classify: said('cancel my Holiday goal', 0.95) });
    const out = await w.say('ditch the holiday thing'); // (second review: an offer needs grounding words; "meh not bothered about that beach trip" is not offered now)
    expect(out).toMatch(/Did you mean[\s\S]*Cancel your Holiday goal/);
    expect(w.active()).toEqual(['Italy holiday', 'Holiday']);
    expect(await w.say('1')).toMatch(/^Cancel your Holiday .*goal\? Reply yes or no\.$/);
    expect(w.active()).toEqual(['Italy holiday', 'Holiday']);
  });

  it('a sure offer-only command is offered even when open chat would answer (live eval: "drop the italy trip")', async () => {
    const llm = new FakeLlm({ classify: said('cancel my Italy holiday goal', 0.9) as never, reply: 'Sounds like a plan!', structured: null });
    const w = await chat({ switches: SWITCHES, llm });
    const st = w.s(); seedTwoBanksAndGoals(st, w.clock.now()); w.store.put(st);
    const out = (await w.say('drop the italy trip')).join('\n');
    expect(out).toMatch(/^Did you mean one of these\?\n1 Cancel your Italy holiday goal\n/);
    expect(w.s().goals.filter((x) => x.status === 'active')).toHaveLength(2);
  });

  it.each([
    ['stop the car', 'cancel my Car goal'], ['remove the kids', 'cancel my Kids goal'], ['drop car', 'cancel my Car goal'], ['end gym', 'cancel my Gym goal'],
    ['cancel the holiday booking', 'cancel my Holiday goal'], ['cancel the gym membership', 'cancel my goal'], ['i need to connect', 'add a bank'],
  ])('a sure model offer for an ordinary sentence ("%s" -> "%s") never jumps ahead of the open answer (live eval)', async (t, cmd) => {
    const llm = new FakeLlm({ classify: said(cmd, 0.95) as never, reply: 'Ha, fair enough.', structured: null });
    const w = await chat({ switches: SWITCHES, llm });
    const st = w.s(); seedTwoBanksAndGoals(st, w.clock.now()); st.goals = MANY.map((x) => g(x)); w.store.put(st);
    const out = (await w.say(t)).join('\n');
    expect(out).not.toMatch(/Did you mean|Cancel your|https?:\/\//);
    expect(w.s().goals.filter((x) => x.status === 'active')).toHaveLength(MANY.length);
  });

  it('checkCommand still accepts the offer-only shapes (so they can be offered)', async () => {
    const w = await world();
    expect(checkCommand('add a bank', 'x', w.s())).toBe('add a bank');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 5: a model command never replaces a text that carries something else (an amount, a second request).
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 5: two requests in one text', () => {
  it('"coffee 3.20 and what about my goals" + model "show my goals": the £3.20 is not dropped', async () => {
    const w = await world(undefined, { classify: said('show my goals') });
    const logsBefore = w.s().txns.length;
    const out = await w.say('coffee 3.20 and what about my goals');
    expect(out).not.toMatch(/^Your goals:/);
    // Handled as before the command step existed (a menu), and the spend is never lost: it is the first choice.
    expect(out).toMatch(/^Did you mean one of these\?\n1 Log £3\.20 on coffee\n2 See your goals/);
    expect(w.s().txns.length).toBe(logsBefore);
    expect(await w.say('1')).toMatch(/^Got it, £3\.20 on coffee\./);
    expect(w.s().txns.length).toBe(logsBefore + 1);
  });

  it('a text whose rules read a spend is never replaced by a command', async () => {
    const w = await world(undefined, { classify: said('show my accounts') });
    const out = await w.say('lunch 12 and then show me stuff');
    expect(out).not.toMatch(/^Your accounts:/);
  });

  it('"show my goals and what can i spend" + model "show my goals": the command is not run in place of both', async () => {
    const w = await world(undefined, { classify: said('show my goals') });
    const out = await w.say('erm my goals thing and also what can i spend today');
    expect(out).not.toMatch(/^Your goals:\n/);
  });

  it('a single loosely worded request still runs its show command', async () => {
    const w = await world(undefined, { classify: said('show my goals') });
    expect(await w.say('whats the craic with my savings targets')).toMatch(/^Your goals:/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 6: "Which goal?" with 5+ goals.
// ---------------------------------------------------------------------------------------------------------------------------------

const SIX = ['Holiday', 'Car', 'Gym', 'Kids', 'Wedding', 'Bike'];

describe('finding 6: many goals', () => {
  it('"cancel my goal" with 6 goals lists all 6; "5" picks the 5th', async () => {
    const w = await world(SIX);
    const ask = await w.say('cancel my goal');
    for (const [i, name] of SIX.entries()) expect(ask).toContain(`${i + 1} ${name}`);
    expect(checkMessage(ask, 'question')).toEqual([]);
    expect(await w.say('5')).toMatch(/^Okay, I've dropped Wedding\./);
  });

  it('a name is matched against ALL goals: "wedding"', async () => {
    const w = await world(SIX);
    await w.say('cancel my goal');
    expect(await w.say('wedding')).toMatch(/^Okay, I've dropped Wedding\./);
  });

  it('a number outside the list gets a plain line, never "timed out"', async () => {
    const w = await world(SIX);
    await w.say('cancel my goal');
    const out = await w.say('9');
    expect(out).not.toMatch(/timed out/);
    expect(out).toMatch(/no 9/i);
    expect(w.active()).toEqual(SIX);
    expect(await w.say('2')).toMatch(/^Okay, I've dropped Car\./);
  });

  it('"put £20 into a goal" then "emergency" (the 9th of 9 goals) adds to Emergency fund', async () => {
    const nine = [...SIX, 'Phone', 'Christmas', 'Emergency fund'];
    const w = await world(nine);
    const ask = await w.say('put £20 into a goal');
    expect(ask).toMatch(/^Which goal should the £20 go into\?/);
    expect(ask).toMatch(/its name/);
    expect(checkMessage(ask, 'question')).toEqual([]);
    expect(await w.say('emergency fund')).toMatch(/^Added £20 to Emergency fund\./);
  });

  it('readGoalPick: a name among every goal, a number only among those shown', () => {
    const goals = SIX.map((x) => g(x));
    expect(readGoalPick('wedding', goals.slice(0, 4), goals)).toBe(goals[4]);
    expect(readGoalPick('7', goals, goals)).toEqual({ outOfRange: 7 });
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 8: the accounts reply.
// ---------------------------------------------------------------------------------------------------------------------------------

const line = (bank: string, account: string, balance: number, card = false): BalanceLine => ({ bank, account, balance, own: true, currency: 'GBP', card });

describe('finding 8: accounts', () => {
  it('(a) a card in credit (positive stored balance) is shown as credit, never owed; owed stays owed', () => {
    const out = balancesCopy([line('Amex', 'Gold', 5420, true), line('Chase', 'Current account', 1000)]);
    expect(out).toMatch(/Gold: £54\.20 in credit/);
    expect(out).not.toMatch(/owed|You owe/);
    expect(balancesCopy([line('Amex', 'Gold', -5420, true)])).toMatch(/Gold: £54\.20 owed/);
  });

  it('(a) Plaid: a credit account\'s negative current balance (the lender owes them) is stored positive (credit)', () => {
    const acct = (current: number) => ({ account_id: 'a', name: 'Card', type: 'credit', subtype: 'credit card', balances: { current } }) as never;
    expect(plaidBalance(acct(54.2))).toBe(-5420);
    expect(plaidBalance(acct(-54.2))).toBe(5420);
  });

  it.each(['what is the balance of power', 'check the balance', 'the balance of nature', 'balance of trade'])('(b) "%s" is not an accounts question', (t) => {
    expect(accountsAsk(t)).toBeNull();
  });
  it.each(["what's my balance", 'balance', 'my balance', 'balances pls', 'whats my bank balance', 'can you tell me my balance'])('(b) "%s" still is', (t) => {
    expect(accountsAsk(t)).toEqual({ scope: 'all' });
  });

  it('(c) "what\'s in my pot" is the pot, not a current account that has "pot" in its name', async () => {
    const w = await world();
    const st = w.s();
    st.bank!.accounts.push({ id: 'acc_bills', type: 'TRANSACTION', name: 'Bills pot', balance: 3000, currency: 'GBP' });
    st.bank!.accounts.push({ id: 'acc_pot', type: 'SAVINGS', name: 'Holiday pot', balance: 7000, currency: 'GBP' });
    w.store.put(st);
    const out = await w.say("what's in my pot");
    expect(out).not.toMatch(/Bills pot/);
    expect(out).toMatch(/Holiday pot has £70\.00/);
    expect(await w.say("what's in my bills pot")).toMatch(/Bills pot has £30\.00/);
  });

  it('(d) 14 accounts across 5 banks: one bubble per bank, each within its limit, nothing cut', async () => {
    const w = await world();
    const st = w.s();
    const bank = (id: string, institution: string, accounts: [string, string, number][]): BankSync => ({
      provider: 'demo', id, institution, status: 'ok', ownNames: [], linkedAt: st.bank!.linkedAt, balanceAt: st.bank!.balanceAt,
      accounts: accounts.map(([name, type, balance], i) => ({ id: `${id}_${i}`, type, name, balance, currency: 'GBP' })),
    });
    st.bank = bank('b1', 'Chase', [['Chase Current Account', 'TRANSACTION', 45434], ['Chase Easy Access Saver', 'SAVINGS', 9000], ['Chase Round-ups Saver', 'SAVINGS', 1234]]);
    st.moreBanks = [
      bank('b2', 'Royal Bank of Plaid', [['Plaid Gold Standard Checking', 'TRANSACTION', 1800], ['Plaid Diamond Credit Card', 'CREDIT_CARD', -5420], ['Plaid Silver Standard Saver', 'SAVINGS', 120000]]),
      bank('b3', 'Monzo', [['Monzo Personal Current Account', 'TRANSACTION', 23456], ['Monzo Bills Pot', 'SAVINGS', 30000], ['Monzo Holiday Pot', 'SAVINGS', 70000]]),
      bank('b4', 'Barclays', [['Barclays Everyday Current Account', 'TRANSACTION', 5678], ['Barclays Rainy Day Saver', 'SAVINGS', 99999], ['Barclaycard Platinum Visa', 'CREDIT_CARD', -12345]]),
      bank('b5', 'Nationwide', [['Nationwide FlexDirect Current Account', 'TRANSACTION', 1111], ['Nationwide Loyalty Single Access ISA', 'SAVINGS', 250000]]),
    ];
    w.store.put(st);
    expect(balanceTurn(w.s(), 'show me my accounts', { now: w.clock.now() })!.length).toBeGreaterThan(600); // over one message's limit
    const out = await w.w_raw('show me my accounts');
    expect(out.length).toBeGreaterThan(1);
    for (const m of out) expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    for (const m of out) expect(m.text.length).toBeLessThanOrEqual(limitFor(m.kind));
    const all = out.map((m) => m.text).join('\n');
    for (const name of ['Chase Current Account', 'Chase Round-ups Saver', 'Plaid Silver Standard Saver', 'Monzo Holiday Pot', 'Barclaycard Platinum Visa', 'Nationwide Loyalty Single Access ISA']) expect(all).toContain(name);
    for (const b of ['Chase', 'Royal Bank of Plaid', 'Monzo', 'Barclays', 'Nationwide']) expect(out.filter((m) => m.text.includes(`${b}\n`))).toHaveLength(1);
    expect(all).toMatch(/in total/);
  });

  it('(e) "my chase" on its own is that bank\'s accounts; "my car" is not an accounts question', async () => {
    const w = await world();
    expect(await w.say('my chase')).toMatch(/Current account: £454\.34[\s\S]*Saver: £90\.00/);
    expect(await w.say('my car')).not.toMatch(/£454\.34/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 9: odd goal names, the hacked text.
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 9', () => {
  it('a goal named only with a filler word ("Savings", "Pot") or an emoji can be picked by name', () => {
    const SAV = g('Savings'); const POT = g('Pot'); const SUN = g('🏖️'); const CAR = g('Car');
    expect(resolveGoal([SAV, CAR], 'savings')).toMatchObject({ kind: 'one', goal: SAV, how: 'name' });
    expect(resolveGoal([POT, CAR], 'the pot')).toMatchObject({ kind: 'one', goal: POT, how: 'name' });
    expect(resolveGoal([SUN, CAR], '🏖️')).toMatchObject({ kind: 'one', goal: SUN, how: 'name' });
    expect(readGoalPick('savings', [SAV, CAR])).toBe(SAV);
  });

  it('"my account got hacked" never gets a "See your accounts" menu', async () => {
    for (const t of ['my account got hacked', 'i think my account has been hacked', 'someone hacked my bank', 'my card got stolen', 'my bank account was compromised']) {
      const w = await world();
      expect(await w.say(t), t).not.toMatch(/Did you mean|See your|Your accounts/);
    }
  });
});

describe('plain statements never get a "Did you mean" menu (found by the stricter eval)', () => {
  it.each(['my goal this year is to run a marathon', 'goals are hard to stick to lol', 'my mate has like 5 bank accounts', 'the bank was closed today',
    'my mum keeps asking about my accounts', 'i hate my bank', 'what are your goals in life', 'my bank is rubbish tbh'])('"%s"', async (t) => {
    const w = await world();
    expect(await w.say(t)).not.toMatch(/Did you mean/);
    expect(w.s().flow).toBeUndefined();
  });
  it.each(['my accounts thing', 'does anyone owe me'])('"%s" still gets one', async (t) => {
    const w = await world();
    expect(await w.say(t)).toMatch(/Did you mean|owes|Your accounts/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// The reviewer's eye: money into a goal by a loose name asks first.
// ---------------------------------------------------------------------------------------------------------------------------------

describe('money into a goal by a loose name', () => {
  it('"put £20 into holiday" with Italy holiday + Car asks first; nothing added before the yes', async () => {
    const w = await world(['Italy holiday', 'Car']);
    expect(await w.say('put £20 into holiday')).toBe('Add £20 to Italy holiday? Reply yes or no.');
    expect(w.s().goals.map((x) => x.saved)).toEqual([5000, 5000]);
    expect(await w.say('yes')).toMatch(/^Added £20 to Italy holiday\./);
  });
  it('"put £20 into holiday" with Holiday (the whole name) adds at once', async () => {
    const w = await world(['Italy holiday', 'Holiday']);
    expect(await w.say('put £20 into holiday')).toMatch(/^Added £20 to Holiday\./);
  });
  it('"put £20 into my car insurance" is not the Car goal', async () => {
    const w = await world(['Car']);
    expect(await w.say('put £20 into my car insurance')).not.toMatch(/Added £20 to Car/);
    expect(w.s().goals[0].saved).toBe(5000);
  });
});

export type { UserState };
