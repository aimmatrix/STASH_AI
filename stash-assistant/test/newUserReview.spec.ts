// New-user review, 3 Dec 2026: a brand-new person was walked through sign-up, the bank link, the first look and the three features on
// a local server against Plaid's sandbox bank. What that found, pinned here:
//
//   - The first question of sign-up (the payment profile) took a bare "yes" as "I'd sent you something else since, so I haven't saved
//     anything": the flow was stamped with the time the bank read BEGAN, and the question went out seconds later, after the read.
//   - An account nicknamed "Ammad" made every transfer to a "Muhammad ..." a move to the person's own account (a name inside a word).
//   - A short-term lender ("Wage Day Advance") was listed as money "sent to people".
//   - "£140 of it was bills. The most went on bills (£1,301)." read as two answers to one question.
//   - With no regular money in, the week line under "£917 came in" said the bills "come to more than I can see coming in".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import * as lc from '../src/copy/linking';
import * as askCopy from '../src/copy/ask';
import * as interruptCopy from '../src/copy/interrupt';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink } from '../src/brain/linking';
import { createDemoBank } from '../src/bank';
import { createVault } from '../src/bank/vault';
import { namesOwn, partyNamesOwn } from '../src/bank/own';
import { mapLunchFlowTxn } from '../src/bank/lunchflow';
import { isOrganisationName } from '../src/engine/normalise';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import type { LinkedBank } from '../src/bank/types';
import type { Deps, OutboundMessage, WeekPlan } from '../src/types';

const START = '2026-11-09T09:00:00Z';
const TEST_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';

afterEach(() => vi.unstubAllEnvs());

/** Sign-up with a bank read that takes real time: the clock moves on a few seconds before every message Stash sends. */
async function signUpWithSlowRead(name: string) {
  for (const f of ['SPLIT_ENABLED', 'REQUESTS_ENABLED', 'SEND_MONEY_ENABLED', 'CORE_THREE_ENABLED']) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock(START);
  const recorder = createRecordingSender(store, clock);
  const send = (async (...a: Parameters<typeof recorder>) => { clock.advanceMinutes(0.05); return recorder(...a); }) as typeof recorder;
  const deps: Deps = {
    store, clock, llm: null, send, library: createCategoryLibrary(), baseUrl: 'https://stash.test',
    bank: { providers: {} as never, vault: createVault({ BANK_TOKEN_KEY: TEST_KEY }) },
  };
  const { userId } = await onboardUser(deps, { name, phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const demo = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
  const linked: LinkedBank = {
    ...demo, provider: 'plaid', institution: 'Monzo', credential: 'access-sandbox',
    accounts: [{ id: 'cur', name: 'Current', type: 'TRANSACTION', currency: 'GBP', balance: 0, used: true, own: { sortCode: '401162', accountNumber: '87654321' } }],
  };
  await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
  const say = async (text: string): Promise<OutboundMessage[]> => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { s: () => store.require(userId), say };
}

describe("a new person's first answer at sign-up", () => {
  it('"yes" to the payment profile is taken, though the bank read took a few seconds', async () => {
    const w = await signUpWithSlowRead('Sam Rivers');
    expect(w.s().outbox.at(-1)!.text).toContain("Let's set up your payment profile");
    const out = await w.say('yes');
    expect(out.map((m) => m.text)).not.toContain(interruptCopy.SENT_SINCE_PAYEE);
    expect(out[0].text).toBe('Done, your payment profile uses your account ending 4321. Text "request £20" any time for a link people can pay.');
    expect(out[1].text).toContain("Here's your last 30 days:");
    expect(w.s().payee).toMatchObject({ accountName: 'Sam Rivers', source: 'bank' });
  });

  it('"no" is taken too (other details are asked for), and "skip" brings the first look', async () => {
    const w = await signUpWithSlowRead('Sam Rivers');
    const out = await w.say('no');
    expect(out.map((m) => m.text)).toEqual(['No problem. Send your sort code, account number and the name on the account, or reply skip.']);
    const skipped = await w.say('skip');
    expect(skipped.at(-1)!.text).toContain("Here's your last 30 days:");
    expect(w.s().payee).toBeUndefined();
  });
});

describe('a name inside another word is not the person\'s own account', () => {
  it('a nickname inside a person\'s name is no match; whole words and product names still are', () => {
    expect(partyNamesOwn('Muhammad Usman', ['Ammad'])).toBe(false);
    expect(partyNamesOwn('MOHAMMAD SOHAIL KHAN', ['Ammad'])).toBe(false);
    expect(partyNamesOwn('Ammad', ['Ammad'])).toBe(true);
    expect(partyNamesOwn('AMMAD SAVER', ['Ammad'])).toBe(true);
    expect(partyNamesOwn('Easy Access Saver', ['Easy Access Saver'])).toBe(true);
    expect(partyNamesOwn('EASYSAVER', ['Saver'])).toBe(true); // (a product name inside one word, as money in has always matched)
    expect(namesOwn('FROM EASYSAVER', ['Saver'])).toBe(true); // (unchanged: bank wording outside a named party)
  });

  it('a Lunch Flow transfer to someone whose name holds the nickname is a payment to a person, counted', () => {
    const t = mapLunchFlowTxn({ id: 1, date: '2026-11-20', amount: -32, description: 'To MOHAMMAD SOHAIL KHAN', merchant: 'Chase' } as never, { id: 'a', card: false, name: 'Ammad' }, ['Ammad']);
    expect(t.type).toBe('faster_payment');
    expect(t.counterparty).toBe('MOHAMMAD SOHAIL KHAN');
    const own = mapLunchFlowTxn({ id: 2, date: '2026-11-20', amount: -50, description: 'To Ammad', merchant: 'Chase' } as never, { id: 'a', card: false, name: 'Ammad' }, ['Ammad']);
    expect(own.type).toBe('transfer_own');
  });
});

describe('a lender is a company', () => {
  it('never a person money was "sent to"', () => {
    expect(isOrganisationName('Wage Day Advance')).toBe(true);
    expect(isOrganisationName('PAYDAY UK')).toBe(true);
    expect(isOrganisationName('Jay Patel')).toBe(false);
  });
});

describe('the spend summary of a period', () => {
  it('regular bills and one-off bills are told apart when both are said', () => {
    expect(askCopy.periodSpent('this month so far', { total: '£1,669' }, '£140', { what: 'bills', amount: '£1,301' }))
      .toBe('*£1,669 spent this month so far.* £140 of it was regular bills. The most went on other bills (£1,301).');
  });
  it('is as before otherwise', () => {
    expect(askCopy.periodSpent('last week', { total: '£300' }, '£140', { what: 'food', amount: '£90' }))
      .toBe('*£300 spent last week.* £140 of it was bills. The most went on food (£90).');
  });
});

describe('the week at sign-up with no regular money in', () => {
  const plan = { incomeWeekly: 0, obligationsWeekly: 3200, goalsWeekly: 0, budget: 0, available: 0, shortfall: true } as unknown as WeekPlan;
  it('says why, and never that the bills are more than what came in', () => {
    const text = lc.budget({ plan, allowanceToday: 0, goals: [], ask: true });
    expect(text).toContain("I can't see regular money coming in yet, so I've set your week at *£0* for now.");
    expect(text).not.toContain('more than I can see coming in');
    expect(text).toContain("Is there money I'm missing?");
  });
  it('with a regular income the bills line is as before', () => {
    const text = lc.budget({ plan: { ...plan, incomeWeekly: 2000 }, allowanceToday: 0, goals: [] });
    expect(text).toContain("Your bills come to more than I can see coming in, so I've set your week at *£0* for now.");
  });
});
