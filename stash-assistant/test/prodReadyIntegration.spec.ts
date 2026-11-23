// Production readiness, Builder F (23 Nov 2026): the integration pass. The follow-ups the five builders left in files they did not own,
// each checked through the path a person reaches.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore, newUserState } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { occurrencesBetween } from '../src/engine/week';
import { nextPayday } from '../src/engine/owe';
import { buildQuestions } from '../src/engine/questions';
import { billsInPeriodReply, incomeReply, payInMonthReply } from '../src/brain/askAnswers';
import { accountsReply } from '../src/brain/balanceTurn';
import { moreAnswer } from '../src/brain/moreAnswers';
import { resultText } from '../src/brain/findTurn';
import { forgetAllNow, forgetKnowledgeRequest } from '../src/brain/knowledge';
import { ensureProfile } from '../src/request/token';
import { FORGOTTEN_PLACEHOLDER, help } from '../src/copy/replies';
import { withCurrency } from '../src/money';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { noteModelFailure } from '../src/brain/modelOutcome';
import { DEMO_SWITCHES } from './support/chat';
import { completeRelink, consentEnded, landBank } from '../src/bank/sync';
import { createVault } from '../src/bank/vault';
import { LinkError, type LinkedBank } from '../src/bank/types';
import { LINK_NOT_KEPT, linkNotKept } from '../src/copy/linking';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { PHONE as TW_PHONE } from './support/transportWorld';
import type { BankSync, CurrencyCode, Deps, LlmClient, IncomeStream, IsoDay, Obligation, Snapshot, UserState, UserView } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world(currency: CurrencyCode) {
  const store = createStore();
  const clock = createClock('2026-11-09T10:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  state.profile.currency = currency;
  for (const q of state.questions) q.status = 'skipped';
  store.put(state);
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n');
  return { deps, store, userId, say, s: () => store.require(userId) };
}

describe('F2 (R8-5): the router-side fixed lines use the account\'s own money', () => {
  it('a naira account never sees a £ in the zero, negative, convert and English-only lines', async () => {
    const w = await world('NGN');
    const zero = await w.say('spent ₦0 on lunch');
    expect(zero).toBe("₦0 is nothing to log, so I haven't added anything.");
    expect(await w.say('spent 0 on lunch')).toBe("₦0 is nothing to log, so I haven't added anything.");
    expect(await w.say('convert my spending to euros')).toMatch(/I count spending in naira\.$/);
    expect(await w.say("j'ai dépensé 12 pour le déjeuner")).toMatch(/^I only understand English for now\. Try "I spent ₦/);
    const negative = await w.say('spent -500 on lunch');
    expect(negative).toMatch(/^I can't log a negative amount\. If you got money back, say "got ₦[\d,]+ back from Tesco"\.$/);
  });

  it('a dollar account: "spent $0" is the zero line, in dollars', async () => {
    const w = await world('USD');
    expect(await w.say('spent $0 on coffee')).toBe("$0 is nothing to log, so I haven't added anything.");
  });

  it('a pound account reads word for word as before', async () => {
    const w = await world('GBP');
    expect(await w.say('spent £0 on lunch')).toBe("£0 is nothing to log, so I haven't added anything.");
    expect(await w.say('convert 20 pounds to euros')).toBe("I can't convert between currencies, so I haven't logged anything. I count spending in pounds.");
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F3: Builder B's follow-ups
// ---------------------------------------------------------------------------------------------------------------------------------

const semiPay = (over: Partial<IncomeStream> = {}): IncomeStream => ({
  id: 'i1', key: 'ACME INC PAYROLL', label: 'Salary from ACME INC', kind: 'salary', cadence: 'semi_monthly', pattern: 'fixed', typicalAmount: 200_000,
  weeklyEstimate: Math.round((200_000 * 24) / 52), daysOfMonth: [1, 15], nextExpected: '2026-12-01', txnIds: ['a', 'b', 'c'], confidence: 0.9,
  status: 'confirmed', counted: true, reasons: [], ...over,
} as IncomeStream);

const bill = (label: string, amount: number, nextDue: IsoDay): Obligation => ({
  id: label, key: label.toUpperCase(), label, kind: 'bill', category: 'Bills', cadence: 'monthly', amount, weeklyEquivalent: 0, nextDue,
  dayOfMonth: Number(nextDue.slice(8, 10)), txnIds: [], confidence: 0.9, status: 'confirmed', counted: true, reasons: [],
} as unknown as Obligation);

function snapOf(o: { incomes?: IncomeStream[]; obligations?: Obligation[]; today?: IsoDay }): Snapshot {
  return { today: o.today ?? '2026-11-23', plan: { weekStart: '2026-11-23' }, analysis: { incomes: o.incomes ?? [], obligations: o.obligations ?? [], txns: [] } } as unknown as Snapshot;
}
const someone = { profile: { userId: 'u1', name: 'Sam', currency: 'GBP' }, txns: [{ id: 't', date: '2026-11-01', amount: 200_000, description: 'ACME', type: 'bacs' }], outbox: [] } as unknown as UserState;

describe('F3 (R4-2): pay twice a month has both its dates everywhere', () => {
  it('occurrencesBetween gives both dates of each month, not only the next one', () => {
    expect(occurrencesBetween({ cadence: 'semi_monthly', nextDue: '2026-12-01', daysOfMonth: [1, 15] }, '2026-12-01', '2027-01-31'))
      .toEqual(['2026-12-01', '2026-12-15', '2027-01-01', '2027-01-15']);
    // (no dates known: the next one only, as before)
    expect(occurrencesBetween({ cadence: 'semi_monthly', nextDue: '2026-12-01' }, '2026-12-01', '2027-01-31')).toEqual(['2026-12-01']);
  });
  it('the next payday after the 1st is the 15th (engine/owe.ts)', () => {
    expect(nextPayday([semiPay({ nextExpected: '2026-12-01' })], '2026-12-01')).toBe('2026-12-15');
  });
  it('"when do I get paid in December" names both days; "who pays me" says twice a month', () => {
    const snap = snapOf({ incomes: [semiPay()] });
    const pay = payInMonthReply('when do i get paid in december', someone, snap);
    expect(pay?.text).toMatch(/1 Dec/);
    expect(pay?.text).toMatch(/15 Dec/);
    expect(incomeReply('who pays me', someone, snap)?.text).toMatch(/about £2,000 twice a month/);
  });
  it('a person paying in twice a month is asked about "twice a month", never "now and then"', () => {
    const p = semiPay({ kind: 'person', key: 'JAY SMITH', label: 'Jay Smith', status: 'needs_answer', counted: false, pattern: 'fixed' });
    const qs = buildQuestions({ txns: [], incomes: [p], obligations: [], spending: [], asOf: '2026-11-23', rules: [] } as never);
    const q = qs.find((x) => x.prompt.includes('JAY SMITH'));
    expect(q?.prompt).toBe('You get about £2,000 from JAY SMITH twice a month. What is it?');
  });
});

describe('F3 (R4-9): bill lines and their total add up as read', () => {
  it('two bills of £20.50 read £20.50 each and £41 in all, never "£21, £21, £41"', () => {
    const snap = snapOf({ obligations: [bill('Gym', 2050, '2026-12-03'), bill('Phone', 2050, '2026-12-10')] });
    const text = billsInPeriodReply("what's due in december", someone, snap)!.text;
    expect(text).toMatch(/Gym £20\.50/);
    expect(text).toMatch(/Phone £20\.50/);
    expect(text).toMatch(/£41\b/);
    expect(text).not.toMatch(/£21\b/);
  });
  it('bills that already add up keep the house format', () => {
    const snap = snapOf({ obligations: [bill('Gym', 2500, '2026-12-03'), bill('Phone', 3000, '2026-12-10')] });
    const text = billsInPeriodReply("what's due in december", someone, snap)!.text;
    expect(text).toMatch(/Gym £25,/);
    expect(text).toMatch(/£55\b/);
  });
});

describe('F3 (R4-10): a name with "isa" or "sav" in it is not a savings account', () => {
  it('"my savings" is the Easy Saver, never "Louisa\'s account"', () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const s = { profile: { userId: 'u1', name: 'Sam', currency: 'GBP', country: 'GB' }, txns: [], goals: [], questions: [], outbox: [] } as unknown as UserState;
    s.bank = { provider: 'plaid', ownNames: [], status: 'ok', balanceAt: '2026-11-23T09:00:00Z', accounts: [
      { id: 'a1', type: '', name: "Louisa's account", balance: 50_000, currency: 'GBP' },
      { id: 'a2', type: '', name: 'Easy Saver', balance: 120_000, currency: 'GBP' },
    ] } as unknown as BankSync;
    const out = accountsReply(s, "what's in my savings", { now: new Date('2026-11-23T12:00:00Z') })!.join('\n');
    expect(out).toMatch(/Easy Saver/);
    expect(out).not.toMatch(/Louisa/);
  });
});

describe('F3 (R7-12): HELP says the word that stops Stash', () => {
  it('in every currency', () => {
    for (const c of ['GBP', 'NGN', 'USD'] as CurrencyCode[]) expect(withCurrency(c, () => help())).toMatch(/Text STOP any time to stop\.$/);
  });
});

describe('F3 (R8-5): the sign-up goal question offered again is in the person\'s own money', () => {
  it('a naira account gets ₦, a pound account the same words as before', async () => {
    for (const [currency, want] of [['NGN', /^Still want to set a goal\? Reply with something like "₦[\d,]+ for a holiday", or SKIP\.$/], ['GBP', /^Still want to set a goal\? Reply with something like "£400 for a holiday", or SKIP\.$/]] as [CurrencyCode, RegExp][]) {
      const START = '2026-11-09T09:00:00Z';
      const store = createStore();
      const clock = createClock(START);
      const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
      const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
      const linked = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
      await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
      const st = store.require(userId);
      st.profile.currency = currency;
      store.put(st);
      const out = (await handleInbound(deps, { userId, text: 'how am I doing', channel: 'simulator' })).map((m) => m.text);
      expect(out.at(-1)).toMatch(want);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F4: the bills worry line names UK services only to people in the UK (R8-6)
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F4 (R8-6): "I\'m worried about my bills" when the bills come to more than comes in', () => {
  const tight = (profile: Record<string, unknown>) => {
    const state = { profile: { userId: 'u1', name: 'Sam', ...profile }, txns: [], goals: [], questions: [], outbox: [] } as unknown as UserState;
    const snap = { today: '2026-11-23', plan: { weekStart: '2026-11-23', budget: 0, shortfall: 5000 }, analysis: { incomes: [], obligations: [], txns: [] } } as unknown as Snapshot;
    return moreAnswer("i'm worried about my bills", state, snap, new Date('2026-11-23T12:00:00Z'))?.text ?? '';
  };
  it('a UK person keeps MoneyHelper and Citizens Advice, word for word', () => {
    expect(tight({ phone: '+447700900123', currency: 'GBP', country: 'GB' })).toBe("That's a real worry, and you're not on your own with it. Right now your bills come to more than I can see coming in, so it is tight. Text \"why\" to see how I worked it out, and MoneyHelper (moneyhelper.org.uk) or Citizens Advice can help for free with bills you can't cover.");
  });
  it('anyone else gets free debt advice where they live, no UK names', () => {
    for (const p of [{ phone: '+2348031234567', currency: 'NGN', country: 'NG' }, { phone: '+14155550123', currency: 'USD', country: 'US' }, { phone: '+447700900123', currency: 'GBP', country: 'GB', homeCountry: 'CA' }]) {
      const out = tight(p);
      expect(out).toMatch(/a free debt advice service where you live can help with bills you can't cover\.$/);
      expect(out).not.toMatch(/MoneyHelper|Citizens Advice/);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F5: Builder D's follow-ups
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F5 (R3-8): a model call that failed gets the "having trouble" line, not "not sure what you mean"', () => {
  const setup = async (fail: boolean) => {
    for (const f of DEMO_SWITCHES) vi.stubEnv(f, '1');
    const failing = (): null => { if (fail) noteModelFailure(); return null; };
    const llm = { classify: async () => failing(), reply: async () => failing() } as unknown as LlmClient;
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    for (const q of st.questions) q.status = 'answered';
    store.put(st);
    return async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  };
  const Q = 'can you explain how compound interest works?';
  it('the provider failed (a 429, a 5xx, no answer): the trouble line', async () => {
    const say = await setup(true);
    expect(await say(Q)).toEqual(["I'm having trouble with that right now. Try again in a minute."]);
  });
  it('the model answered with nothing usable: as before, never the trouble line', async () => {
    const say = await setup(false);
    expect((await say(Q)).join('\n')).not.toContain('having trouble');
  });
});

describe('F5 (R6-2, second lock): a bank key that could not be stored ends the link and keeps nothing', () => {
  const linkedBank = (): LinkedBank => ({ provider: 'truelayer', institution: 'Monzo', currency: 'GBP', credential: 'refresh-secret', ownNames: [],
    accounts: [{ id: 'cur', type: 'TRANSACTION', name: 'Current', used: true }] as LinkedBank['accounts'], txns: [{ id: 'tl_1', date: '2026-11-08', amount: -450, description: 'PRET', type: 'card' } as never] });
  const world = async (multi: boolean) => {
    if (multi) vi.stubEnv('MULTI_BANK_ENABLED', '1');
    const store = createStore();
    const clock = createClock('2026-11-09T10:00:00Z');
    const revoked: string[] = [];
    const providers = { truelayer: { revoke: async (c: string) => { revoked.push(c); } } } as never;
    // A vault with no key outside the simulator: it cannot store a credential (bank/vault.ts).
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', bank: { providers, vault: createVault({}) } };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    st.profile.currency = 'GBP';
    st.bank = { id: 'b1', provider: 'truelayer', credential: 'sealed-old', accounts: [{ id: 'cur', type: 'TRANSACTION', name: 'Current' }], ownNames: [], status: 'needs_relink', relinkToken: 'tok', relinkTokenAt: clock.now().toISOString() } as BankSync;
    store.put(st);
    return { deps, store, userId, revoked };
  };
  it('a re-link: refused with the fixed line, the consent ended at the bank, the old record and payments untouched', async () => {
    const w = await world(false);
    const before = JSON.stringify(w.store.require(w.userId).bank);
    const txns = w.store.require(w.userId).txns.length;
    await expect(completeRelink(w.deps, w.store.require(w.userId), linkedBank())).rejects.toThrow(LinkError);
    await expect(completeRelink(w.deps, w.store.require(w.userId), linkedBank())).rejects.toThrow(LINK_NOT_KEPT);
    expect(w.revoked).toEqual(['refresh-secret', 'refresh-secret']);
    expect(JSON.stringify(w.store.require(w.userId).bank)).toBe(before);
    expect(w.store.require(w.userId).txns.length).toBe(txns);
  });
  it('adding a bank (MULTI_BANK_ENABLED=1): refused the same way, no second record', async () => {
    const w = await world(true);
    const linked = { ...linkedBank(), institution: 'Barclays', accounts: [{ id: 'bar', type: 'TRANSACTION', name: 'Barclays Current', used: true }] as LinkedBank['accounts'] };
    await expect(landBank(w.deps, w.store.require(w.userId), linked, { kind: 'add' })).rejects.toThrow(LINK_NOT_KEPT);
    expect(w.revoked).toEqual(['refresh-secret']);
    expect(w.store.require(w.userId).moreBanks).toBeUndefined();
  });
  it('the line a person reads', () => {
    expect(linkNotKept('https://stash.test/link/abc')).toBe("That bank link didn't finish on my side. Tap the link to try again:\nhttps://stash.test/link/abc");
  });
});

describe('F5: a bank consent that ends is counted once on the health view', () => {
  it('consentEnded counts the break, not each later read of it', () => {
    resetOpsCounts();
    const s = { profile: { userId: 'u1' }, bank: { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok' } } as unknown as UserState;
    consentEnded(s, new Date('2026-11-09T10:00:00Z'));
    consentEnded(s, new Date('2026-11-09T11:00:00Z'));
    expect(opsCounts().consentEnded).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F6: Builder C's follow-ups
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F6 (R7-1): the operator\'s send switch turned off by hand survives a restart', () => {
  it('off by hand, the server restarts, the person texts on iMessage: still off; on by hand clears the mark', async () => {
    const LOOP_ENV = { LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: 'loop-secret', ALLOWED_IMESSAGE_NUMBERS: TW_PHONE };
    const store = createStore();
    const clock = createClock('2026-11-09T10:00:00.000Z');
    const st = newUserState({ userId: 'u1', name: 'Sam', phone: TW_PHONE, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    st.flags.sendToIMessage = true;
    store.put(st);
    const noop = async () => {};
    const handlers: AppHandlers = {
      onboard: async () => ({ userId: 'u1' }), inbound: async () => {}, view: () => ({}) as UserView,
      scenario: noop, setClock: noop, advanceClock: noop, reset: noop, setWhatsApp: () => {},
      setIMessage: (userId, on) => { const s = store.require(userId); s.flags.sendToIMessage = on; store.put(s); },
    };
    const boot = async () => asAdmin(await buildServer({ store, clock, handlers, env: { ...ADMIN_ENV, ...LOOP_ENV }, webDir: '/nonexistent' }));
    const first = await boot();
    expect((await first.inject({ method: 'POST', url: '/api/users/u1/imessage', payload: { on: false } })).statusCode).toBe(200);
    expect(store.require('u1').flags.sendSwitchOffByHand).toEqual({ imessage: true });
    await first.close();
    const second = await boot(); // a restart: a new process would start with nothing in memory
    const hook = await second.inject({
      method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: 'loop-secret' },
      payload: { event: 'message_inbound', contact: TW_PHONE, text: 'hi', message_id: 'm1', webhook_id: 'w1' },
    });
    expect(hook.statusCode).toBe(200);
    expect(store.require('u1').flags.sendToIMessage).toBe(false);
    expect((await second.inject({ method: 'POST', url: '/api/users/u1/imessage', payload: { on: true } })).statusCode).toBe(200);
    expect(store.require('u1').flags.sendSwitchOffByHand).toBeUndefined();
    await second.close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F7: Builder A's notes
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F7 (R3-3 for knowledge): "forget my Clubcard" takes it out of the thread too', () => {
  it('the message that taught it and its "Got it" line become [forgotten]; the shop Stash knows stays', async () => {
    for (const f of DEMO_SWITCHES) vi.stubEnv(f, '1');
    const w = await world('GBP');
    const taught = await w.say("I've got a Clubcard");
    expect(taught).toMatch(/^Got it, you've got a/);
    await w.say('I usually shop at Aldi');
    const turns = w.s().inbox.length + w.s().outbox.length;
    await w.say('forget my clubcard');
    const s = w.s();
    expect(s.inbox.filter((m) => /clubcard/i.test(m.text)).map((m) => m.text)).toEqual(['forget my clubcard']);
    expect(s.outbox.some((m) => m.text === taught)).toBe(false);
    expect(s.inbox.some((m) => m.text === FORGOTTEN_PLACEHOLDER)).toBe(true);
    expect(s.inbox.some((m) => m.text === 'I usually shop at Aldi')).toBe(true);
    expect(s.inbox.length + s.outbox.length).toBe(turns + 2); // nothing removed, only blanked
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F8: shop search says when it is back (R7-6)
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F8 (R7-6): a busy shop search says "in a minute", the daily ceiling says "tomorrow"', () => {
  const request = { v: 1, intent: 'find', query: 'electric kettle', mustHaves: [], quantity: 1, priceMin: null, priceMax: null, budgetSource: 'unknown', country: 'GB', currency: 'GBP' } as never;
  const result = (status: string) => ({ status, offers: [], unconfirmedDelivery: [], request }) as never;
  it('busy (the minute\'s burst, or another find still running)', () => {
    expect(resultText(result('busy'), request, null)).toBe('Shop search is busy. Ask me again in a minute, and everything else still works.');
  });
  it('the daily ceiling, and search switched off: the existing "tomorrow" line', () => {
    for (const s of ['ceiling', 'disabled']) expect(resultText(result(s), request, null)).toBe('Shop search is off for now. Ask me again tomorrow, and everything else still works.');
  });
});

describe('F6 (R5-10): "forget my bank details" ends the pay-back link, so details added again get a new /p/ link', () => {
  it('forgetKnowledgeRequest and forget-all both end the profile; ensureProfile then makes a fresh token', () => {
    const now = new Date('2026-11-17T10:00:00Z');
    for (const forget of [(s: UserState) => forgetKnowledgeRequest(s, 'forget my bank details', now), (s: UserState) => forgetAllNow(s, now)]) {
      const s = newUserState({ userId: 'u1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
      s.payee = { name: 'Sam Smith', sortCode: '040004', accountNumber: '12345678' } as never;
      const old = ensureProfile(s, now).token;
      forget(s);
      expect(s.payee).toBeUndefined();
      expect(s.payProfile?.endedAt).toBe(now.toISOString());
      expect(ensureProfile(s, new Date('2026-11-18T10:00:00Z')).token).not.toBe(old);
    }
  });
});
