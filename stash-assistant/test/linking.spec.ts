// Linking a real bank in the chat: country routing, the TrueLayer and Mono
// adapters, the category library, naira, the conversation from sign-up to
// "done", subscription reminders and the 7-day trial. No network: providers get
// fake fetches.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, toIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink, failLink } from '../src/brain/linking';
import { trialPhase } from '../src/brain/trial';
import { advance, setTime } from '../src/scheduler/scheduler';
import { countryFromPhone, countryList, parseCountryReply, providerFor, signupCountry } from '../src/bank/countries';
import { askCountry, countryNotYet } from '../src/copy/linking';
import { createDemoBank } from '../src/bank';
import { createMono, mapMonoTxn } from '../src/bank/mono';
import { createTrueLayer, mapTrueLayerTxn } from '../src/bank/truelayer';
import { LinkError, type LinkedBank } from '../src/bank/types';
import { categoriseWithLibrary, createCategoryLibrary, learnFromUser } from '../src/engine/categoryLibrary';
import { analyse } from '../src/engine/analyse';
import { formatMoney, parseMoney, withCurrency } from '../src/money';
import { extractNumbers } from '../src/brain/guard';
import { FakeLlm } from '../src/brain/llm';
import type { CategoriseResult, Deps, OutboundMessage, Txn } from '../src/types';

const START = '2026-11-09T09:00:00Z'; // Monday

function setup(o: { llm?: FakeLlm | null; start?: string } = {}) {
  const store = createStore();
  const clock = createClock(o.start ?? START);
  const library = createCategoryLibrary();
  const deps: Deps = {
    store, clock, llm: o.llm ?? null, send: createRecordingSender(store, clock), library, baseUrl: 'https://stash.test',
  };
  return { store, clock, deps, library };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
  }
}

const say = async (deps: Deps, userId: string, text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);

async function demoLinked(personaId = 'sam', now = new Date(START)): Promise<LinkedBank> {
  return createDemoBank(() => now).finish({ token: 't', callbackUrl: 'x', query: { persona: personaId } });
}

// ---------------------------------------------------------------------------

describe('country routing', () => {
  it('reads the country from the phone number', () => {
    expect(countryFromPhone('+447700900123')).toBe('GB');
    expect(countryFromPhone('+2348012345678')).toBe('NG');
    expect(countryFromPhone('+15555550100')).toBeUndefined();
  });

  it('understands the reply that corrects it', () => {
    expect(parseCountryReply('2')).toBe('NG');
    expect(parseCountryReply('Nigeria')).toBe('NG');
    expect(parseCountryReply("I'm in Nigeria")).toBe('NG');
    expect(parseCountryReply('naija')).toBe('NG');
    expect(parseCountryReply('1')).toBe('GB');
    expect(parseCountryReply('the UK')).toBe('GB');
    expect(parseCountryReply('England')).toBe('GB');
    expect(parseCountryReply('what?')).toBeUndefined();
  });

  it('uses TrueLayer for the UK and Mono for Nigeria, and Plaid is one env line away', () => {
    expect(providerFor('GB', {})).toBe('truelayer');
    expect(providerFor('NG', {})).toBe('mono');
    expect(providerFor('GB', { BANK_PROVIDER_GB: 'plaid' })).toBe('plaid');
    expect(providerFor('GB', { BANK_PROVIDER_GB: 'nonsense' })).toBe('truelayer');
  });
});

describe('naira', () => {
  it('formats in the user\'s currency and defaults to pounds', () => {
    expect(formatMoney(2300)).toBe('£23');
    expect(withCurrency('NGN', () => formatMoney(10_000_000))).toBe('₦100,000');
    expect(withCurrency('NGN', () => formatMoney(450))).toBe('₦4.50');
  });

  it('keeps the currency across awaits', async () => {
    const got = await withCurrency('NGN', async () => {
      await new Promise((r) => setTimeout(r, 1));
      return formatMoney(500_000);
    });
    expect(got).toBe('₦5,000');
  });

  it('parses ₦ and naira, and the number guard sees ₦ figures', () => {
    expect(parseMoney('spent ₦5,000 on suya')).toBe(500_000);
    expect(parseMoney('2000 naira for data')).toBe(200_000);
    const tokens = extractNumbers('You have ₦12,500 left');
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ value: 12500, money: true });
  });
});

describe('TrueLayer adapter', () => {
  it('maps transactions the way truelayer-sync does', () => {
    expect(mapTrueLayerTxn({ transaction_id: 'a', timestamp: '2026-11-08T10:00:00Z', description: 'TESCO STORES 3317', amount: 12.5, transaction_type: 'DEBIT', transaction_category: 'PURCHASE' }))
      .toEqual({ id: 'tl_a', date: '2026-11-08', amount: -1250, description: 'TESCO STORES 3317', type: 'card' });
    expect(mapTrueLayerTxn({ transaction_id: 'b', timestamp: '2026-11-08T10:00:00Z', description: 'NETFLIX', amount: -10.99, transaction_type: 'DEBIT', transaction_category: 'DIRECT_DEBIT' }).type).toBe('direct_debit');
    expect(mapTrueLayerTxn({ transaction_id: 'c', timestamp: '2026-11-08T10:00:00Z', description: 'ACME LTD', amount: 2000, transaction_type: 'CREDIT', transaction_category: 'CREDIT' }))
      .toMatchObject({ amount: 200000, type: 'bacs' });
    expect(mapTrueLayerTxn({ transaction_id: 'd', timestamp: '2026-11-08T10:00:00Z', description: 'TO SAVINGS ACCOUNT 1', amount: 50, transaction_type: 'DEBIT', transaction_category: 'TRANSFER' }, ['SAVINGS ACCOUNT 1']).type)
      .toBe('transfer_own');
  });

  it('builds the sandbox auth URL with the mock bank and the token as state', async () => {
    const tl = createTrueLayer({ clientId: 'sandbox-x', clientSecret: 's', redirectUri: 'http://localhost:3000/callback', live: false });
    const { url } = await tl.start({ token: 'tok123', callbackUrl: 'ignored', userId: 'u', name: 'Sam', country: 'GB' });
    const u = new URL(url);
    expect(u.origin).toBe('https://auth.truelayer-sandbox.com');
    expect(u.searchParams.get('state')).toBe('tok123');
    expect(u.searchParams.get('providers')).toContain('uk-cs-mock');
    expect(u.searchParams.get('redirect_uri')).toBe('http://localhost:3000/callback');
  });

  it('exchanges the code and pulls current accounts and cards, not savings', async () => {
    const calls: string[] = [];
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    const f = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url.replace(/\?.*/, ''));
      if (url.endsWith('/connect/token')) return json({ access_token: 'at' });
      if (url.endsWith('/data/v1/accounts')) return json({ results: [
        { account_id: 'cur', account_type: 'TRANSACTION', display_name: 'CURRENT', currency: 'GBP', provider: { display_name: 'MOCK' } },
        { account_id: 'sav', account_type: 'SAVINGS', display_name: 'SAVINGS', currency: 'GBP' },
      ] });
      if (url.endsWith('/data/v1/cards')) return json({ results: [{ account_id: 'card', display_name: 'CARD', currency: 'GBP' }] });
      if (url.includes('/balance')) return json({ results: [{ current: 100 }] });
      if (url.includes('/accounts/cur/transactions')) return json({ results: [{ transaction_id: '1', timestamp: '2026-11-01T09:00:00Z', description: 'PRET', amount: -4.5, transaction_type: 'DEBIT', transaction_category: 'PURCHASE' }] });
      if (url.includes('/accounts/sav/transactions')) return json({ results: [{ transaction_id: '2', timestamp: '2026-11-01T09:00:00Z', description: 'INTEREST', amount: 1, transaction_type: 'CREDIT' }] });
      if (url.includes('/cards/card/transactions')) return json({ results: [{ transaction_id: '3', timestamp: '2026-11-02T09:00:00Z', description: 'AMAZON', amount: 20, transaction_type: 'DEBIT' }] });
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    const tl = createTrueLayer({ clientId: 'sandbox-x', clientSecret: 's', redirectUri: 'http://localhost:3000/callback', live: false }, f, () => new Date(START));
    const linked = await tl.finish({ token: 't', callbackUrl: '', query: { code: 'c', state: 't' } });
    expect(linked.institution).toBe('MOCK');
    expect(linked.accounts.map((a) => [a.id, a.used])).toEqual([['cur', true], ['sav', false], ['card', true]]);
    expect(linked.txns.map((t) => t.id).sort()).toEqual(['tl_1', 'tl_3']);
    expect(calls).toContain('https://auth.truelayer-sandbox.com/connect/token');
  });

  it('turns a cancel at the bank into a plain reason', async () => {
    const tl = createTrueLayer({ clientId: 'sandbox-x', clientSecret: 's', redirectUri: 'r', live: false });
    await expect(tl.finish({ token: 't', callbackUrl: '', query: { error: 'access_denied' } })).rejects.toThrow('You cancelled at your bank.');
  });
});

describe('Mono adapter', () => {
  it('reads Nigerian narrations: NIP transfers are people, POS is a card spend', () => {
    expect(mapMonoTxn({ id: 'x', narration: 'NIP/KUDA/SAMUEL OLAMIDE/TRANSFER 1', amount: 5873150, type: 'credit', date: '2026-11-09T14:01:43Z' }))
      .toEqual({ id: 'mono_x', date: '2026-11-09', amount: 5873150, description: 'SAMUEL OLAMIDE', type: 'faster_payment' });
    expect(mapMonoTxn({ id: 'y', narration: 'POS PURCHASE SHOPRITE LEKKI', amount: 1250000, type: 'debit', date: '2026-11-08T12:00:00Z' }))
      .toMatchObject({ amount: -1250000, description: 'SHOPRITE LEKKI', type: 'card' });
    expect(mapMonoTxn({ id: 'z', narration: 'ATM WDL GTB IKEJA', amount: 2000000, type: 'debit', date: '2026-11-08T12:00:00Z' }).type).toBe('atm');
  });

  const monoFake = (o: { status?: string; currency?: string; processingTimes?: number } = {}) => {
    const bodies: Record<string, unknown>[] = [];
    let processing = o.processingTimes ?? 0;
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.body) bodies.push(JSON.parse(String(init.body)));
      if (url.endsWith('/v2/accounts/initiate')) return json({ status: 'successful', data: { mono_url: 'https://link.mono.co/ABC', customer: 'cust1' } });
      if (url.endsWith('/v2/accounts')) return json({ data: [
        { id: '6af1aaaa00000000000000a1', customer: { id: 'someone-else' } },
        { id: '6af1aaaa00000000000000b2', customer: { id: 'cust1' } },
        { id: '6af1aaaa00000000000000b1', customer: { id: 'cust1' } },
      ] });
      if (url.endsWith('/v2/accounts/6af1aaaa00000000000000b2')) {
        const status = processing-- > 0 ? 'PROCESSING' : 'AVAILABLE';
        return json({ data: { meta: { data_status: status }, account: { name: 'ADA OKAFOR', currency: o.currency ?? 'NGN', balance: 10_000_000, institution: { name: 'GTBank' } } } });
      }
      if (url.includes('/transactions')) return json({ data: [{ id: 't1', narration: 'POS PURCHASE SHOPRITE', amount: 500000, type: 'debit', date: '2026-11-05T10:00:00Z' }] });
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    return { f, bodies };
  };

  it('starts with the user\'s name and our callback, and keeps the customer id', async () => {
    const { f, bodies } = monoFake();
    const mono = createMono({ secretKey: 'test_sk_x', live: false }, f);
    const got = await mono.start({ token: 'tok', callbackUrl: 'https://stash.test/link/tok/back', userId: 'u_234', name: 'Ada', email: 'ada@example.com', country: 'NG' });
    expect(got).toEqual({ url: 'https://link.mono.co/ABC', meta: { customer: 'cust1' } });
    expect(bodies[0]).toMatchObject({ customer: { name: 'Ada', email: 'ada@example.com' }, scope: 'auth', redirect_url: 'https://stash.test/link/tok/back', meta: { ref: 'tok' } });
  });

  it('finds the newest account for this customer when the hosted link sends status=linked, waiting out PROCESSING', async () => {
    const { f } = monoFake({ processingTimes: 2 });
    const mono = createMono({ secretKey: 'test_sk_x', live: false }, f, { sleep: async () => {} });
    const linked = await mono.finish({ token: 'tok', callbackUrl: '', query: { status: 'linked', reason: 'account_linked' }, meta: { customer: 'cust1' } });
    expect(linked.accounts[0]).toMatchObject({ id: '6af1aaaa00000000000000b2', balance: 10_000_000 });
    expect(linked.institution).toBe('GTBank');
    expect(linked.currency).toBe('NGN');
    expect(linked.txns).toHaveLength(1);
  });

  it('says why when the link stopped, and refuses non-naira accounts', async () => {
    const mono = createMono({ secretKey: 'test_sk_x', live: false }, monoFake({ currency: 'USD' }).f, { sleep: async () => {} });
    await expect(mono.finish({ token: 't', callbackUrl: '', query: { status: 'failed', reason: 'user_cancelled' } })).rejects.toThrow('user cancelled');
    await expect(mono.finish({ token: 't', callbackUrl: '', query: { status: 'linked' }, meta: { customer: 'cust1' } })).rejects.toBeInstanceOf(LinkError);
  });
});

describe('category library', () => {
  const txn = (id: string, description: string, amount = -1500): Txn => ({ id, date: '2026-11-05', amount, description, type: 'card' });
  const ai = (results: CategoriseResult[] | null) => new FakeLlm({}) as FakeLlm & { categorise: (items: unknown[]) => Promise<CategoriseResult[] | null>; calls: unknown[][] };

  function llmWith(results: CategoriseResult[] | null) {
    const llm = ai(results);
    llm.calls = [];
    llm.categorise = async (items) => { llm.calls.push(items); return results; };
    return llm;
  }

  it('asks the AI once, keeps confident merchant answers, and reuses them with no AI call', async () => {
    const library = createCategoryLibrary();
    const llm = llmWith([
      { key: 'SHOPRITE LEKKI', category: 'Food', kind: 'merchant', confidence: 0.92 },
      { key: 'MYSTERY CO', category: 'Shopping', kind: 'merchant', confidence: 0.4 },
    ]);
    const first = await categoriseWithLibrary([txn('1', 'SHOPRITE LEKKI'), txn('2', 'MYSTERY CO')], { library, llm, country: 'NG', now: new Date(START) });
    expect(llm.calls).toHaveLength(1);
    expect(first.txns[0]).toMatchObject({ category: 'Food', categoryFrom: 'library' });
    expect(first.txns[1].category).toBeUndefined(); // low confidence: stays a question
    expect(first.stats).toMatchObject({ fromAi: 1, unresolved: 1 });
    expect(library.get('SHOPRITE LEKKI', 'NG')).toMatchObject({ category: 'Food', source: 'ai', country: 'NG' });

    const second = await categoriseWithLibrary([txn('3', 'SHOPRITE LEKKI')], { library, llm: llmWith(null), country: 'NG', now: new Date(START) });
    expect(second.stats).toMatchObject({ fromLibrary: 1, aiCalls: 0 });
    expect(library.get('SHOPRITE LEKKI', 'NG')?.hits).toBe(1);
  });

  it('never stores people or own transfers (they are names)', async () => {
    const library = createCategoryLibrary();
    const llm = llmWith([{ key: 'CHIDI EZE', category: 'Other', kind: 'person', confidence: 0.95 }]);
    await categoriseWithLibrary([txn('1', 'CHIDI EZE')], { library, llm, country: 'NG', now: new Date(START) });
    expect(library.size()).toBe(0);
  });

  it('skips what the rules already know, and survives the AI being down', async () => {
    const library = createCategoryLibrary();
    const llm = llmWith(null);
    const r = await categoriseWithLibrary([txn('1', 'TESCO STORES 3317'), txn('2', 'UNKNOWN THING')], { library, llm, country: 'GB', now: new Date(START) });
    expect(r.stats).toMatchObject({ fromRules: 1, unresolved: 1, aiCalls: 1 });
    expect(llm.calls[0]).toHaveLength(1);
  });

  it("a user's answer beats the AI and isn't overwritten by it", async () => {
    // Task 2.5: one user's answer stays with that user; it beats the AI for everyone only once PROMOTION_MIN_USERS users agree.
    const library = createCategoryLibrary();
    for (const userId of ['u1', 'u2', 'u3']) learnFromUser(library, { userId, country: 'GB', key: 'BOLT', category: 'Transport', now: new Date(START), bankTypes: ['card'] });
    library.set('BOLT', { category: 'Food', kind: 'merchant', source: 'ai', confidence: 0.9, example: 'BOLT', country: 'GB', updatedAt: START, bankType: 'card' });
    expect(library.get('BOLT', 'GB')).toMatchObject({ category: 'Transport', source: 'user' });
  });

  it('a library category stops the "what kind of spending is it?" question', () => {
    const lots = Array.from({ length: 30 }, (_, n) => ({ id: `m${n}`, date: `2026-10-${String(1 + (n % 28)).padStart(2, '0')}`, amount: -2500, description: 'ZXQ HOLDINGS', type: 'card' as const }));
    const before = analyse({ txns: lots, asOf: '2026-11-09' });
    expect(before.questions.some((q) => q.kind === 'unknown_merchant')).toBe(true);
    const after = analyse({ txns: lots.map((t) => ({ ...t, category: 'Shopping' as const, categoryFrom: 'library' as const })), asOf: '2026-11-09' });
    expect(after.questions.some((q) => q.kind === 'unknown_merchant')).toBe(false);
  });
});

describe('email at sign-up', () => {
  it('is required for the launch flow, checked, and saved tidy', async () => {
    const { store, deps } = setup();
    await expect(onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true }))
      .rejects.toThrow('Add your email so I can send your receipts.');
    await expect(onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@nowhere' }))
      .rejects.toThrow('Check your email address');
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: ' Sam@Example.COM ' });
    expect(store.require(userId).profile.email).toBe('sam@example.com');
  });

  it('stays optional for the demo personas', async () => {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    expect(store.require(userId).profile.email).toBeUndefined();
  });
});

describe('the launch conversation (UK number, demo bank)', () => {
  it('intro + link, then approved + digest, goal skipped, budget, subscriptions, reminders, first question', async () => {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    let state = store.require(userId);
    expect(state.outbox.map((m) => m.kind)).toEqual(['intro', 'link']);
    expect(state.outbox[0].text).toContain('7 days free');
    expect(state.outbox[1].text).toContain(`https://stash.test/link/${state.onboarding!.linkToken}`);
    expect(state.outbox[1].text).toContain("I'll use UK banks, or reply 2 if you bank in Nigeria."); // task 6.3: shorter link text
    expect(state.profile).toMatchObject({ country: 'GB', currency: 'GBP', personaId: 'bank' });
    expect(state.profile.trialEndsAt).toBe('2026-11-16T09:00:00.000Z');

    // Texting before linking gets a nudge, not the money engine.
    const nudge = await say(deps, userId, 'what can I spend today?');
    expect(texts(nudge)).toEqual([expect.stringContaining('Tap the link above')]);

    await completeLink(deps, store.require(userId), await demoLinked('sam'), { personaId: 'sam' });
    state = store.require(userId);
    const after = state.outbox.slice(3);
    expect(after.map((m) => m.kind)).toEqual(['bank_linked', 'digest']);
    expect(after[0].text).toContain('approved the link, and I can see 1 account.'); // task 6.3: two sentences
    expect(after[1].text).toContain("Here's your last 30 days:");
    expect(after[1].text).toContain('came in');
    expect(after[1].text).toContain("Is there something you're saving for?");
    expect(state.onboarding!.step).toBe('goal');

    // task 6.3: no separate "no problem" text, so a turn is never more than two messages
    const budgetAndSubs = await say(deps, userId, 'skip');
    expect(budgetAndSubs.map((m) => m.kind)).toEqual(['budget', 'subscriptions']);
    expect(budgetAndSubs[0].text).toMatch(/You can spend about \*£\d+\* this week, roughly \*£\d+\* a day\./);
    expect(budgetAndSubs[1].text).toContain('Want a reminder the day before each one?');
    expect(store.require(userId).onboarding!.step).toBe('reminders');

    const done = await say(deps, userId, 'yes');
    expect(done.map((m) => m.kind)).toEqual(['reply', 'question']); // task 6.3: the "each Sunday" text moved into the intro
    state = store.require(userId);
    expect(state.flags.subReminders).toBe(true);
    expect(state.onboarding!.step).toBe('done');
    expect(state.flags.onboardingQuestionsAsked).toBe(1);
    clean(state.outbox);

    // Now the normal assistant answers.
    const spend = await say(deps, userId, 'what can I spend today?');
    expect(spend[0].text).toMatch(/£/);
  });

  it('a goal named during linking runs the goal flow, then carries on to the budget with the goal in it', async () => {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    await completeLink(deps, store.require(userId), await demoLinked('sam'), { personaId: 'sam' });
    const proposal = await say(deps, userId, '£400 for a holiday by March');
    expect(proposal.at(-1)?.kind).toBe('goal_confirm');
    expect(store.require(userId).onboarding!.step).toBe('goal_flow');
    const next = await say(deps, userId, '1');
    // task 6.3: the budget message carries the goal, so the goal's own "Done" text is left out while linking (two messages, not three)
    expect(next.map((m) => m.kind)).toEqual(['budget', 'subscriptions']);
    expect(next[0].text).toContain('goes to your holiday goal');
  });

  it('switches to Nigeria when they reply 2, and a failed link sends a fresh one', async () => {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Ada', phone: '+447700900999', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const oldToken = store.require(userId).onboarding!.linkToken;
    const switched = await say(deps, userId, '2');
    expect(switched[0].text).toContain('Nigerian banks then');
    const state = store.require(userId);
    expect(state.profile).toMatchObject({ country: 'NG', currency: 'NGN' });
    expect(state.onboarding!.linkToken).not.toBe(oldToken);

    await failLink(deps, state, 'You cancelled at your bank.');
    const last = store.require(userId).outbox.at(-1)!;
    expect(last.text).toContain("That didn't link: You cancelled at your bank.");
    expect(last.text).toContain(store.require(userId).onboarding!.linkToken);
  });

  it('asks for the country when the number is from elsewhere', async () => {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Jo', phone: '+15555550100', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    expect(store.require(userId).outbox[1].text).toContain('Which country do you bank in?');
    const r = await say(deps, userId, 'nigeria');
    expect(r[0].text).toContain('https://stash.test/link/');
    expect(store.require(userId).onboarding!.step).toBe('link');
  });
});

describe('UK_BANKS_ONLY=1: every new person banks in the UK, whatever their number (owner, 3 Dec 2026)', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('off, the number still guesses the country; on, every number is the UK and the UK is the only choice', () => {
    expect(signupCountry('+2348012345678', {})).toBe('NG');
    expect(signupCountry('+15555550100', {})).toBeUndefined();
    const on = { UK_BANKS_ONLY: '1', NORTH_AMERICA_BANKS_ENABLED: '1' };
    for (const phone of ['+447700900123', '+2348012345678', '+15555550100', '+923001234567']) expect(signupCountry(phone, on)).toBe('GB');
    expect(countryList(on).map((c) => c.code)).toEqual(['GB']);
    expect(parseCountryReply('2', on)).toBeUndefined();
    expect(parseCountryReply('nigeria', on)).toBeUndefined();
    expect(parseCountryReply('1', on)).toBe('GB');
    expect(askCountry(on)).toBe('Which country do you bank in?\n1 The UK');
    expect(countryNotYet(on)).toBe("Stash only works with banks in the UK for now. If you bank there, reply 1. If not, text STOP and I won't message you again.");
  });

  it.each([['Nigerian', '+2348012345678'], ['US', '+15555550100'], ['Pakistani', '+923001234567']])('a %s number gets the UK bank link in pounds, with no country question and no way out to Nigeria', async (_, phone) => {
    vi.stubEnv('UK_BANKS_ONLY', '1');
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Ada', phone, personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const state = store.require(userId);
    expect(state.profile).toMatchObject({ country: 'GB', currency: 'GBP', tz: 'Europe/London' });
    expect(state.onboarding!.step).toBe('link');
    expect(state.outbox.map((m) => m.kind)).toEqual(['intro', 'link']);
    expect(state.outbox[1].text).toContain(`https://stash.test/link/${state.onboarding!.linkToken}`);
    expect(state.outbox[1].text).not.toMatch(/Nigeria|reply 1|reply 2|Which country/);

    // "2" (or "nigeria") at the link step no longer switches anyone to Nigerian banks.
    await say(deps, userId, '2');
    await say(deps, userId, 'nigeria');
    expect(store.require(userId).profile).toMatchObject({ country: 'GB', currency: 'GBP' });
    clean(store.require(userId).outbox);
  });
});

describe('a Nigerian user sees naira', () => {
  it('the digest and budget are in ₦, categorised by the library', async () => {
    const llm = new FakeLlm({}) as FakeLlm & { categorise: (i: { key: string }[]) => Promise<CategoriseResult[]> };
    llm.categorise = async (items) => items.map((i) => ({ key: i.key, category: /SHOPRITE/.test(i.key) ? 'Food' : 'Bills', kind: 'merchant', confidence: 0.9 }));
    const { store, deps, library } = setup({ llm });
    const { userId } = await onboardUser(deps, { name: 'Ada', phone: '+2348012345678', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    expect(store.require(userId).outbox[1].text).toContain("I'll use Nigerian banks, or reply 1 if you bank in the UK."); // task 6.3: shorter link text

    const txns: Txn[] = [];
    for (let d = 1; d <= 60; d++) {
      const day = toIsoDay(new Date(Date.parse(START) - d * 86_400_000));
      txns.push({ id: `s${d}`, date: day, amount: -1_250_000, description: 'SHOPRITE LEKKI', type: 'card' });
      if (d % 30 === 1) txns.push({ id: `p${d}`, date: day, amount: 45_000_000, description: 'ACME NIGERIA LTD', type: 'bacs' });
      if (d % 7 === 0) txns.push({ id: `a${d}`, date: day, amount: -500_000, description: 'MTN AIRTIME VTU', type: 'card' });
    }
    await completeLink(deps, store.require(userId), { provider: 'mono', institution: 'GTBank', currency: 'NGN', accounts: [{ id: 'm', name: 'Ada', type: 'SAVINGS_ACCOUNT', currency: 'NGN', balance: 0, used: true }], txns });
    const state = store.require(userId);
    const digest = state.outbox.at(-1)!;
    expect(digest.kind).toBe('digest');
    expect(digest.text).toContain('₦');
    expect(digest.text).not.toContain('£');
    expect(digest.text).toContain('Food');
    expect(library.get('SHOPRITE LEKKI', 'NG')).toMatchObject({ category: 'Food' });
    const next = await say(deps, userId, 'skip');
    expect(next[1].text).toContain('₦');
    expect(next[1].text).not.toContain('£');
  });
});

describe('subscription reminders and the trial (scheduler)', () => {
  async function linkedUser() {
    const s = setup();
    const { userId } = await onboardUser(s.deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    await completeLink(s.deps, s.store.require(userId), await demoLinked('sam'), { personaId: 'sam' });
    await say(s.deps, userId, 'skip');
    await say(s.deps, userId, 'yes');
    return { ...s, userId };
  }

  it('reminds the day before a subscription comes out, once', async () => {
    const { store, deps, userId } = await linkedUser();
    store.require(userId).profile.paidAt = '2026-11-09T10:00:00Z'; // an unpaid trial ends on day 9 and reminders stop
    await advance(deps, 60 * 24 * 14);
    const reminders = store.require(userId).outbox.filter((m) => m.kind === 'sub_reminder');
    expect(reminders.length).toBeGreaterThan(0);
    expect(reminders[0].text).toMatch(/comes? out tomorrow/);
    const keys = store.require(userId).flags.subRemindersSent ?? [];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('first Sunday link (day 6), nothing more on the last day, day 8 follow-up, then updates stop and texts get the link', async () => {
    const { store, deps, userId, clock } = await linkedUser();
    // Day 6 evening is a Sunday and the first Sunday inside the trial (task 5.3): the pay link rides on the review, as the day's one message.
    await setTime(deps, '2026-11-15T18:30:00Z');
    let trial = store.require(userId).outbox.filter((m) => m.kind === 'trial');
    expect(trial).toEqual([]);
    const sunday = store.require(userId).outbox.filter((m) => m.kind === 'weekly_review' && m.at.startsWith('2026-11-15'));
    expect(texts(sunday)).toEqual([expect.stringContaining('ends tomorrow')]);
    expect(sunday[0].text).toContain('https://stash.test/pay/');
    expect(sunday[0].text).toContain('£4.99 a month');
    await setTime(deps, '2026-11-16T18:30:00Z'); // the last day: the link already went, so nothing more
    trial = store.require(userId).outbox.filter((m) => m.kind === 'trial');
    expect(trial).toEqual([]);
    await setTime(deps, '2026-11-17T18:30:00Z');
    trial = store.require(userId).outbox.filter((m) => m.kind === 'trial');
    expect(trial[0].text).toContain('did the payment go through OK?');

    const help = await say(deps, userId, 'help');
    expect(help[0].text).toContain('support@stashai.co.uk');

    const countBefore = store.require(userId).outbox.length;
    await setTime(deps, '2026-11-22T19:00:00Z'); // Sunday: no weekly review once ended
    expect(store.require(userId).outbox.length).toBe(countBefore);
    expect(trialPhase(store.require(userId).profile, clock.now())).toBe('ended');
    const r = await say(deps, userId, 'how am I doing?');
    expect(r[0].text).toContain('Your free week has ended');
  });

  it('paying stops the trial messages', async () => {
    const { store, deps, userId } = await linkedUser();
    store.require(userId).profile.paidAt = '2026-11-10T10:00:00Z';
    await setTime(deps, '2026-11-18T19:00:00Z');
    expect(store.require(userId).outbox.filter((m) => m.kind === 'trial')).toEqual([]);
  });
});
