// Run 8 task 17.1, the review follow-up: a yes to "Is this from Max?" remembers a person-shaped payer name even when its first name
// already matches, so a friend who can never be sure for another reason is confirmed once, not asked every repayment: an accented name
// ('JOSÉ GARCIA'), a first name that is a business word ('CHARITY OKAFOR'), a name the engine reads as an organisation ('JAY TRUST'),
// a credit typed bacs. A saved name is sure on any credit kind afterwards. Legal forms, brands, trading-name endings and card / direct
// debit history are still never remembered. engine/normalise.ts reads Latin accented letters as name letters.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { afterNewTxns } from '../src/brain/events';
import { aliasLearned, confirmableName, matchCredit, payerShape, type CreditIn, type OpenShare } from '../src/engine/splitMatch';
import { isPersonToPerson, looksLikePerson } from '../src/engine/normalise';
import { shopKeyOf } from '../src/prices/book';
import { getKnowledge } from '../src/brain/knowledge';
import { newSplitToken } from '../src/split/token';
import { signUp } from './support/signUp';
import type { Deps, Question, SplitBill, Txn } from '../src/types';

const MON = '2026-11-09';
afterEach(() => vi.unstubAllEnvs());

describe('confirmableName and aliasLearned (pure)', () => {
  const ask = (payer: string, name: string) => ({ t: 'match' as const, why: 'name' as const, payer, name, amt: 3000, left: 3000 });

  it('remembers a person-shaped name even when its first name already matches', () => {
    for (const [payer, name] of [['JOSÉ GARCIA', 'José'], ['ZOË ADAMS', 'Zoë'], ['RENÉE DUPONT', 'Renée'], ['MAX POWER', 'Max'], ['JAY TRUST', 'Jay'],
      ['CHARITY OKAFOR', 'Charity'], ['JAY BANKS', 'Jay'], ['MRS JAY SMITH', 'Jay'], ['A SMITH', 'Max'], ['ŁUKASZ NOWAK', 'Łukasz']] as const) {
      expect(confirmableName(payer, name), payer).toBe(true);
      expect(aliasLearned(ask(payer, name)), payer).toBe(true);
    }
  });

  it('never a legal form, a brand, a trading-name ending, another business word, a lone-letter surname, or a shop in the history', () => {
    for (const [payer, name] of [['JAY OKAFOR LTD', 'Jay'], ['UBER BV', 'Uber'], ['TED BAKER', 'Ted'], ['JOHN LEWIS', 'John'], ['JAY PIXELWORKS', 'Jay'],
      ['BLUE JAY CAFE', 'Jay'], ["JAY'S CAFE", 'Jay'], ['JAY PLUMBING', 'Jay'], ['CHARITY OKAFOR', 'Jay'], ['OKAFOR CHARITY', 'Charity'],
      ['MR JAY O', 'Jay'], ['JAY', 'Jay'], ['JAY A B OKAFOR', 'Jay']] as const) {
      expect(confirmableName(payer, name), payer).toBe(false);
      expect(aliasLearned(ask(payer, name)), payer).toBe(false);
    }
    expect(aliasLearned({ ...ask('MAX POWER', 'Max'), nb: true })).toBe(false);
    expect(aliasLearned({ ...ask('MAX POWER', 'Max'), amt: 1000 })).toBe(false); // a part amount
  });

  it('a confirmed name is sure on a bacs credit too, and for a first-name business word; card / DD history still asks', () => {
    const share = (o: Partial<OpenShare> = {}): OpenShare => ({ splitId: 'sp_1', ref: 'STASH-MM11', name: 'Max', owedMinor: 3000, leftMinor: 3000, createdDay: MON, createdAt: `${MON}T12:00:00.000Z`, spendKnown: true, ...o });
    const credit = (payer: string, o: Partial<CreditIn> = {}): CreditIn => ({ amount: 3000, date: MON, text: payer, payer, transfer: true, person: true, ...o });
    expect(matchCredit(credit('MAX POWER', { transfer: false }), [share()]).kind).toBe('ask');
    expect(matchCredit(credit('MAX POWER', { transfer: false }), [share({ aliases: ['MAX POWER'] })]).kind).toBe('sure');
    const charity = share({ name: 'Charity' });
    expect(payerShape('CHARITY OKAFOR')).toBe('business');
    expect(matchCredit(credit('CHARITY OKAFOR'), [charity]).kind).toBe('ask');
    expect(matchCredit(credit('CHARITY OKAFOR'), [{ ...charity, aliases: ['CHARITY OKAFOR'] }]).kind).toBe('sure');
    expect(matchCredit(credit('MAX POWER', { seen: true }), [share({ aliases: ['MAX POWER'] })]).kind).toBe('ask');
    expect(matchCredit(credit('BLUE MAX CAFE'), [share({ aliases: ['BLUE MAX CAFE'] })]).kind).toBe('ask');
  });
});

describe('engine/normalise.ts: Latin accented letters are name letters (and the callers that refuse a person still refuse)', () => {
  it('looksLikePerson and isPersonToPerson read JOSÉ GARCIA, ZOË ADAMS, RENÉE DUPONT, ŁUKASZ NOWAK as people (also in decomposed form)', () => {
    for (const n of ['JOSÉ GARCIA', 'ZOË ADAMS', 'RENÉE DUPONT', 'ŁUKASZ NOWAK', 'José García', 'JOSÉ GARCIA']) {
      expect(looksLikePerson({ description: n }), n).toBe(true);
      expect(isPersonToPerson({ id: 'x', date: MON, amount: 3000, description: n, type: 'faster_payment' }), n).toBe(true);
    }
    // Still not a person: an organisation word, one word, a card payment, a non-Latin script.
    for (const n of ['JOSÉ GARCIA LTD', 'JOSÉ', 'ΓΙΑΝΝΗΣ ΠΑΠΑΣ']) expect(looksLikePerson({ description: n }), n).toBe(false);
    expect(isPersonToPerson({ id: 'x', date: MON, amount: -3000, description: 'JOSÉ GARCIA', type: 'card' })).toBe(false);
  });

  it('the price book still never makes a shop key of a person-shaped name (now accented names too)', () => {
    expect(shopKeyOf('JOSÉ GARCIA')).toBeNull();
    expect(shopKeyOf('J SMITH')).toBeNull();
    expect(shopKeyOf('TESCO')).not.toBeNull();
  });
});

describe('end to end: confirmed once, not asked every repayment', () => {
  async function world(name: string) {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example' };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    for (const q of st.questions) q.status = 'answered';
    st.flags.onboardingQuestionsAsked = 3;
    clock.set(londonAt(MON, '12:00').toISOString());
    const at = clock.now().toISOString();
    const sp = (n: number, owed: number): SplitBill => ({
      id: `sp_${n}`, label: 'dinner', currency: 'GBP', totalMinor: owed * 2, ownShareMinor: owed, people: [{ name, owedMinor: owed, status: 'open', ref: `STASH-MM1${n}` }],
      token: newSplitToken(), tokenAt: at, createdDay: MON, createdAt: at, spendTxnId: `din_${n}`,
    });
    st.splits = [sp(1, 3000), sp(2, 1500)];
    for (const s of st.splits) st.txns.push({ id: s.spendTxnId!, date: MON, amount: -s.totalMinor, description: 'DISHOOM LONDON', type: 'card', category: 'Food' });
    refresh(st, clock.now());
    store.put(st);
    const s = () => store.require(userId);
    const land = (t: Txn) => afterNewTxns(deps, userId, [t], { source: 'bank' });
    const person = (n: number) => s().splits!.find((x) => x.id === `sp_${n}`)!.people[0];
    const waiting = (): Question[] => s().questions.filter((q) => q.kind === 'split_paid' && (q.status === 'queued' || q.status === 'asked'));
    const yes = async () => {
      const q = waiting()[0];
      q.status = 'asked';
      q.askedAt = clock.now().toISOString();
      store.put(s());
      return handleInbound(deps, { userId, text: 'yes', channel: 'simulator' });
    };
    return { s, land, person, waiting, yes, deps, store, clock };
  }
  const credit = (id: string, payer: string, amount: number, type: Txn['type']): Txn => ({ id, date: MON, amount, description: payer, counterparty: payer, type });

  it.each([
    ['Max', 'MAX POWER', 'bacs'],
    ['José', 'JOSÉ GARCIA', 'bacs'],
    ['Charity', 'CHARITY OKAFOR', 'faster_payment'],
    ['Jay', 'JAY TRUST', 'faster_payment'],
  ] as const)('%s paying as %s by %s: asked once; a yes remembers it; the next repayment is sure', async (name, payer, type) => {
    const w = await world(name);
    await w.land(credit('c1', payer, 3000, type));
    expect(w.person(1).status).toBe('open');
    expect(w.waiting()).toHaveLength(1);
    const reply = await w.yes();
    expect(reply[0].text).toContain(`Next time ${payer} pays, I'll know it's ${name}.`);
    expect(getKnowledge(w.s(), 'payer_alias', payer.toLowerCase())).toMatchObject({ value: name.toLowerCase() });
    expect(w.person(1).status).toBe('paid');
    await w.land(credit('c2', payer, 1500, type));
    expect(w.person(2)).toMatchObject({ status: 'paid', paidTxnId: 'c2' });
    expect(w.waiting()).toEqual([]);
  });

  it('José paying as JOSÉ GARCIA by faster payment is sure the first time (the accented name is a person)', async () => {
    const w = await world('José');
    await w.land(credit('c1', 'JOSÉ GARCIA', 3000, 'faster_payment'));
    expect(w.person(1)).toMatchObject({ status: 'paid', paidTxnId: 'c1' });
  });

  it('a name with a legal form is still never remembered: JAY OKAFOR LTD asks every time', async () => {
    const w = await world('Jay');
    await w.land(credit('c1', 'JAY OKAFOR LTD', 3000, 'faster_payment'));
    const reply = await w.yes();
    expect(reply[0].text).not.toMatch(/Next time/);
    expect(getKnowledge(w.s(), 'payer_alias', 'jay okafor ltd')).toBeUndefined();
    await w.land(credit('c2', 'JAY OKAFOR LTD', 1500, 'faster_payment'));
    expect(w.person(2).status).toBe('open');
    expect(w.waiting()).toHaveLength(1);
  });
});
