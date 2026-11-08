import { describe, expect, it } from 'vitest';
import { isFamilyKey, isPersonToPerson, normaliseKey, slugKey, titleCaseKey } from '../src/engine/normalise';
import type { Txn, TxnType } from '../src/types';

const key = (description: string, counterparty?: string) => normaliseKey({ description, counterparty });
const txn = (description: string, type: TxnType, amount = -10000, counterparty?: string): Txn => ({
  id: 'x', date: '2026-10-01', amount, description, type, counterparty,
});

describe('normaliseKey', () => {
  it('strips card refs and reference codes', () => {
    expect(key('UBER *EATS 8H2K')).toBe('UBER EATS');
    expect(key('SPOTIFY P1A2B3')).toBe('SPOTIFY');
    expect(key('TESCO STORES 3317')).toBe('TESCO');
    expect(key('SHELL 4412')).toBe('PETROL');
    expect(key('AMAZON.CO.UK*2K4LM9X')).toBe('AMAZON');
    expect(key('AMAZON.CO.UK*ABCDE')).toBe('AMAZON');
  });

  it('keeps Uber Eats, Uber trips and Uber BV payouts on different keys', () => {
    const keys = new Set([key('UBER *EATS 8H2K'), key('UBER *TRIP 9X1Z'), key('UBER BV')]);
    expect(keys.size).toBe(3);
    expect(key('UBER *TRIP 9X1Z')).toBe('UBER TRIP');
    expect(key('UBER BV')).toBe('UBER BV');
  });

  it('strips salary words from employer keys', () => {
    expect(key('ACME LTD SALARY')).toBe('ACME LTD');
    expect(key('NORTHWIND PLC SALARY')).toBe('NORTHWIND PLC');
  });

  it('uses the counterparty when the description is a processor', () => {
    expect(key('APPLE.COM/BILL', 'Apple Music')).toBe('APPLE MUSIC');
    expect(key('APPLE.COM/BILL')).toBe('APPLE.COM/BILL');
  });

  it('is stable across refs and bank prefixes', () => {
    expect(key('SPOTIFY P1A2B3')).toBe(key('SPOTIFY X9Y8Z7'));
    expect(key('FASTER PAYMENT J SMITH')).toBe('J SMITH');
    expect(key('KLARNA*ASOS 2 OF 6')).toBe('KLARNA ASOS');
    expect(key("SAINSBURY'S S/MKTS")).toBe('SAINSBURYS');
  });

  it('leaves unknown names alone', () => {
    expect(key('R JONES')).toBe('R JONES');
    expect(key('LANDLORD LTD RENT')).toBe('LANDLORD LTD RENT');
    expect(key('LBH COUNCIL TAX')).toBe('LBH COUNCIL TAX');
  });

  it('slug and title case helpers', () => {
    expect(slugKey('ACME LTD')).toBe('acme_ltd');
    expect(slugKey('APPLE.COM/BILL')).toBe('apple_com_bill');
    expect(titleCaseKey('R JONES')).toBe('R Jones');
  });
});

describe('isFamilyKey', () => {
  it.each(['MUM', 'DAD', 'PARENTS', 'NAN', 'GRAN', 'MUM AND DAD', 'MUM & DAD', 'MUM ALLOWANCE', 'GRANDAD'])('%s is family', (k) => {
    expect(isFamilyKey(k)).toBe(true);
  });
  it.each(['MUMFORD LTD', 'J SMITH', 'ACME LTD', 'PARENTAL LEAVE'])('%s is not family', (k) => {
    expect(isFamilyKey(k)).toBe(false);
  });
});

describe('isPersonToPerson', () => {
  it('spots people on faster payments and standing orders', () => {
    expect(isPersonToPerson(txn('J SMITH', 'faster_payment', 20000))).toBe(true);
    expect(isPersonToPerson(txn('K AHMED', 'faster_payment', 30000, 'K AHMED'))).toBe(true);
    expect(isPersonToPerson(txn('R JONES', 'standing_order'))).toBe(true);
    expect(isPersonToPerson(txn('MUM', 'standing_order', 5000))).toBe(true);
    expect(isPersonToPerson(txn('JOHN SMITH', 'faster_payment'))).toBe(true);
  });
  it('does not call companies, merchants or card spends people', () => {
    expect(isPersonToPerson(txn('LANDLORD LTD RENT', 'standing_order'))).toBe(false);
    expect(isPersonToPerson(txn('BEAN THERE CAFE LTD', 'bacs', 20000))).toBe(false);
    expect(isPersonToPerson(txn('NATIONWIDE MORTGAGE', 'standing_order'))).toBe(false);
    expect(isPersonToPerson(txn('THREE MOBILE', 'faster_payment'))).toBe(false);
    expect(isPersonToPerson(txn('J SMITH', 'card'))).toBe(false);
    expect(isPersonToPerson(txn('NORTHWIND PLC SALARY', 'bacs', 300000))).toBe(false);
  });
});
