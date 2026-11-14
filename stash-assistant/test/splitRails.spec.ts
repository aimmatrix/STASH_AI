// src/split/rails.ts: the app's own tests for lib/settleRails.ts (1b789c56, __tests__/settleRails.test.ts), ported as they are, then
// the service's additions (the pay-link allow-list and payLinkFor in minor units). Task 11.3, reused by 11.2.
import { describe, expect, it } from 'vitest';
import {
  buildRailLink, cashAppUrl, monzoMeUrl, payLinkFor, payLinkRail, paymentReference, paypalMeUrl, PAY_LINK_HOSTS, revolutUrl,
  validateBankFields, wiseUrl, bankFieldsForCountry,
} from '../src/split/rails';

describe('link builders (ported)', () => {
  it('paypalMeUrl: amount + currency suffix, 2dp for non-whole', () => {
    expect(paypalMeUrl('alexcarter', 42.5, 'GBP')).toBe('https://www.paypal.me/alexcarter/42.50GBP');
  });
  it('paypalMeUrl: whole amount has no decimals; strips leading @', () => {
    expect(paypalMeUrl('@alexcarter', 10, 'GBP')).toBe('https://www.paypal.me/alexcarter/10GBP');
  });
  it('paypalMeUrl: zero/NaN omits the amount', () => {
    expect(paypalMeUrl('alexcarter', 0)).toBe('https://www.paypal.me/alexcarter');
    expect(paypalMeUrl('alexcarter', NaN)).toBe('https://www.paypal.me/alexcarter');
  });
  it('monzoMeUrl: carries amount + description(ref)', () => {
    expect(monzoMeUrl('alexcarter', 12.34, 'STASH-7F3K')).toBe('https://monzo.me/alexcarter?amount=12.34&description=STASH-7F3K');
  });
  it('monzoMeUrl: zero amount -> bare handle', () => {
    expect(monzoMeUrl('alexcarter', 0, 'STASH-7F3K')).toBe('https://monzo.me/alexcarter');
  });
  it('revolutUrl / wiseUrl: handle only', () => {
    expect(revolutUrl('alexcarter')).toBe('https://revolut.me/alexcarter');
    expect(wiseUrl('alexcarter')).toBe('https://wise.com/pay/me/alexcarter');
  });
  it('cashAppUrl: $cashtag + whole amount; strips leading $', () => {
    expect(cashAppUrl('$alexcarter', 15)).toBe('https://cash.app/$alexcarter/15');
  });
});

describe('buildRailLink, currency-safe (ported)', () => {
  it('same currency: passes local amount through', () => {
    const r = buildRailLink({ rail: 'paypal', handle: 'alex', localAmount: 25, debtorCurrency: 'GBP', billCurrency: 'GBP', fxRateLocked: 1 });
    expect(r.url).toBe('https://www.paypal.me/alex/25GBP');
    expect(r.omitAmountFromUrl).toBe(false);
    expect(r.showEquivalentNote).toBe(false);
  });
  it('cross-currency PayPal: bill amount + currency suffix + equivalent note', () => {
    const r = buildRailLink({ rail: 'paypal', handle: 'alex', localAmount: 115, debtorCurrency: 'EUR', billCurrency: 'GBP', handleCurrency: 'GBP', fxRateLocked: 1.15 });
    expect(r.url).toBe('https://www.paypal.me/alex/100GBP');
    expect(r.showEquivalentNote).toBe(true);
    expect(r.linkAmount).toBe(100);
  });
  it('cross-currency Monzo: omits amount from URL', () => {
    const r = buildRailLink({ rail: 'monzo', handle: 'alex', localAmount: 115, debtorCurrency: 'EUR', billCurrency: 'GBP', fxRateLocked: 1.15, reference: 'STASH-7F3K' });
    expect(r.url).toBe('https://monzo.me/alex');
    expect(r.omitAmountFromUrl).toBe(true);
    expect(r.showEquivalentNote).toBe(true);
  });
});

describe('paymentReference (ported)', () => {
  it('is STASH-prefixed, uppercase, short, no ambiguous chars', () => {
    const ref = paymentReference('bill-1234', 'participant-9876');
    expect(ref).toMatch(/^STASH-[A-Z0-9]{4}$/);
    expect(ref).toBe(ref.toUpperCase());
    expect(ref.replace('STASH-', '')).not.toMatch(/[01OIL]/);
  });
  it('is deterministic per (billId, participantId) and differs across participants', () => {
    expect(paymentReference('b1', 'pA')).toBe(paymentReference('b1', 'pA'));
    expect(paymentReference('b1', 'pA')).not.toBe(paymentReference('b1', 'pB'));
  });
});

describe('validateBankFields (ported)', () => {
  it('UK valid -> empty errors', () => {
    expect(validateBankFields('GB', { account_name: 'Alex Carter', sort_code: '040004', account_number: '12345678' })).toEqual({});
  });
  it('UK missing fields -> keyed errors', () => {
    const res = validateBankFields('GB', { account_name: 'Alex' });
    expect(res).toHaveProperty('sort_code');
    expect(res).toHaveProperty('account_number');
  });
  it('NG requires bank_name + 10-digit NUBAN', () => {
    expect(validateBankFields('NG', { account_name: 'Alex', bank_name: 'GTBank', account_number: '0123456789' })).toEqual({});
    expect(Object.keys(validateBankFields('NG', { account_name: 'Alex' })).length).toBeGreaterThan(0);
    expect(validateBankFields('NG', { account_name: 'Alex', bank_name: 'GTBank', account_number: '012345678' })).toHaveProperty('account_number');
  });
  it('US requires 9-digit routing', () => {
    expect(validateBankFields('US', { account_name: 'Alex', routing_number: '021000021', account_number: '12345678' })).toEqual({});
    expect(validateBankFields('US', { account_name: 'Alex', routing_number: '123', account_number: '12345678' })).toHaveProperty('routing_number');
  });
  it('Australia requires a 6-digit BSB and 5-9 digit account number', () => {
    expect(validateBankFields('AU', { account_name: 'Alex', bsb: '123-456', account_number: '123456789' })).toEqual({});
    expect(validateBankFields('AU', { account_name: 'Alex', bsb: '123', account_number: '1234' }))
      .toEqual(expect.objectContaining({ bsb: expect.any(String), account_number: expect.any(String) }));
  });
  it('IBAN-zone requires a checksum-valid IBAN', () => {
    expect(validateBankFields('ES', { account_name: 'Alex', iban: 'ES9121000418450200051332' })).toEqual({});
    expect(validateBankFields('ES', { account_name: 'Alex', iban: 'NOPE' })).toHaveProperty('iban');
  });
  it('a UK sort code may be typed with spaces, hyphens or dots', () => {
    for (const sc of ['04-00-04', '04 00 04', '04.00.04', '040004']) {
      expect(validateBankFields('GB', { account_name: 'Alex', sort_code: sc, account_number: '12345678' }), sc).toEqual({});
    }
    for (const sc of ['04-00-4', '04/00/04', 'ab-cd-ef', '04-00-045']) {
      expect(validateBankFields('GB', { account_name: 'Alex', sort_code: sc, account_number: '12345678' }), sc).toHaveProperty('sort_code');
    }
  });

  it('the field lists for the two countries Stash serves', () => {
    expect(bankFieldsForCountry('GB').map((f) => f.key)).toEqual(['account_name', 'sort_code', 'account_number']);
    expect(bankFieldsForCountry('ng').map((f) => f.key)).toEqual(['account_name', 'bank_name', 'account_number']);
  });
});

describe('the pay-link allow-list (service addition)', () => {
  // Run 8 (task 17.2, owner question 141): Paystack and Flutterwave are gone from the list (seven hosts became five).
  it('accepts the five hosts, with their handles where the builder can use one', () => {
    expect(PAY_LINK_HOSTS.map((h) => h.host)).toEqual(['monzo.me', 'paypal.me', 'revolut.me', 'wise.com', 'cash.app']);
    expect(payLinkRail('https://monzo.me/samc')).toEqual({ rail: 'monzo', handle: 'samc', url: 'https://monzo.me/samc' });
    expect(payLinkRail('https://www.paypal.me/samc')).toMatchObject({ rail: 'paypal', handle: 'samc' });
    expect(payLinkRail('https://revolut.me/samc')).toMatchObject({ rail: 'revolut', handle: 'samc' });
    expect(payLinkRail('https://wise.com/pay/me/samc')).toMatchObject({ rail: 'wise', handle: 'samc' });
    expect(payLinkRail('https://wise.com/pay/r/abc123')).toEqual({ rail: 'wise', url: 'https://wise.com/pay/r/abc123' });
    expect(payLinkRail('https://cash.app/$samc')).toMatchObject({ rail: 'cashapp', handle: 'samc' });
    expect(payLinkRail('https://paystack.com/pay/sam-dinner')).toBeNull();
    expect(payLinkRail('https://flutterwave.com/pay/abc')).toBeNull();
  });

  it('refuses anything else (fail-safe: never shown)', () => {
    for (const bad of [
      'http://monzo.me/samc', 'https://monzo.me.evil.com/samc', 'https://evilmonzo.me/samc', 'https://monzo.me@evil.com/samc',
      'https://user:pw@monzo.me/samc', 'https://monzo.me:8443/samc', 'https://monzo.me/', 'https://wise.com/login', 'https://wise.com/pay/',
      'https://paystack.com/other', 'javascript:alert(1)', 'monzo.me/samc', '', 'not a url', 'https://example.com/pay/x',
    ]) expect(payLinkRail(bad), bad).toBeNull();
  });

  it('payLinkFor: minor units, the amount filled where the rail allows, the link as given where it cannot be built', () => {
    expect(payLinkFor('https://monzo.me/samc', 2050, 'GBP', 'STASH-AB2C'))
      .toEqual({ url: 'https://monzo.me/samc?amount=20.50&description=STASH-AB2C', amountFilled: true, railName: 'Monzo' });
    expect(payLinkFor('https://paypal.me/samc', 2000, 'GBP', 'STASH-AB2C'))
      .toEqual({ url: 'https://www.paypal.me/samc/20GBP', amountFilled: true, railName: 'PayPal' });
    expect(payLinkFor('https://revolut.me/samc', 2000, 'GBP', 'STASH-AB2C')).toEqual({ url: 'https://revolut.me/samc', amountFilled: false, railName: 'Revolut' });
    expect(payLinkFor('https://paystack.com/pay/sam', 500_000, 'NGN', 'STASH-AB2C')).toBeNull(); // run 8: Paystack is gone
    // A handle the builder will not use (odd characters) falls back to the link as given, with nothing filled in.
    expect(payLinkFor('https://monzo.me/sa%22m', 2000, 'GBP', 'STASH-AB2C')).toEqual({ url: 'https://monzo.me/sa%22m', amountFilled: false, railName: 'Monzo' });
    expect(payLinkFor('https://evil.example/x', 2000, 'GBP', 'STASH-AB2C')).toBeNull();
  });

  it('each rail reads its link amount in its own currency: a mismatch fills nothing (never £5,000 for a ₦5,000 share)', () => {
    // Monzo is pounds only.
    expect(payLinkFor('https://monzo.me/sam', 500_000, 'NGN', 'STASH-AB2C')).toEqual({ url: 'https://monzo.me/sam', amountFilled: false, railName: 'Monzo' });
    expect(payLinkFor('https://monzo.me/sam', 2050, 'GBP', 'STASH-AB2C'))
      .toEqual({ url: 'https://monzo.me/sam?amount=20.50&description=STASH-AB2C', amountFilled: true, railName: 'Monzo' });
    // Cash App is dollars only: a pound share opens the bare cashtag.
    expect(payLinkFor('https://cash.app/$sam', 2050, 'GBP', 'STASH-AB2C')).toEqual({ url: 'https://cash.app/$sam', amountFilled: false, railName: 'Cash App' });
    expect(payLinkFor('https://cash.app/$sam', 500_000, 'NGN', 'STASH-AB2C')).toEqual({ url: 'https://cash.app/$sam', amountFilled: false, railName: 'Cash App' });
    // PayPal carries its own currency code; it has no naira, so a naira share fills nothing.
    expect(payLinkFor('https://paypal.me/sam', 2050, 'GBP', 'STASH-AB2C')).toMatchObject({ url: 'https://www.paypal.me/sam/20.50GBP', amountFilled: true });
    expect(payLinkFor('https://paypal.me/sam', 500_000, 'NGN', 'STASH-AB2C')).toEqual({ url: 'https://www.paypal.me/sam', amountFilled: false, railName: 'PayPal' });
    // No amount in the link at all for these.
    for (const url of ['https://revolut.me/sam', 'https://wise.com/pay/me/sam']) {
      for (const cur of ['GBP', 'NGN'] as const) expect(payLinkFor(url, 2000, cur, 'STASH-AB2C')?.amountFilled, `${url} ${cur}`).toBe(false);
    }
    // Run 8: Paystack and Flutterwave links are no longer read at all.
    for (const url of ['https://paystack.com/pay/sam', 'https://flutterwave.com/pay/sam']) expect(payLinkFor(url, 2000, 'NGN', 'STASH-AB2C'), url).toBeNull();
  });
});
