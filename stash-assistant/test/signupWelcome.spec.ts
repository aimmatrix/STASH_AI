// Owner, 21 Nov 2026: the sign-up welcome and the payment profile.
//
//   - The first text thanks them for joining and lists what Stash does: send money by text, manage money and book payments, weekly
//     budgets with daily and weekly insights, goals, and a payment link or request. Only what this person can use is listed.
//   - Right after the bank links (REQUESTS_ENABLED=1 with SPLIT_ENABLED=1): the payment profile. When the bank gave the account's own
//     number (Plaid Auth and the others) it is offered, with the sign-up name when that is a full name, so one yes sets it up; otherwise
//     the details are asked for. Then the first look at their money, as before. Flags unset: sign-up exactly as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import * as lc from '../src/copy/linking';
import * as payeeCopy from '../src/copy/payee';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink } from '../src/brain/linking';
import { createDemoBank } from '../src/bank';
import { createVault } from '../src/bank/vault';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import type { LinkedBank } from '../src/bank/types';
import type { Deps, OutboundMessage } from '../src/types';

const START = '2026-11-09T09:00:00Z';
const PHONE = '+447700900123';
const TEST_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
const SORT_DIGITS = '401162';
const ACC = '87654321';

afterEach(() => vi.unstubAllEnvs());

/** The same count test/onboardingTrim.spec.ts uses: prose sentences only (links, bullets and labels ending in a colon are not counted). */
function sentences(text: string): number {
  let n = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || /^https?:\/\/\S+$/.test(line) || /^(?:[•]|\d+\s)/.test(line) || line.endsWith(':')) continue;
    n += line.split(/(?<=[.!?])\s+/).filter((s) => /\p{L}|\p{N}/u.test(s)).length;
  }
  return n;
}

function flags(on: boolean) {
  for (const f of ['SPLIT_ENABLED', 'REQUESTS_ENABLED', 'SEND_MONEY_ENABLED', 'SEND_LATER_ENABLED']) vi.stubEnv(f, on ? '1' : '');
}

/** A bank-in-chat sign-up; `own` = the bank gives the current account's own number (as Plaid /auth/get does). */
async function signUpAndLink(o: { name?: string; own: boolean }) {
  const store = createStore();
  const clock = createClock(START);
  const vault = createVault({ BANK_TOKEN_KEY: TEST_KEY });
  const recorder = createRecordingSender(store, clock);
  /** What the person received, word for word (the store's thread keeps a masked message masked). */
  const received: OutboundMessage[] = [];
  const send = (async (...a: Parameters<typeof recorder>) => { const m = await recorder(...a); received.push({ ...m, text: a[2] }); return m; }) as typeof recorder;
  const deps: Deps = {
    store, clock, llm: null, send, library: createCategoryLibrary(), baseUrl: 'https://stash.test',
    bank: { providers: {} as never, vault },
  };
  const { userId } = await onboardUser(deps, { name: o.name ?? 'Sam Rivers', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
  const intro = store.require(userId).outbox.map((m) => m.text);
  const demo = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
  const linked: LinkedBank = {
    ...demo, provider: 'plaid', institution: 'Monzo', credential: 'access-sandbox',
    accounts: [{ id: 'cur', name: 'Current', type: 'TRANSACTION', currency: 'GBP', balance: 0, used: true, ...(o.own ? { own: { sortCode: SORT_DIGITS, accountNumber: ACC } } : {}) }],
  };
  const before = received.length;
  await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
  const s = () => store.require(userId);
  const afterLink = received.slice(before);
  const say = async (text: string): Promise<OutboundMessage[]> => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { store, deps, userId, s, say, intro, afterLink };
}

const texts = (m: OutboundMessage[]) => m.map((x) => x.text);

describe('the welcome', () => {
  it('thanks them and lists all five things when they are switched on (UK)', () => {
    flags(true);
    const text = lc.intro('sam', undefined, { country: 'GB' });
    expect(text.split('\n')[0]).toBe("Hey Sam 👋 Thank you for joining Stash, I'm so glad you're here.");
    expect(text).toContain('• Send money: just text "send £20 to Jay"');
    expect(text).toContain('• Manage your money and schedule payments for later');
    expect(text).toContain('• Weekly budgets, with daily insights and a weekly recap every Sunday');
    expect(text).toContain('• Save up for goals');
    expect(text).toContain('• A payment link to send people, or a request for an amount, so they can pay you by transfer');
    expect(text).toContain('You get 7 days free, no card needed, and you can text STOP any time to stop.'); // R7-12
    expect(sentences(text)).toBeLessThanOrEqual(2);
    expect(text).not.toContain('?');
    expect(checkMessage(text, 'intro')).toEqual([]);
  });

  it('never lists what this person cannot use: switches off, or a bank outside the UK', () => {
    flags(false);
    const off = lc.intro('sam', undefined, { country: 'GB' });
    expect(off).not.toMatch(/Send money|schedule payments|payment link/);
    expect(off).toContain('• Save up for goals');
    flags(true);
    const ng = lc.intro('sam', undefined, { country: 'NG' });
    expect(ng).not.toMatch(/Send money|schedule payments/); // sending money needs a UK bank
    expect(ng).toContain('payment link');
    const unknown = lc.intro('sam', undefined, { country: null });
    expect(unknown).not.toMatch(/Send money|payment link/);
  });

  it('is the first text of a real sign-up, then the bank link', async () => {
    flags(true);
    const w = await signUpAndLink({ own: true });
    expect(w.intro[0]).toContain('Thank you for joining Stash');
    expect(w.intro[0]).toContain('Send money');
    expect(w.intro[1]).toContain('/link/');
    expect(w.intro).toHaveLength(2);
  });
});

describe('the payment profile right after the bank links', () => {
  it('the bank gave the number and the sign-up name is a full name: one yes sets it up, then the first look', async () => {
    flags(true);
    const w = await signUpAndLink({ own: true });
    expect(w.afterLink.map((m) => m.kind)).toEqual(['bank_linked', 'question']);
    const offer = w.afterLink[1].text;
    expect(offer).toBe("Let's set up your payment profile, so people can pay you from your link. Shall I use your Monzo account ending 4321, in the name Sam Rivers?");
    expect(sentences(offer)).toBeLessThanOrEqual(2);
    // The thread a model may read keeps the offer without the name (PRIVACY, as the read-back).
    expect(w.s().outbox.at(-1)!.text).not.toContain('Sam Rivers');
    expect(w.s().onboarding!.step).toBe('payee');

    const out = await w.say('yes');
    expect(out.map((m) => m.kind)).toEqual(['reply', 'digest']);
    expect(out[0].text).toBe('Done, your payment profile uses your account ending 4321. Text "request £20" any time for a link people can pay.');
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountName: 'Sam Rivers', sortCode: SORT_DIGITS, accountNumber: ACC, source: 'bank' });
    expect(w.s().payee!.confirmedAt).toBeDefined();
    expect(w.s().onboarding!.step).toBe('goal');
    expect(w.s().flow).toBeUndefined();
  });

  it('a one-word sign-up name: the yes asks for the full name, then it is saved', async () => {
    flags(true);
    const w = await signUpAndLink({ own: true, name: 'Sam' });
    expect(w.afterLink[1].text).toBe("Let's set up your payment profile, so people can pay you from your link. Shall I use your Monzo account ending 4321?");
    expect(texts(await w.say('yes'))).toEqual([payeeCopy.PROFILE_ASK_NAME]);
    const out = await w.say('Sam Rivers');
    expect(out.map((m) => m.kind)).toEqual(['reply', 'digest']);
    expect(w.s().payee).toMatchObject({ accountName: 'Sam Rivers', source: 'bank' });
    expect(w.s().onboarding!.step).toBe('goal');
  });

  it('no number from the bank: the details are asked for, read back masked, and saved on yes', async () => {
    flags(true);
    const w = await signUpAndLink({ own: false });
    expect(w.afterLink[1].text).toBe("Let's set up your payment profile, so people can pay you from your link. Send your sort code, account number and the name on the account, or reply skip.");
    const back = await w.say('Sam Rivers 20-00-00 55779911');
    expect(texts(back)).toEqual(['Got it: Sam Rivers, account ending 9911. Use it for your payment profile?']);
    expect(w.s().inbox.at(-1)!.text).toBe(payeeCopy.INBOX_PLACEHOLDER);
    const out = await w.say('yes');
    expect(out.map((m) => m.kind)).toEqual(['reply', 'digest']);
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountName: 'Sam Rivers', sortCode: '200000', accountNumber: '55779911', source: 'typed' });
  });

  it('"no" to the bank\'s account asks for other details; "skip" moves on with nothing saved', async () => {
    flags(true);
    const w = await signUpAndLink({ own: true });
    expect(texts(await w.say('no'))).toEqual(['No problem. Send your sort code, account number and the name on the account, or reply skip.']);
    const out = await w.say('skip');
    expect(out.map((m) => m.text)[0]).toBe(payeeCopy.LEFT_FOR_NOW);
    expect(out.map((m) => m.kind)).toEqual(['reply', 'digest']);
    expect(w.s().payee).toBeUndefined();
    expect(w.s().onboarding!.step).toBe('goal');
  });

  it('a text about something else is answered as itself, then sign-up carries on (the question is let go, asked once)', async () => {
    flags(true);
    const w = await signUpAndLink({ own: true });
    const out = await w.say('spent £5 on coffee');
    expect(out.at(-1)!.kind).toBe('digest');
    expect(out.length).toBeLessThanOrEqual(2);
    expect(w.s().txns.some((t) => t.amount === -500 && t.type === 'cash_manual')).toBe(true); // the spend is never lost
    expect(w.s().onboarding!.step).toBe('goal');
    expect(w.s().flow).toBeUndefined();
    // Asked once: the after-split question does not ask again.
    expect((w.s().asked ?? []).filter((e) => e.key === 'payee:ask')).toHaveLength(1);
  });

  it('switches unset: no payment-profile step, the first look follows the bank at once (as before)', async () => {
    flags(false);
    const w = await signUpAndLink({ own: true });
    expect(w.afterLink.map((m) => m.kind)).toEqual(['bank_linked', 'digest']);
    expect(w.s().onboarding!.step).toBe('goal');
  });
});
