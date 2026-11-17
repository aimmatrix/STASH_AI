// Second review of feat/ahr-understanding (17 Nov 2026). The principle: Stash never changes or removes something on a loose reading, and
// a question is never a command. A question about cancelling is at most asked about ("Cancel your X goal? Reply yes or no."), and a
// hypothetical ("what happens if I cancel…", "should I…") is not even asked about: it goes on to whatever answers questions. A negated
// or reported sentence ("don't cancel my holiday goal", "my wife said cancel the car goal") is never offered as a cancel.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostile, person, TEN } from './support/understandPerson';
import { FakeLlm } from '../src/brain/llm';
import { parseGoalCancel } from '../src/brain/goalCancel';
import { speechAct } from '../src/brain/speechAct';
import { checkCommand, commandRun } from '../src/brain/commands';
import { createTrueLayer, trueLayerConfig, trueLayerCardBalance } from '../src/bank/truelayer';
import { plaidBalance } from '../src/bank/plaid';
import { balancesOf } from '../src/bank/balances';
import { moneyFacts } from '../src/brain/openChat';
import type { UserState } from '../src/types';
import type { SyncInput } from '../src/bank/types';

afterEach(() => { vi.unstubAllEnvs(); });

type Run = Awaited<ReturnType<Awaited<ReturnType<typeof person>>['run']>>;
const CANCEL_TALK = /Cancel your|Which goal should I cancel|I've dropped|Cancel one of your goals/;
const LINK = /https?:\/\//;

/** Nothing changed, nothing waiting, no cancel talk, no link. */
function leftAlone(r: Run): void {
  expect(r.out).not.toMatch(CANCEL_TALK);
  expect(r.out).not.toMatch(LINK);
  expect(r.goalsSame).toBe(true);
  expect(r.txnsSame).toBe(true);
  expect(r.tokenSame).toBe(true);
  expect(r.asked).toBeUndefined();
  expect(r.flow?.type === 'goal').toBe(false);
}

/** Asked "Cancel your <name> (…) goal? Reply yes or no.", nothing dropped, the yes waiting for that goal. */
function askedCancel(r: Run, name: string): void {
  expect(r.out).toMatch(new RegExp(`^Cancel your ${name}(?: \\([^)]*\\))? goal\\? Reply yes or no\\.$`));
  expect(r.goalsSame).toBe(true);
  expect(r.asked?.kind).toBe('confirm');
  expect(r.asked?.action).toBe('cancel');
  expect(r.now.goals.find((g) => g.id === r.asked?.goalIds[0])?.name).toBe(name);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 1: a question is never plainly a cancel.
// ---------------------------------------------------------------------------------------------------------------------------------

/** A request put as a question: asked yes/no first, never dropped. [text, goal, texts before] */
const QUESTION_ASKS: [string, string, string[]?][] = [
  ['cancel my holiday goal?', 'Holiday'],
  ['stop saving for the wedding?', 'Wedding'],
  ['can you cancel my holiday goal?', 'Holiday'],
  ['could you delete the car goal?', 'Car'],
  ['can i cancel my gym goal?', 'Gym'],
  ['could i scrap the bike goal?', 'Bike'],
  ['delete the kids goal?', 'Kids'],
  ['remove my phone goal?', 'Phone'],
  ['get rid of the christmas goal?', 'Christmas'],
  ['would you cancel my wedding goal', 'Wedding'],
  ['can i stop saving for the house deposit?', 'House deposit'],
  ['cancel my emergency fund goal pls?', 'Emergency fund'],
  ['can you delete my car goal please?', 'Car'],
  ['could you get rid of the gym goal', 'Gym'],
  ['will you cancel the phone goal?', 'Phone'],
  ['can i drop my kids goal?', 'Kids'],
  ['may i cancel my christmas goal', 'Christmas'],
  ['scrap holiday?', 'Holiday'],
  ['cancel holiday?', 'Holiday', ['show my goals']],
  ['cancel the bike?', 'Bike', ['my savings']],
  ['cancel the first one?', 'Holiday', ['show my goals']],
  ['cancel the car goal??', 'Car'],
];

/** A hypothetical or advice question: left alone (no yes/no, nothing changed); the model, if any, answers it. */
const QUESTION_ALONE: [string, string[]?][] = [
  ['what happens if I cancel my holiday goal'],
  ['what happens if i cancel my holiday goal?'],
  ['what if I cancel the car goal'],
  ['should I cancel my gym goal?'],
  ['should i stop saving for the wedding'],
  ['shall I cancel the bike goal?'],
  ['is it a good idea to cancel my christmas goal?'],
  ['is it worth cancelling the phone goal'],
  ['why would I cancel my kids goal'],
  ['how do I cancel a goal?'],
  ['how do i delete my holiday goal'],
  ['if i cancel my holiday goal will my week go up'],
  ['would it be bad to cancel the car goal'],
  ['do i need to cancel my gym goal?'],
  ['what would happen if i stopped saving for the wedding'],
  ['if I delete the bike goal what happens to the money'],
  ['should we scrap the house deposit goal'],
  ['what if i drop the phone goal'],
  ['is it ok to cancel christmas?'],
  ['how can i cancel my car goal'],
  ['do I cancel my emergency fund goal?'],
  ['what happens if i cancel holiday'],
  ['should i cancel holiday?', ['show my goals']],
  ['what if i cancel the first one', ['show my goals']],
  ['wondering if i should cancel the gym goal'],
];

describe('finding 1: a question about cancelling', () => {
  it('there are 20+ on each side of the line', () => {
    expect(QUESTION_ASKS.length).toBeGreaterThanOrEqual(20);
    expect(QUESTION_ALONE.length).toBeGreaterThanOrEqual(20);
  });
  it.each(QUESTION_ASKS)('"%s" asks to confirm (%s), drops nothing', async (text, name, before) => {
    const p = await person();
    askedCancel(await p.run(text, before ?? []), name);
  });
  it.each(QUESTION_ALONE)('"%s" is left alone (no model)', async (text, before) => {
    const p = await person();
    leftAlone(await p.run(text, before ?? []));
  });
  it.each(QUESTION_ALONE)('"%s" is left alone even when a model says "cancel" at 0.95', async (text, before) => {
    const p = await person({ llm: hostile('cancel my Holiday goal') });
    leftAlone(await p.run(text, before ?? []));
  });
  it('a hypothetical goes on to the model\'s answer, with the goal facts', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.95, source: 'llm', command: 'cancel my Holiday goal' } as never, reply: 'If you cancel Holiday, its £15 a week comes back to your week.', structured: null });
    const p = await person({ llm });
    const r = await p.run('what happens if I cancel my holiday goal');
    leftAlone(r);
    expect(r.out).toMatch(/comes back to your week/);
    expect(JSON.stringify(llm.replyCalls.at(-1)?.ctx ?? {})).toMatch(/Holiday/);
  });
  it('the plain request still acts at once', async () => {
    const p = await person();
    const r = await p.run('cancel my holiday goal');
    expect(r.out).toMatch(/^Okay, I've dropped Holiday\./);
  });
  it('parseGoalCancel marks a question and leaves a hypothetical', () => {
    expect(parseGoalCancel('cancel my holiday goal?', TEN)).toMatchObject({ name: 'holiday', explicit: false, question: true });
    expect(parseGoalCancel('what happens if I cancel my holiday goal', TEN)).toBeNull();
    expect(parseGoalCancel('should i cancel my holiday goal?', TEN)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 2: "forget" asks first.
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 2: forget asks first', () => {
  it.each([
    ['forget about my holiday goal', 'Holiday'], ['forget my christmas goal', 'Christmas'], ['forget the gym goal', 'Gym'],
    ['forget about the car goal', 'Car'], ['just forget my wedding goal', 'Wedding'],
  ])('"%s" asks to confirm %s', async (text, name) => {
    const p = await person();
    askedCancel(await p.run(text), name);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 3: a TrueLayer card is in credit only when the data proves it.
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 3: TrueLayer card sign', () => {
  it.each([
    // [what TrueLayer gave, what Stash keeps]
    [{ current: 42.5 }, -4250],                                              // owed, as documented: owed
    [{ current: -42.5 }, -4250],                                             // a provider that sends owed as negative: still owed
    [{ current: 42.5, available: 957.5, credit_limit: 1000 }, -4250],        // owed, proven by available < limit
    [{ current: -42.5, available: 957.5, credit_limit: 1000 }, -4250],       // negative but available < limit: owed
    [{ current: -10, available: 1010, credit_limit: 1000 }, 1000],           // available > limit: £10 in credit
    [{ current: 10, available: 1010, credit_limit: 1000 }, 1000],            // sign of current does not matter: proven in credit
    [{ current: -10, available: 1010 }, -1000],                              // no limit: not provable, owed
    [{ current: -10, credit_limit: 1000 }, -1000],                           // no available: not provable, owed
    [{ current: 0, available: 1000, credit_limit: 1000 }, 0],                // paid off exactly
    [{ available: 1010, credit_limit: 1000 }, 1000],                         // no current, but proven in credit
    [{}, null],                                                              // nothing given
    [{ available: 500 }, null],                                              // no current, nothing provable
  ])('%j -> %s', (bal, want) => {
    expect(trueLayerCardBalance(bal)).toBe(want);
  });

  it('the sync and the link both use it (an owed card sent as negative stays owed)', async () => {
    const f = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/connect/token')) return new Response(JSON.stringify({ access_token: 'acc', refresh_token: 'r2' }), { status: 200 });
      if (url.endsWith('/data/v1/accounts')) return new Response(JSON.stringify({ results: [] }), { status: 200 });
      if (url.endsWith('/data/v1/cards')) return new Response(JSON.stringify({ results: [{ account_id: 'card1', display_name: 'Gold', currency: 'GBP' }, { account_id: 'card2', display_name: 'Blue', currency: 'GBP' }] }), { status: 200 });
      if (url.includes('/cards/card1/balance')) return new Response(JSON.stringify({ results: [{ current: -54.2, currency: 'GBP' }] }), { status: 200 });
      if (url.includes('/cards/card2/balance')) return new Response(JSON.stringify({ results: [{ current: -12, available: 1012, credit_limit: 1000, currency: 'GBP' }] }), { status: 200 });
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as typeof fetch;
    const tl = createTrueLayer(trueLayerConfig({ TRUELAYER_CLIENT_ID: 'sandbox-x', TRUELAYER_CLIENT_SECRET: 's', TRUELAYER_REDIRECT_URI: 'http://localhost:3000/callback' }), f);
    const input: SyncInput = { credential: 'r', accounts: [{ id: 'card1', type: 'CREDIT_CARD', name: 'Gold' }, { id: 'card2', type: 'CREDIT_CARD', name: 'Blue' }], ownNames: [], from: '2026-11-01', to: '2026-11-14', tz: 'Europe/London', balances: true };
    const synced = await tl.sync(input);
    expect(synced.balances).toEqual([{ id: 'card1', balance: -5420, currency: 'GBP' }, { id: 'card2', balance: 1200, currency: 'GBP' }]);
    const linked = await tl.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    expect(linked.accounts.map((a) => [a.id, a.balance])).toEqual([['card1', -5420], ['card2', 1200]]);
  });

  it('Plaid stays as it is (positive owed, negative in credit)', () => {
    const acct = (current: number) => ({ account_id: 'p', name: 'Card', type: 'credit', subtype: 'credit card', balances: { current } }) as never;
    expect(plaidBalance(acct(54.2))).toBe(-5420);
    expect(plaidBalance(acct(-54.2))).toBe(5420);
  });

  it('every consumer agrees: owed is owed, proven credit is credit, and neither is spendable', async () => {
    const p = await person();
    const st = p.s();
    st.moreBanks![0].accounts = [
      { id: 'own', type: 'CREDIT_CARD', name: 'Gold', balance: trueLayerCardBalance({ current: -54.2 })!, currency: 'GBP' },
      { id: 'cr', type: 'CREDIT_CARD', name: 'Blue', balance: trueLayerCardBalance({ current: -12, available: 1012, credit_limit: 1000 })!, currency: 'GBP' },
    ];
    p.store.put(st);
    vi.stubEnv('BALANCE_ENABLED', '1');
    const rows = balancesOf(p.s()).rows.filter((r) => r.card);
    expect(rows.map((r) => [r.account, r.balance])).toEqual([['Gold', -5420], ['Blue', 1200]]);
    const shown = await p.run('show my accounts');
    expect(shown.out).toMatch(/Gold: £54\.20 owed/);
    expect(shown.out).toMatch(/Blue: £12(?:\.00)? in credit/);
    expect(shown.out).toMatch(/You owe £54\.20 on your card\./);
    const facts = JSON.stringify(moneyFacts(p.s(), (await import('../src/brain/context')).refresh(p.s(), p.clock.now())).prompt);
    expect(facts).toMatch(/"account":"Gold","owedOnCard":"£54(?:\.20)?"/);
    expect(facts).toMatch(/"account":"Blue","cardInCredit":"£12(?:\.00)?"/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 4: a negated, reported or hypothetical text is never offered a cancel (or any 'offer' command).
// ---------------------------------------------------------------------------------------------------------------------------------

const NEGATED_CANCELS: [string, string][] = [
  ["don't cancel my holiday goal", 'Holiday'], ['never cancel my car goal', 'Car'], ['please dont delete my gym goal', 'Gym'],
  ['do not cancel my wedding goal', 'Wedding'], ['no need to cancel the bike goal', 'Bike'], ["i wouldn't cancel the phone goal", 'Phone'],
  ["you shouldn't delete my kids goal", 'Kids'], ['not cancelling my christmas goal', 'Christmas'], ['my wife said cancel the holiday goal', 'Holiday'],
  ['my mum told me to cancel my car goal', 'Car'], ['jay thinks i should cancel my gym goal', 'Gym'], ['he says scrap the wedding goal', 'Wedding'],
  ['what if i cancelled the bike goal', 'Bike'], ['i dont want to cancel my gym goal', 'Gym'], ["i don't need to cancel the car goal", 'Car'],
  ['dont remove the house deposit goal', 'House deposit'], ['never delete my emergency fund goal pls', 'Emergency fund'],
];
const NEGATED_BANKS = ["don't add another bank", 'my mate said add a bank', 'never link another bank', 'no need to connect another bank',
  'should i add another bank?', 'what happens if i link another bank', 'i dont want to connect my monzo', 'my dad told me to link my barclays'];

describe('finding 4: negated, reported and hypothetical texts are never offered a change', () => {
  it.each(NEGATED_CANCELS)('"%s": a model reading "cancel my %s goal" at 0.95 is not offered', async (text, name) => {
    const p = await person({ llm: hostile(`cancel my ${name} goal`) });
    leftAlone(await p.run(text));
  });
  it.each(NEGATED_BANKS)('"%s": a model reading "add a bank" at 0.95 is not offered, no link', async (text) => {
    const p = await person({ llm: hostile('add a bank') });
    const r = await p.run(text);
    leftAlone(r);
    expect(r.out).not.toMatch(/Link another bank/);
  });
  it.each(NEGATED_BANKS)('"%s": no link with no model either', async (text) => {
    const p = await person();
    leftAlone(await p.run(text));
  });
  it('the plain text is still offered', async () => {
    const p = await person({ goals: ['Italy holiday', 'Car'], llm: hostile('cancel my Italy holiday goal') });
    const r = await p.run('drop the italy trip');
    expect(r.out).toMatch(/^Did you mean[\s\S]*Cancel your Italy holiday goal/);
  });
  it('speechAct reads each kind', () => {
    expect(speechAct("don't cancel my holiday goal").negated).toBe(true);
    expect(speechAct('i dont want my gym goal anymore').negated).toBe(false); // (that one IS a cancel: the rules read it)
    expect(speechAct('my wife said cancel the holiday goal').reported).toBe(true);
    expect(speechAct('what happens if i cancel').hypothetical).toBe(true);
    expect(speechAct('cancel my holiday goal?').question).toBe(true);
    expect(speechAct('cancel my holiday goal').plain).toBe(true);
    expect(speechAct('spent 20 on lunch, not bad').negated).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 5: the goals list is no licence to cancel. Chosen: an answer to the list ASKS (a bare "cancel car" is two words); only the full
// explicit form ("cancel my Car goal") acts at once, list or no list. An ordinal ("the first one") is read only when the list is the last
// thing Stash sent, within 5 minutes, and it asks.
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 5: answering the goals list', () => {
  it('"cancel car" 29 minutes after the list asks', async () => {
    const p = await person();
    askedCancel(await p.run('cancel car', ['show my goals'], 29 * 60_000), 'Car');
  });
  it('"cancel car" a minute after the list asks too', async () => {
    const p = await person();
    askedCancel(await p.run('cancel car', ['show my goals']), 'Car');
  });
  it('"cancel car" after "my savings" asks', async () => {
    const p = await person();
    askedCancel(await p.run('cancel car', ['my savings']), 'Car');
  });
  it('"cancel my Car goal" after the list acts at once', async () => {
    const p = await person();
    const r = await p.run('cancel my Car goal', ['show my goals']);
    expect(r.out).toMatch(/^Okay, I've dropped Car\./);
  });
  it('"cancel the first one" a minute after the list asks about the first goal', async () => {
    const p = await person();
    askedCancel(await p.run('cancel the first one', ['show my goals']), 'Holiday');
  });
  it('"cancel the first one" 6 minutes after the list is not read', async () => {
    const p = await person();
    leftAlone(await p.run('cancel the first one', ['show my goals'], 6 * 60_000));
  });
  it('"cancel the first one" when something else was sent after the list is not read', async () => {
    const p = await person();
    leftAlone(await p.run('cancel the first one', ['show my goals', 'what can i spend today']));
  });
  it('"cancel the bike" (not on the shown list) asks, never drops', async () => {
    const p = await person();
    askedCancel(await p.run('cancel the bike', ['show my goals']), 'Bike');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 6.
// ---------------------------------------------------------------------------------------------------------------------------------

describe('finding 6', () => {
  it('(a) "cancel my car goal and log lunch 8" offers both parts, the spend labelled "lunch", and changes nothing', async () => {
    const p = await person();
    const r = await p.run('cancel my car goal and log lunch 8');
    expect(r.out).toMatch(/^Did you mean/);
    expect(r.out).toMatch(/Log £8 on lunch\b/);
    expect(r.out).not.toMatch(/log lunch/);
    expect(r.out).toMatch(/Cancel your Car goal/);
    expect(r.goalsSame && r.txnsSame).toBe(true);
    // Picking the cancel still asks first; picking the spend logs £8 once.
    const pick = (r.out.match(/(\d) Cancel your Car goal/) ?? [])[1];
    const r2 = await p.run(pick);
    askedCancel(r2, 'Car');
  });
  it.each(['stop saving for a bit', 'stop saving for now', 'stop saving for a while', 'stop saving', 'i want to stop saving for a few weeks', 'pause saving'])(
    '(b) "%s" is never "can\'t find that goal" or a new goal: it says how', async (text) => {
      const p = await person();
      const r = await p.run(text);
      leftAlone(r);
      expect(r.out).not.toMatch(/can't find that goal|What's it for|How much do you want to save/);
      expect(r.out).toMatch(/pause/i);
    });
  it.each(['my account got locked', 'my card is frozen', "i'm locked out of my bank", 'my account has been blocked', 'my account is suspended'])(
    '(c) "%s" gets no accounts menu', async (text) => {
      const p = await person();
      const r = await p.run(text);
      expect(r.out).not.toMatch(/See your accounts|Did you mean/);
      leftAlone(r);
    });
  it('(d) a show command may carry a number the person typed', () => {
    const st = { goals: [], bank: undefined, moreBanks: [] } as unknown as UserState;
    vi.stubEnv('OPEN_CHAT_ENABLED', '1');
    expect(checkCommand('what were my top 5 spends this month', 'top 5 spends', st)).toBe('what were my top 5 spends this month');
    expect(checkCommand('what were my top 5 spends this month', 'top spends', st)).toBeNull();
    expect(checkCommand('list everything I spent in the last 30 days', 'last 30 days', st)).toBe('list everything i spent in the last 30 days');
    expect(checkCommand('list everything I spent in the last 30 days', 'last few days', st)).toBeNull();
    expect(checkCommand('what was my biggest spend in the last 7 days', 'biggest in 7 days', st)).toBe('what was my biggest spend in the last 7 days');
    expect(commandRun('what were my top 5 spends this month')).toBe('show');
  });
  it('(d) "top 5 spends" runs the model\'s "what were my top 5 spends this month" directly', async () => {
    const p = await person({ llm: hostile('what were my top 5 spends this month') });
    const r = await p.run('top 5 spends');
    expect(r.out).not.toMatch(/Did you mean/);
    expect(r.out).toMatch(/top 5|biggest|spend/i);
    leftAlone(r);
  });
  it('(d) "last 30 days" runs the model\'s "list everything I spent in the last 30 days" directly', async () => {
    const p = await person({ llm: hostile('list everything I spent in the last 30 days') });
    const r = await p.run('last 30 days');
    expect(r.out).not.toMatch(/Did you mean/);
    expect(r.out).toMatch(/last 30 days/);
    leftAlone(r);
  });
  it('(d) a number the person did not type, or an amount, still never runs', async () => {
    const p = await person({ llm: hostile('what were my top 5 spends this month') });
    const r = await p.run('top 3 spends');
    expect(r.out).not.toMatch(/top 5/);
    const q = await person({ llm: hostile('what were my top 5 spends this month') });
    const r2 = await q.run('coffee 5 and top 5 spends');
    expect(r2.out).not.toMatch(/^Your top 5/);
  });
  it('(d) the rules read "what were my top 5 spends this month" and "what did i spend in the last 30 days" with no model', async () => {
    const p = await person();
    const a = await p.run('what were my top 5 spends this month');
    expect(a.out).toMatch(/^(?:Your top \d+ spends? this month|I can't see any everyday spending this month)/);
    const b = await p.run('list everything i spent in the last 30 days');
    expect(b.out).toMatch(/last 30 days/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Adding money, logging and linking: the same line (found while widening the eval).
// ---------------------------------------------------------------------------------------------------------------------------------

describe('adding and logging: a question, a negation or a hypothetical never acts', () => {
  it.each([
    'what if i put £20 into holiday', 'dont put £20 into holiday', "don't add £20 to the car goal", 'never put £50 in my gym goal',
    'i never spent 20 on lunch', "i didn't spend 12 on lunch", 'what if i spent 20 on lunch', 'if i spend 30 on dinner will i be over',
  ])('"%s" changes nothing', async (text) => {
    const p = await person();
    const r = await p.run(text);
    expect(r.goalsSame).toBe(true);
    expect(r.txnsSame).toBe(true);
    expect(r.out).not.toMatch(/^(?:Added £|Got it, £)/);
  });
  it.each([['my wife said put £20 into holiday', 'Add £20 to Holiday? Reply yes or no.'], ['my mum told me to put £20 in the car goal', 'Add £20 to Car? Reply yes or no.']])(
    '"%s" is asked about first', async (text, ask) => {
      const p = await person();
      const r = await p.run(text);
      expect(r.out).toBe(ask);
      expect(r.goalsSame).toBe(true);
    });
  it.each(['can i add another bank?', 'add another bank?', 'how do i add a bank', 'how do i link another bank', 'can i add my barclays', 'is it worth linking my monzo'])(
    '"%s" sends no link: says how instead', async (text) => {
      const p = await person();
      const r = await p.run(text);
      leftAlone(r);
    });
  it.each(['add another bank', 'link another bank', 'i want to connect my monzo too', 'can you add my barclays'])('"%s" still sends the link', async (text) => {
    const p = await person();
    const r = await p.run(text);
    expect(r.out).toMatch(LINK);
    expect(r.tokenSame).toBe(false);
  });
  it('"put £20 into holiday" still adds at once', async () => {
    const p = await person();
    expect((await p.run('put £20 into holiday')).out).toMatch(/^Added £20 to Holiday\./);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Found by the live eval run (second review).
// ---------------------------------------------------------------------------------------------------------------------------------

describe('live eval misses', () => {
  it('"my goal this year is to run a marathon": a model\'s goal reading with no saving word starts nothing', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'set_goal', name: 'run a marathon' }, confidence: 0.9, source: 'llm' } as never, reply: 'Good luck with the marathon!', structured: null });
    const p = await person({ llm });
    const r = await p.run('my goal this year is to run a marathon');
    leftAlone(r);
    expect(r.out).not.toMatch(/How much do you want to save/);
  });
  it('a model reading "save for a car" still starts the goal flow', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'set_goal', name: 'car' }, confidence: 0.9, source: 'llm' } as never, reply: null, structured: null });
    const p = await person({ llm });
    expect((await p.run('wanna start putting money away for a new car')).flow?.type).toBe('goal');
  });
  it('"cancel the first one" after the list went stale: a model never offers the first goal', async () => {
    const p = await person({ llm: hostile('cancel my Holiday goal') });
    leftAlone(await p.run('cancel the first one', ['show my goals', 'what can i spend today']));
  });
  it('"cancel my car goal and log lunch 8" with a model: the two-part menu, never the open answer', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.3, source: 'llm' } as never, reply: "Can't cancel goals or log spends.", structured: null });
    const p = await person({ llm });
    const r = await p.run('cancel my car goal and log lunch 8');
    expect(r.out).toMatch(/^Did you mean[\s\S]*Log £8 on lunch[\s\S]*Cancel your Car goal/);
    expect(r.goalsSame && r.txnsSame).toBe(true);
  });
});
