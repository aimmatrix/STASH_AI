import {
    paypalMeUrl, monzoMeUrl, revolutUrl, wiseUrl, cashAppUrl,
    paymentReference, validateBankFields, buildRailLink,
} from '../lib/settleRails';

describe('link builders', () => {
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
        expect(monzoMeUrl('alexcarter', 12.34, 'STASH-7F3K'))
            .toBe('https://monzo.me/alexcarter?amount=12.34&description=STASH-7F3K');
    });
    it('monzoMeUrl: zero amount → bare handle', () => {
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

describe('buildRailLink (currency-safe)', () => {
    it('same currency: passes local amount through', () => {
        const r = buildRailLink({
            rail: 'paypal', handle: 'alex', localAmount: 25, debtorCurrency: 'GBP',
            billCurrency: 'GBP', fxRateLocked: 1,
        });
        expect(r.url).toBe('https://www.paypal.me/alex/25GBP');
        expect(r.omitAmountFromUrl).toBe(false);
        expect(r.showEquivalentNote).toBe(false);
    });
    it('cross-currency PayPal: bill amount + currency suffix + equivalent note', () => {
        const r = buildRailLink({
            rail: 'paypal', handle: 'alex', localAmount: 115, debtorCurrency: 'EUR',
            billCurrency: 'GBP', handleCurrency: 'GBP', fxRateLocked: 1.15,
        });
        expect(r.url).toBe('https://www.paypal.me/alex/100GBP');
        expect(r.showEquivalentNote).toBe(true);
        expect(r.linkAmount).toBe(100);
    });
    it('cross-currency Monzo: omits amount from URL', () => {
        const r = buildRailLink({
            rail: 'monzo', handle: 'alex', localAmount: 115, debtorCurrency: 'EUR',
            billCurrency: 'GBP', fxRateLocked: 1.15, reference: 'STASH-7F3K',
        });
        expect(r.url).toBe('https://monzo.me/alex');
        expect(r.omitAmountFromUrl).toBe(true);
        expect(r.showEquivalentNote).toBe(true);
    });
});

describe('paymentReference', () => {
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

describe('validateBankFields (errors-map shape)', () => {
    it('UK valid → empty errors', () => {
        expect(validateBankFields('GB', {
            account_name: 'Alex Carter', sort_code: '040004', account_number: '12345678',
        })).toEqual({});
    });
    it('UK missing fields → keyed errors', () => {
        const res = validateBankFields('GB', { account_name: 'Alex' });
        expect(res).toHaveProperty('sort_code');
        expect(res).toHaveProperty('account_number');
    });
    it('NG requires bank_name + 10-digit NUBAN', () => {
        expect(validateBankFields('NG', {
            account_name: 'Alex', bank_name: 'GTBank', account_number: '0123456789',
        })).toEqual({});
        expect(Object.keys(validateBankFields('NG', { account_name: 'Alex' })).length).toBeGreaterThan(0);
    });
    it('US requires 9-digit routing', () => {
        expect(validateBankFields('US', {
            account_name: 'Alex', routing_number: '021000021', account_number: '12345678',
        })).toEqual({});
        expect(validateBankFields('US', {
            account_name: 'Alex', routing_number: '123', account_number: '12345678',
        })).toHaveProperty('routing_number');
    });
    it('Australia requires a 6-digit BSB and 5-9 digit account number', () => {
        expect(validateBankFields('AU', {
            account_name: 'Alex', bsb: '123-456', account_number: '123456789',
        })).toEqual({});
        expect(validateBankFields('AU', {
            account_name: 'Alex', bsb: '123', account_number: '1234',
        })).toEqual(expect.objectContaining({ bsb: expect.any(String), account_number: expect.any(String) }));
    });
    it('IBAN-zone requires a checksum-valid IBAN', () => {
        expect(validateBankFields('ES', { account_name: 'Alex', iban: 'ES9121000418450200051332' })).toEqual({});
        expect(validateBankFields('ES', { account_name: 'Alex', iban: 'NOPE' })).toHaveProperty('iban');
    });
});
