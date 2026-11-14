// Run 7 end-to-end tester, defects 1 and 2 (task 11.4, did they pay?).
//   D1 (unsafe direction): a credit from a business whose name holds the share's first name ('BLUE JAY CAFE', 'JAY BEE REFUNDS LTD') was
//      SURE to be Jay's £20: Jay marked paid, £20 netted. Now a SURE match by name needs a person-shaped payer that STARTS with the
//      first name; a business-shaped payer is never a share by name or amount (normal money-in rules).
//   D2 (wrong question): a nudge waiting about Jay ("Has Jay paid the £20 for dinner?") stopped Jay's own £20 credit being asked about
//      as a split question, so it was asked as money in from a person ("I spotted something new...") and the nudge still went later.
//      Now the credit's own question supersedes the nudge.
// Run 8 task 17.1 (owner answer 146) replaces run 7 fix N3 ("a name is never sure"): the exact amount of ONE open share from a
// person-shaped payer whose name has the friend's first name as a whole word (or a bank name confirmed for them) is now SURE. A business-
// shaped payer is still never sure without the reference: it is asked about ("Is this from Jay?"). The D1 / N3 tables below are
// rewritten for that rule; D2 / N2 use 'J OKAFOR' (an initial: asked) where they need a credit that MAY be Jay's.
// The refs are fixed (Jay's sorts first), so which share is nudged first never depends on a random ref.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { refresh } from '../src/brain/context';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { advanceTo } from '../src/scheduler/scheduler';
import { aliasLearned, decodeSplitAsk, matchCredit, nameAgreement, payerAgrees, payerShape, tradeSurnameOnly, type CreditIn, type OpenShare } from '../src/engine/splitMatch';
import { newSplitToken } from '../src/split/token';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Question, SplitBill, Txn, UserState } from '../src/types';

const MON = '2026-11-09';
const BASE = 'https://stash.example';
const JAY = 'STASH-AAAA';
const PRIYA = 'STASH-ZZZZ';

afterEach(() => vi.unstubAllEnvs());

// ---------------------------------------------------------------------------------------------------------------------------------
// D1, the pure rule
// ---------------------------------------------------------------------------------------------------------------------------------

const share = (o: Partial<OpenShare> = {}): OpenShare => ({
  splitId: 'sp_1', ref: JAY, name: 'Jay', owedMinor: 2000, leftMinor: 2000, createdDay: MON, createdAt: `${MON}T12:00:00.000Z`, spendKnown: true, ...o,
});
const priya = (o: Partial<OpenShare> = {}) => share({ ref: PRIYA, name: 'Priya', ...o });
// Re-review 3: a bank transfer the engine reads as from a person, unless a test says otherwise (a bacs credit is never sure by name).
const credit = (payer: string, o: Partial<CreditIn> = {}): CreditIn => ({ amount: 2000, date: MON, text: payer, payer, transfer: true, person: true, ...o });

describe('D1 / 146: a business is never SURE by name; a person-shaped name that agrees is', () => {
  it('payer shapes', () => {
    for (const p of ['BLUE JAY CAFE', 'JAY BEE REFUNDS LTD', 'JAY OKAFOR LTD', 'JAYS COFFEE', 'JAY STORES', 'AMAZON REFUND', 'JAY & SONS']) expect(payerShape(p), p).toBe('business');
    for (const p of ['JAY OKAFOR', 'MR JAY OKAFOR', 'J OKAFOR', 'OKAFOR JAY', 'JAY A OKAFOR', "JAY O'BRIEN", 'J A']) expect(payerShape(p), p).toBe('person');
    for (const p of ['JAY', 'MUM', 'MR JAY O', 'JAY A B OKAFOR', '']) expect(payerShape(p), p).toBe('other');
  });

  it('a business-shaped payer is never SURE by name or amount: one share or two ASK "Is this from Jay?", a part is no match', () => {
    for (const p of ['BLUE JAY CAFE', 'JAY BEE REFUNDS LTD']) {
      expect(nameAgreement(p, 'Jay')).toBe('full'); // the word is there ...
      expect(matchCredit(credit(p), [share()]), p).toEqual({ kind: 'ask', share: share(), why: 'business' }); // ... but it is not sure
      expect(matchCredit(credit(p), [share(), priya()]), p).toEqual({ kind: 'ask', share: share(), why: 'two' });
      expect(matchCredit(credit(p, { amount: 1000 }), [share()]), p).toEqual({ kind: 'none' });
      // Even a bank name confirmed for Jay never makes a business-shaped payer sure.
      expect(matchCredit(credit(p), [share({ aliases: [p] })]), p).toEqual({ kind: 'ask', share: share({ aliases: [p] }), why: 'business' });
    }
  });

  it('final review finding 2: which payers point at Jay enough to be held on a question about him', () => {
    for (const p of ['JAY OKAFOR', 'MR JAY OKAFOR', 'J OKAFOR', 'MR J OKAFOR', 'jay okafor']) expect(payerAgrees(p, 'Jay'), p).toBe(true);
    for (const p of ['DAVID SMITH', 'UBER BV', 'OKAFOR JAY', 'BLUE JAY CAFE', 'JAY', 'JAYDEN OKAFOR', 'K OKAFOR', 'MUM', '']) expect(payerAgrees(p, 'Jay'), p).toBe(false);
    expect(payerAgrees('JAY OKAFOR', '')).toBe(false);
  });

  it('a business payer that quotes the share\'s own reference with the exact amount is still sure (the reference is the share\'s own)', () => {
    expect(matchCredit(credit('JAY BEE REFUNDS LTD', { text: `JAY BEE REFUNDS LTD ${JAY}` }), [share()])).toEqual({ kind: 'sure', share: share() });
  });

  it('owner answer 146: the exact amount of ONE open share from a person-shaped payer with the first name FIRST is SURE', () => {
    for (const p of ['JAY OKAFOR', 'MR JAY OKAFOR', 'MRS JAY SMITH', 'jay okafor', 'JAY A OKAFOR']) {
      expect(matchCredit(credit(p), [share(), priya({ leftMinor: 1500, owedMinor: 1500 })]), p).toEqual({ kind: 'sure', share: share() });
    }
    // The reference with the exact amount is sure whoever pays.
    expect(matchCredit(credit('A SMITH', { text: `A SMITH ${JAY}` }), [share()])).toEqual({ kind: 'sure', share: share() });
  });

  // Run 8 review finding 1: the reviewer's table. Each of these, for exactly the one £20 share left, ASKS; none is ever marked paid.
  const ASK_TABLE: [payer: string, friend: string][] = [
    ['JAY PIXELWORKS', 'Jay'], ['TOM PLUMBER', 'Tom'], ['JAY BUILDER', 'Jay'], ['JAY CLEANER', 'Jay'], ['SAM TAXI', 'Sam'], ['JAY MOTOR', 'Jay'],
    ['JAY ELECTRICIAN', 'Jay'], ['JAY CARS', 'Jay'], ['JAY ASSOCIATES', 'Jay'], ['JAY CONSULTANCY', 'Jay'], ['JAY PROPERTY', 'Jay'],
    ['JAY TECH', 'Jay'], ['JAY DIGITAL', 'Jay'], ['MAX EVENTS', 'Max'], ['MAX TRANSPORT', 'Max'], ['JAY HAIR', 'Jay'], ['JAY PHOTO', 'Jay'],
    ['JAY ACCOUNTANTS', 'Jay'], ['JAY PHARMACY', 'Jay'], ['JAY DENTAL', 'Jay'], ['JAY CARE', 'Jay'], ['JAY HOMES', 'Jay'], ['JOHN LEWIS', 'John'],
    ['TED BAKER', 'Ted'], ['JACK WILLS', 'Jack'], ['JAMES VILLAS', 'James'], ['UBER BV', 'Uber'], ['AMAZON EU SARL', 'Amazon'],
    ['JAMES SCOTT', 'Scott'], ['SMITH JAY', 'Jay'],
    // and the reviewer's correct-ask cases
    ['OKAFOR J', 'Jay'], ['JAYDEN SMITH', 'Jay'], ['MRS A KHAN', 'Mum'], ['JAY PLUMBING LTD', 'Jay'], ["JAY'S CAFE", 'Jay'], ['TESCO', 'Jay'],
    ['AMAZON', 'Jay'], ['J OKAFOR', 'Jay'], ['OKAFOR JAY', 'Jay'], ['JAY PLUMBERS', 'Jay'], ['JAY PLUMBING', 'Jay'], ['MAX CONSULTING', 'Max'],
    ['JAY PROPERTIES', 'Jay'], ['MARKS & SPENCER', 'Marks'],
  ];
  it.each(ASK_TABLE)('review table: "%s" paying %s\'s exact share ASKS, never sure', (payer, friend) => {
    const s1 = share({ name: friend });
    const m = matchCredit(credit(payer), [s1]);
    expect(m.kind, payer).toBe('ask');
    // A two-shares-the-same-amount case always asks too, even from a name that is sure on its own.
    expect(matchCredit(credit('JAY OKAFOR'), [share(), priya()]).kind).toBe('ask');
  });

  it('business words by their base, the short legal forms abroad, and brands that look like names', () => {
    for (const p of ['UBER BV', 'AMAZON EU SARL', 'ACME GMBH', 'JAY AND CO', 'JAY PTY', 'NORDIC OY', 'TOM PLUMBER', 'TOM PLUMBERS', 'TOM PLUMBING',
      'JAY ELECTRICIAN', 'JAY CONSULTANTS', 'JAY PROPERTIES', 'JOHN LEWIS', 'TED BAKER', 'JAMES VILLAS', 'JAY PIXELWORKS', 'JAY CODEHUB']) {
      expect(payerShape(p), p).toBe('business');
    }
    for (const p of ['JAY OKAFOR', 'MRS JAY SMITH', 'MAX POWER', 'DAVID SMITH', 'PRIYA SHAH', 'JAY WILLIAMS', 'JAY TAYLOR', 'JAY CARTER', 'JAY PATEL']) {
      expect(payerShape(p), p).toBe('person');
    }
  });

  it('re-review 2: a trade word that is also a surname asks the first time, but a yes may remember it; a shop word never', () => {
    for (const p of ['JAY BANKS', 'JAY BAKER', 'MAX FARMER', 'JAY PAINTER', 'JAY BUTCHER', 'JAY FLOWERS', 'JAY GARDENER', 'JAY JOINER', 'JAY BARBER',
      'JAY HOMES', 'JAY TRADER', 'JAY PARTNER', 'JAY GLAZIER', 'MRS JAY A BAKER']) {
      expect(payerShape(p), p).toBe('business');
      expect(matchCredit(credit(p), [share()]), p).toEqual({ kind: 'ask', share: share(), why: 'business' });
      expect(tradeSurnameOnly(p), p).toBe(true);
      // Once Jay is confirmed as this name, the next exact credit from it is sure.
      expect(matchCredit(credit(p), [share({ aliases: [p.replace(/^MRS /, 'MRS ')] })]).kind, p).toBe('sure');
    }
    for (const p of ['BLUE JAY CAFE', 'JAY CAFE', 'TOM PLUMBER', 'JAY BANKS LTD', 'TED BAKER', 'BAKER JAY', 'JAY BAKER REFUNDS', 'JAY PIXELWORKS', 'UBER BV']) {
      expect(tradeSurnameOnly(p), p).toBe(false);
      expect(matchCredit(credit(p), [share({ aliases: [p] })]).kind, p).toBe('ask'); // a remembered name never makes these sure
    }
    const ask = { t: 'match' as const, why: 'business' as const, name: 'Jay', amt: 2000, left: 2000 };
    expect(aliasLearned({ ...ask, payer: 'JAY BANKS' })).toBe(true);
    expect(aliasLearned({ ...ask, payer: 'JAY BANKS', nb: true })).toBe(false); // seen as a shop: never
    for (const p of ['BLUE JAY CAFE', 'JAY BANKS LTD', 'TED BAKER', 'JAY PIXELWORKS']) expect(aliasLearned({ ...ask, payer: p }), p).toBe(false);
    // Rarely a trade on their own: no longer business words.
    for (const p of ['JAY INNES', 'JAY WISE', 'JAY CHURCH', 'JAY HEALTH', 'JAY TRUST']) expect(payerShape(p), p).toBe('person');
  });

  it('re-review 3: sure by name only on a bank transfer the engine also reads as from a person; never a bacs credit', () => {
    expect(matchCredit(credit('JAY OKAFOR', { transfer: false }), [share()])).toEqual({ kind: 'ask', share: share(), why: 'name' });
    expect(matchCredit(credit('JAY OKAFOR', { person: false }), [share()])).toEqual({ kind: 'ask', share: share(), why: 'name' });
    expect(matchCredit(credit('JAY OKAFOR', { transfer: undefined, person: undefined }), [share()]).kind).toBe('ask'); // unknown: ask
    // (17.1 review follow-up: a name the person confirmed is sure on a bacs credit too, but only with a full first name: not 'A SMITH'.)
    expect(matchCredit(credit('A SMITH', { transfer: false }), [share({ aliases: ['A SMITH'] })]).kind).toBe('ask');
    expect(matchCredit(credit('ANNA SMITH', { transfer: false }), [share({ aliases: ['ANNA SMITH'] })]).kind).toBe('sure');
    expect(matchCredit(credit('A SMITH', { person: false }), [share({ aliases: ['A SMITH'] })]).kind).toBe('sure'); // confirmed by the person
    // The reference is still sure on any credit kind.
    expect(matchCredit(credit('JAY ACME', { transfer: false, text: `JAY ACME ${JAY}` }), [share()]).kind).toBe('sure');
  });

  it('review finding 1c: a payer the history shows as a shop or a regular payer is never sure (asked as a business)', () => {
    expect(matchCredit(credit('JAY OKAFOR', { seen: true }), [share()])).toEqual({ kind: 'ask', share: share(), why: 'business' });
    expect(matchCredit(credit('JAY OKAFOR', { seen: true }), [share({ aliases: ['JAY OKAFOR'] })]).kind).toBe('ask');
  });

  it('a trade word makes a business: JAY PLUMBING, JAY CLEANING, JAY WINDOWS, JAY OKAFOR BUILDERS are asked about, never sure', () => {
    for (const p of ['JAY PLUMBING', 'JAY CLEANING', 'JAY WINDOWS', 'JAY OKAFOR BUILDERS']) {
      expect(payerShape(p), p).toBe('business');
      expect(matchCredit(credit(p), [share(), priya({ leftMinor: 1500, owedMinor: 1500 })]), p).toEqual({ kind: 'ask', share: share(), why: 'business' });
    }
  });

  it('only an initial, a lone first name, a lone-letter surname or another name: asked "Is this from Jay?", never sure', () => {
    for (const p of ['J OKAFOR', 'JAY', 'MR JAY O', 'A SMITH', 'JAYDEN OKAFOR']) {
      expect(matchCredit(credit(p), [share(), priya({ leftMinor: 1500, owedMinor: 1500 })]), p).toEqual({ kind: 'ask', share: share(), why: 'name' });
    }
  });

  it('a bank name confirmed for Jay ("Jay pays as A SMITH") makes the next exact credit from it sure, and only for Jay', () => {
    const jay = share({ aliases: ['A SMITH'] });
    expect(matchCredit(credit('A SMITH'), [jay])).toEqual({ kind: 'sure', share: jay });
    expect(matchCredit(credit('a. smith'), [jay])).toEqual({ kind: 'sure', share: jay }); // the same name, written differently
    expect(matchCredit(credit('A SMITHS'), [jay])).toEqual({ kind: 'ask', share: jay, why: 'name' });
    // Priya's £15 is not Jay's: the alias does not make A SMITH Priya.
    const p15 = priya({ leftMinor: 1500, owedMinor: 1500 });
    expect(matchCredit(credit('A SMITH', { amount: 1500 }), [jay, p15])).toEqual({ kind: 'ask', share: p15, why: 'name' });
    // A part amount from A SMITH is the part question about Jay.
    expect(matchCredit(credit('A SMITH', { amount: 500 }), [jay])).toEqual({ kind: 'ask', share: jay, why: 'part' });
  });

  it('two open shares of the same amount always ask, even from a name that agrees; a wrong-direction amount is no match', () => {
    expect(matchCredit(credit('JAY OKAFOR'), [share(), priya()])).toEqual({ kind: 'ask', share: share(), why: 'two' });
    const second = share({ splitId: 'sp_2', ref: 'STASH-BBBB', createdAt: `${MON}T13:00:00.000Z` });
    expect(matchCredit(credit('JAY OKAFOR'), [share(), second])).toEqual({ kind: 'ask', share: share(), why: 'two' });
    for (const amount of [-2000, 0]) expect(matchCredit(credit('JAY OKAFOR', { amount }), [share()])).toEqual({ kind: 'none' });
  });

  it('a spend Stash can no longer find is never sure (nothing to net): asked', () => {
    expect(matchCredit(credit('JAY OKAFOR'), [share({ spendKnown: false })])).toEqual({ kind: 'ask', share: share({ spendKnown: false }), why: 'spend_lost' });
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// The person's side, through the real bank-feed rules and scheduler
// ---------------------------------------------------------------------------------------------------------------------------------

function dinner(at: string, o: Partial<SplitBill> = {}): SplitBill {
  return {
    id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000,
    people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: JAY }, { name: 'Priya', owedMinor: 2000, status: 'open', ref: PRIYA }],
    token: newSplitToken(), tokenAt: at, createdDay: MON, createdAt: at, spendTxnId: 'din_1', ...o,
  };
}

const fp = (id: string, payer: string, o: Partial<Txn> = {}): Txn => ({ id, date: MON, amount: 2000, description: payer, counterparty: payer, type: 'faster_payment', ...o });

async function world(o: { priyaPaid?: boolean; reminders?: boolean } = {}) {
  vi.stubEnv('SPLIT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  clock.set(londonAt(MON, '12:00').toISOString());
  const at = clock.now().toISOString();
  st.txns.push({ id: 'din_1', date: MON, amount: -6000, description: 'DISHOOM LONDON', type: 'card', category: 'Food' });
  const sp = dinner(at);
  if (o.priyaPaid) Object.assign(sp.people[1], { status: 'paid', paidMinor: 2000 });
  st.splits = [sp];
  if (o.reminders) st.profile.dailyReminders = true;
  refresh(st, clock.now());
  store.put(st);
  const s = () => store.require(userId);
  const week = () => { const d = refresh(s(), clock.now()).day; return d.spentBeforeToday + d.spentToday; };
  const land = (t: Txn) => afterNewTxns(deps, userId, [t], { source: 'bank' });
  const person = (ref: string) => s().splits![0].people.find((p) => p.ref === ref)!;
  const splitQs = (): Question[] => s().questions.filter((q) => q.kind === 'split_paid');
  const waiting = (): Question[] => splitQs().filter((q) => q.status === 'queued' || q.status === 'asked');
  const set = (day: string, hhmm: string) => clock.set(londonAt(day, hhmm).toISOString());
  const to = (day: string, hhmm: string) => advanceTo(deps, londonAt(day, hhmm));
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { store, clock, deps, userId, s, week, land, person, splitQs, waiting, set, to, say };
}

const incomeHas = (s: UserState, id: string) => (s.analysis?.incomes ?? []).some((i) => i.txnIds.includes(id));
const moneyInQuestions = (s: UserState) => s.questions.filter((q) => q.kind !== 'split_paid' && q.status !== 'answered' && q.status !== 'skipped' && /OKAFOR|JAY/i.test(`${q.subjectId} ${q.prompt}`));
const INCOME_WORDS = /spotted something new|has sent you about|Part of my income/;

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

const CHECK = (payer: string) => `£20 came in from ${payer}. Is this from Jay? I'll mark it paid.`;

describe('D1 end to end: a business credit never pays Jay', () => {
  it.each(['BLUE JAY CAFE', 'JAY BEE REFUNDS LTD'])('a £20 faster payment from "%s": Jay\'s share stays open, nothing netted, asked once "Is this from Jay?"', async (name) => {
    for (const priyaPaid of [true, false]) {
      const w = await world({ priyaPaid });
      const before = w.week();
      const out = await w.land(fp('x1', name));
      clean(out);
      expect(w.person(JAY).status).toBe('open');
      expect(w.person(JAY).paidMinor ?? 0).toBe(0);
      expect(w.person(JAY).paidTxnId).toBeUndefined();
      expect(w.week()).toBe(before); // nothing netted against the dinner
      expect(w.s().analysis!.txns.find((t) => t.id === 'x1')?.type).not.toBe('refund');
      expect(w.waiting().map((q) => [q.status, q.prompt])).toEqual([['queued', CHECK(name)]]);
      expect(incomeHas(w.s(), 'x1')).toBe(false); // held while it waits
      expect(out.some((m) => /came in\./.test(m.text))).toBe(false);
    }
  });

  it.each(['JAY PLUMBING', 'JAY CLEANING', 'JAY WINDOWS', 'JAY OKAFOR BUILDERS'])('"%s" for exactly the one £20 share left is asked once, never marked paid, nothing netted, held', async (name) => {
    const w = await world({ priyaPaid: true });
    const before = w.week();
    const out = await w.land(fp('jo', name));
    expect(out.filter((m) => INCOME_WORDS.test(m.text))).toEqual([]);
    expect(w.person(JAY).status).toBe('open');
    expect(w.person(JAY).paidTxnId).toBeUndefined();
    expect(w.waiting().map((q) => q.prompt)).toEqual([CHECK(name)]);
    expect(w.week()).toBe(before);
    expect(incomeHas(w.s(), 'jo')).toBe(false);
  });

  it.each(['JAY OKAFOR', 'MR JAY OKAFOR'])('146: "%s" for exactly the one £20 share left is sure: paid, netted once, no question, never income', async (name) => {
    const w = await world({ priyaPaid: true });
    const before = w.week();
    const out = await w.land(fp('jo', name));
    expect(out.filter((m) => INCOME_WORDS.test(m.text))).toEqual([]);
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000, paidTxnId: 'jo' });
    expect(w.waiting()).toEqual([]);
    expect(w.week()).toBe(before - 2000);
    for (let i = 0; i < 3; i++) refresh(w.s(), w.clock.now());
    expect(w.week()).toBe(before - 2000); // once
    expect(incomeHas(w.s(), 'jo')).toBe(false);
  });

  it('the reference with the exact amount is still sure (paid, netted once)', async () => {
    const w = await world({ priyaPaid: true });
    const before = w.week();
    await w.land(fp('jr', 'A SMITH', { description: `A SMITH ${JAY}` }));
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000, paidTxnId: 'jr' });
    expect(w.week()).toBe(before - 2000);
  });

  it('J OKAFOR for the one £20 share left is asked, never marked paid', async () => {
    const w = await world({ priyaPaid: true });
    const before = w.week();
    await w.land(fp('jo', 'J OKAFOR'));
    expect(w.person(JAY).status).toBe('open');
    expect(w.waiting().map((q) => q.prompt)).toEqual([CHECK('J OKAFOR')]);
    expect(w.week()).toBe(before);
  });
});

describe('D2 / N2: a credit that may be Jay\'s replaces a QUEUED nudge, and is held on one the person can already see', () => {
  it('the tester\'s sequence: a payment on day 3 queues the nudge, then JAY OKAFOR £20 lands: one question about the credit, no income question, the nudge never goes', async () => {
    const w = await world({ reminders: true });
    w.set('2026-11-12', '12:05');
    await w.land({ id: 'coffee1', date: '2026-11-12', amount: -350, description: 'PRET A MANGER', type: 'card', category: 'Food' });
    const nudge = w.waiting().find((q) => q.prompt === 'Has Jay paid the £20 for dinner?');
    expect(nudge?.status).toBe('queued'); // the nudge is waiting (not asked)

    w.set('2026-11-12', '12:30');
    const out = await w.land(fp('jay1', 'JAY OKAFOR', { date: '2026-11-12' }));
    clean(out);
    expect(out.filter((m) => INCOME_WORDS.test(m.text))).toEqual([]);
    // Two £20 shares are open, so it asks (never guesses), about Jay (his full name), once. (Priya's own nudge is now due and queued:
    // the oldest-first one-at-a-time nudge rule, unchanged.)
    expect(w.waiting().map((q) => q.prompt)).toEqual([CHECK('JAY OKAFOR'), 'Has Priya paid the £20 for dinner?']);
    expect(w.s().questions.find((q) => q.id === nudge!.id)).toMatchObject({ status: 'skipped' });
    expect(w.s().questions.find((q) => q.id === nudge!.id)!.askedAt).toBeUndefined(); // closed unasked
    expect(w.person(JAY)).toMatchObject({ status: 'open' });
    expect(w.person(JAY).nudges ?? 0).toBe(0);
    // The credit is held: not income, and not also asked about as money in from a person.
    expect(incomeHas(w.s(), 'jay1')).toBe(false);
    expect(moneyInQuestions(w.s())).toEqual([]);

    // The credit question rides the next message going out anyway (the evening one), once; the nudge does not.
    const evening = await w.to('2026-11-12', '20:31');
    clean(evening);
    expect(evening.filter((m) => m.text.includes('came in from JAY OKAFOR'))).toHaveLength(1);
    expect(evening.filter((m) => m.text.includes('Has Jay paid') || INCOME_WORDS.test(m.text))).toEqual([]);
    // A yes settles it: Jay paid, the £20 comes off the dinner once, and "Has Jay paid" never goes after.
    const before = w.week();
    await w.say('yes');
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000 });
    expect(w.week()).toBe(before - 2000);
    const later: OutboundMessage[] = [];
    for (const day of ['2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']) later.push(...await w.to(day, '08:31'));
    clean(later);
    expect(later.filter((m) => m.text.includes('Has Jay paid'))).toEqual([]);
    expect(later.filter((m) => INCOME_WORDS.test(m.text) && /JAY OKAFOR/.test(m.text))).toEqual([]);
    expect(incomeHas(w.s(), 'jay1')).toBe(false);
    expect(moneyInQuestions(w.s())).toEqual([]);
  });

  /** Daily reminders on, Priya already paid: the morning message has ASKED "Has Jay paid the £20 for dinner?" (N2). */
  async function nudgeSeen() {
    const w = await world({ reminders: true, priyaPaid: true });
    let asked: OutboundMessage | undefined;
    let day = '';
    for (const d of ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']) {
      asked = (await w.to(d, '08:31')).find((m) => m.text.includes('Has Jay paid the £20 for dinner?'));
      if (asked) { day = d; break; }
    }
    expect(asked).toBeDefined();
    const nudge = w.waiting().find((q) => q.prompt === 'Has Jay paid the £20 for dinner?')!;
    expect(nudge.status).toBe('asked');
    // (A bare "yes" / "2" answers only the latest question asked in the last 30 minutes: router.ts OPEN_QUESTION_MS, unchanged.)
    w.set(day, '08:40');
    return { w, nudge, day };
  }

  // (Run 8, 146: a £20 credit from JAY OKAFOR is now sure, so it settles the share outright: the test after this block.)
  describe.each(['J OKAFOR'])('N2: a nudge the person can already see stays open when a £20 credit from %s lands', (payer) => {
    it('the credit is held on it (not income, no other question); a "yes" settles the share against that credit, netted once', async () => {
      const { w, nudge, day } = await nudgeSeen();
      const before = w.week();
      const out = await w.land(fp('jn', payer, { date: day }));
      expect(out).toEqual([]); // nothing new said: the question they can see is still the one waiting
      expect(w.s().questions.find((q) => q.id === nudge.id)?.status).toBe('asked');
      expect(w.waiting().map((q) => q.id)).toEqual([nudge.id]);
      expect(decodeSplitAsk(w.s().questions.find((q) => q.id === nudge.id)!.subjectId)?.h?.map((h) => h.c)).toEqual(['jn']);
      expect(incomeHas(w.s(), 'jn')).toBe(false);
      expect(moneyInQuestions(w.s())).toEqual([]);
      expect(w.week()).toBe(before);

      w.set(day, '08:45');
      const reply = await w.say('yes');
      clean(reply);
      expect(reply[0].text).not.toMatch(/Text "help" any time/);
      expect(reply[0].text).toContain(`I've marked Jay's £20 for dinner as paid, and the £20 from ${payer} comes off your spending.`);
      expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000, paidTxnId: 'jn' });
      expect(w.week()).toBe(before - 2000);
      for (let i = 0; i < 3; i++) refresh(w.s(), w.clock.now());
      expect(w.week()).toBe(before - 2000); // once
      expect(incomeHas(w.s(), 'jn')).toBe(false);
      expect(moneyInQuestions(w.s())).toEqual([]);
      expect(w.waiting()).toEqual([]);
      // "undo my answer" puts it all back: the share open, nothing netted, the credit held on the question again.
      await w.say('undo');
      expect(w.person(JAY).status).toBe('open');
      expect(w.person(JAY).paidTxnId).toBeUndefined();
      expect(w.week()).toBe(before);
      expect(incomeHas(w.s(), 'jn')).toBe(false);
    });

    it.each(['2', 'not yet'])('"%s": the share stays open, nothing netted, and the held credit gets its own question next (queued)', async (no) => {
      const { w, nudge, day } = await nudgeSeen();
      const before = w.week();
      await w.land(fp('jn', payer, { date: day }));
      w.set(day, '08:45');
      const reply = await w.say(no);
      expect(reply[0].text).not.toMatch(/Text "help" any time/);
      expect(w.s().questions.find((q) => q.id === nudge.id)).toMatchObject({ status: 'answered', answer: '2' });
      expect(w.person(JAY).status).toBe('open');
      expect(w.person(JAY).paidTxnId).toBeUndefined();
      expect(w.week()).toBe(before);
      expect(w.waiting().map((q) => [q.status, q.prompt])).toEqual([['queued', CHECK(payer)]]);
      expect(incomeHas(w.s(), 'jn')).toBe(false);
      expect(moneyInQuestions(w.s())).toEqual([]);
    });
  });

  it('146: a £20 credit from JAY OKAFOR while "Has Jay paid?" is asked is sure: paid, netted once, the nudge closed, no income question', async () => {
    const { w, nudge, day } = await nudgeSeen();
    const before = w.week();
    await w.land(fp('jn', 'JAY OKAFOR', { date: day }));
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000, paidTxnId: 'jn' });
    expect(w.s().questions.find((q) => q.id === nudge.id)?.status).toBe('skipped');
    expect(w.waiting()).toEqual([]);
    expect(w.week()).toBe(before - 2000);
    for (let i = 0; i < 3; i++) refresh(w.s(), w.clock.now());
    expect(w.week()).toBe(before - 2000);
    expect(incomeHas(w.s(), 'jn')).toBe(false);
    expect(moneyInQuestions(w.s())).toEqual([]);
  });

  describe.each(['DAVID SMITH', 'UBER BV'])('final review finding 2: a £20 credit from %s while "Has Jay paid?" is asked', (payer) => {
    it('is not held on the nudge; a "yes" marks Jay paid WITHOUT netting it (week unchanged), and the credit gets its own question', async () => {
      const { w, nudge, day } = await nudgeSeen();
      const before = w.week();
      await w.land(fp('ds', payer, { date: day }));
      expect(w.s().questions.find((q) => q.id === nudge.id)?.status).toBe('asked');
      expect(decodeSplitAsk(w.s().questions.find((q) => q.id === nudge.id)!.subjectId)?.h).toBeUndefined();
      w.set(day, '08:45');
      const reply = await w.say('yes');
      expect(reply[0].text).toContain("I've marked Jay's £20 for dinner as paid.");
      expect(reply[0].text).not.toMatch(/comes off your spending/);
      expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000 });
      expect(w.person(JAY).paidTxnId).toBeUndefined();
      expect(w.week()).toBe(before); // nothing netted
      expect(w.s().analysis!.txns.find((t) => t.id === 'ds')?.type).not.toBe('refund');
      // Its own question, by the normal money-in rules (DAVID SMITH: money in from a person; UBER BV: gig pay), waiting to ride a message.
      expect(w.s().questions.filter((q) => q.kind !== 'split_paid' && q.subjectId === payer && q.status === 'queued')).toHaveLength(1);
    });
  });

  it('a SURE credit (its reference) with a nudge queued: settled, the nudge closed unasked, no income question', async () => {
    const w = await world({ priyaPaid: true, reminders: true });
    w.set('2026-11-12', '12:05');
    await w.land({ id: 'coffee1', date: '2026-11-12', amount: -350, description: 'PRET A MANGER', type: 'card', category: 'Food' });
    expect(w.waiting().map((q) => q.prompt)).toEqual(['Has Jay paid the £20 for dinner?']);
    const out = await w.land(fp('jay3', 'JAY OKAFOR', { date: '2026-11-12', description: `JAY OKAFOR ${JAY}` }));
    expect(out.filter((m) => INCOME_WORDS.test(m.text))).toEqual([]);
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidTxnId: 'jay3' });
    expect(w.waiting()).toEqual([]);
    expect(incomeHas(w.s(), 'jay3')).toBe(false);
    expect(moneyInQuestions(w.s())).toEqual([]);
  });

  it('a waiting claim ("Jay says they\'ve paid... Has it arrived?") is superseded the same way: one question about the credit, no income question', async () => {
    const w = await world();
    const st = w.s();
    Object.assign(st.splits![0].people[0], { status: 'claimed', claimedAt: w.clock.now().toISOString() });
    w.store.put(st);
    refresh(w.s(), w.clock.now()); // no linked bank: the claim is queued at once
    w.store.put(w.s());
    const claim = w.waiting().find((q) => q.prompt.startsWith('Jay says'));
    expect(claim?.status).toBe('queued');
    const out = await w.land(fp('jc', 'J OKAFOR'));
    expect(out.filter((m) => INCOME_WORDS.test(m.text))).toEqual([]);
    expect(w.s().questions.find((q) => q.id === claim!.id)).toMatchObject({ status: 'skipped' });
    expect(w.waiting().map((q) => q.prompt).filter((p) => /Jay/.test(p))).toEqual([CHECK('J OKAFOR')]);
    expect(incomeHas(w.s(), 'jc')).toBe(false);
    expect(moneyInQuestions(w.s())).toEqual([]);
  });

  it('a second credit while a credit question about Jay waits still waits for it (one credit question per share at a time)', async () => {
    const w = await world();
    await w.land(fp('c1', 'J OKAFOR'));
    await w.land(fp('c2', 'J OKAFOR', { amount: 1000 }));
    expect(w.waiting().map((q) => q.prompt)).toEqual([CHECK('J OKAFOR')]);
  });
});
