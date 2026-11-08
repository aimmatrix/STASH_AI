import { describe, expect, it } from 'vitest';
import { categorise, categoriseAll } from '../src/engine/categorise';
import { lookupMerchant, MERCHANTS } from '../src/fixtures/merchants';
import type { AnswerRule, Category, Txn, TxnType } from '../src/types';

let n = 0;
const t = (description: string, type: TxnType = 'card', amount = -1000, counterparty?: string): Txn => ({
  id: `c${++n}`, date: '2026-10-01', amount, description, type, counterparty,
});

describe('categorise: every description the fixtures generate', () => {
  const everyday: [string, Category][] = [
    ['TESCO STORES 3317', 'Food'], ['SAINSBURYS S/MKTS', 'Food'], ['LIDL GB LONDON', 'Food'],
    ['PRET A MANGER', 'Food'], ['GREGGS PLC', 'Food'], ['COSTA COFFEE', 'Food'], ['NANDOS', 'Food'],
    ['MCDONALDS', 'Food'], ['UBER *EATS 8H2K', 'Food'],
    ['TFL TRAVEL CH', 'Transport'], ['TRAINLINE.COM', 'Transport'], ['SHELL 4412', 'Transport'], ['UBER *TRIP 9X1Z', 'Transport'],
    ['AMAZON.CO.UK*2K4LM9X', 'Shopping'], ['PRIMARK', 'Shopping'], ['ARGOS', 'Shopping'], ['ASOS.COM', 'Shopping'], ['CURRYS ONLINE', 'Shopping'],
    ['ODEON CINEMAS', 'Entertainment'], ['STEAM GAMES', 'Entertainment'], ['WETHERSPOON', 'Entertainment'],
    ['BOOTS', 'Health'], ['SUPERDRUG', 'Health'],
  ];
  it.each(everyday)('%s -> %s', (description, category) => {
    const r = categorise(t(description));
    expect(r.category).toBe(category);
    expect(r.merchant).toBeDefined();
    expect(r.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('ATM cash is Other and known', () => {
    const r = categorise(t('CASH WITHDRAWAL', 'atm'));
    expect(r.category).toBe('Other');
    expect(r.confidence).toBe(1);
    expect(r.merchant?.label).toBe('Cash');
  });

  const recurring: [string, string | undefined, string, string | undefined, string | undefined][] = [
    ['LANDLORD LTD RENT', undefined, 'Rent', 'housing', undefined],
    ['STUDENT HALLS LTD RENT', undefined, 'Rent', 'housing', undefined],
    ['NATIONWIDE MORTGAGE', undefined, 'Mortgage', 'housing', undefined],
    ['LBH COUNCIL TAX', undefined, 'Council tax', 'bill', undefined],
    ['PUREGYM LTD', undefined, 'PureGym', 'subscription', 'gym'],
    ['THREE MOBILE', undefined, 'Three', 'bill', 'phone'],
    ['APPLE.COM/BILL', 'Apple Music', 'Apple Music', 'subscription', 'music'],
    ['NETFLIX.COM', undefined, 'Netflix', 'subscription', 'video'],
    ['SLC STUDENT FINANCE', undefined, 'Student loan', 'student_loan', undefined],
    ['SPOTIFY P1A2B3', undefined, 'Spotify', 'subscription', 'music'],
    ['DUOLINGO', undefined, 'Duolingo', 'subscription', 'other'],
    ['GIFFGAFF', undefined, 'giffgaff', 'bill', 'phone'],
    ['ROOFOODS LTD', undefined, 'Deliveroo', 'gig', undefined],
    ['UBER BV', undefined, 'Uber', 'gig', undefined],
    ['ADMIRAL INSURANCE', undefined, 'Car insurance', 'bill', undefined],
    ['VODAFONE LTD', undefined, 'Vodafone', 'bill', 'phone'],
    ['KLARNA*ASOS', undefined, 'Klarna', 'debt', undefined],
    ['OCTOPUS ENERGY', undefined, 'Energy', 'bill', undefined],
    ['VIRGIN MEDIA', undefined, 'Broadband', 'bill', undefined],
    ['THE AA MEMBERSHIP', undefined, 'AA', 'bill', undefined],
    ['DISNEY PLUS', undefined, 'Disney+', 'subscription', 'video'],
  ];
  it.each(recurring)('%s (%s) -> merchant %s', (description, counterparty, label, kind, service) => {
    const info = lookupMerchant(`${description} ${counterparty ?? ''}`.trim());
    expect(info?.label).toBe(label);
    expect(info?.kind).toBe(kind);
    expect(info?.service).toBe(service);
    // categorise also finds it through description + counterparty
    expect(categorise(t(description, 'direct_debit', -1000, counterparty)).merchant?.label).toBe(label);
  });

  it('salary, employers and family are not unknown merchants', () => {
    for (const d of ['ACME LTD SALARY', 'NORTHWIND PLC SALARY', 'BEAN THERE CAFE LTD']) {
      expect(categorise(t(d, 'bacs', 100000)).confidence).toBeGreaterThanOrEqual(0.9);
    }
    expect(categorise(t('MUM', 'standing_order', 5000)).confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('PureGym is Health, Netflix is Subscriptions, Uber Eats is Food', () => {
    expect(categorise(t('PUREGYM LTD', 'direct_debit')).category).toBe('Health');
    expect(categorise(t('NETFLIX.COM')).category).toBe('Subscriptions');
    expect(categorise(t('UBER *EATS 8H2K')).category).toBe('Food');
  });
});

describe('categorise: fallbacks and rules', () => {
  it('uses the ported app keyword rules when the table has no entry', () => {
    const r = categorise(t('JOES PIZZA BAR'));
    expect(r.category).toBe('Food');
    expect(r.confidence).toBe(0.7);
    expect(r.merchant).toBeUndefined();
  });

  it('unmatched card merchants are Other with low confidence', () => {
    const r = categorise(t('XQZ TRADING 42'));
    expect(r.category).toBe('Other');
    expect(r.confidence).toBeLessThan(0.5);
  });

  it('own transfers to a savings pot are Savings', () => {
    expect(categorise(t('TO SAVINGS POT', 'transfer_own')).category).toBe('Savings');
    expect(categorise(t('TO JOINT ACCOUNT', 'transfer_own')).category).toBe('Other');
  });

  it('a category rule overrides the merchant table', () => {
    const rules: AnswerRule[] = [{ key: 'ARGOS', meaning: 'category', category: 'Other' }];
    const r = categorise(t('ARGOS'), rules);
    expect(r.category).toBe('Other');
    expect(r.confidence).toBe(1);
    expect(categorise(t('ARGOS')).category).toBe('Shopping');
  });

  it('categoriseAll returns copies with category set and keeps manual categories', () => {
    const input = [t('TESCO STORES 3317'), { ...t('lunch', 'cash_manual'), category: 'Food' as Category }, t('CURRYS ONLINE')];
    const out = categoriseAll(input, [{ key: 'CURRYS', meaning: 'category', category: 'Other' }]);
    expect(out.map((x) => x.category)).toEqual(['Food', 'Food', 'Other']);
    expect(input[0].category).toBeUndefined();
    expect(out[0]).not.toBe(input[0]);
  });

  it('every merchant entry has a key and a label', () => {
    for (const { info } of MERCHANTS) {
      expect(info.key).toBeTruthy();
      expect(info.label).toBeTruthy();
    }
  });
});
