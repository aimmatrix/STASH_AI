import {
    buildManualCreditCardPayload,
    manualCardExternalId,
    parseMajorToMinor,
} from '../lib/manualCreditCards';

describe('manual credit card helpers', () => {
    it('rounds major currency input into minor units (defaults to GBP, x100)', () => {
        expect(parseMajorToMinor('123.45')).toBe(12345);
        expect(parseMajorToMinor('10.999')).toBe(1100);
        expect(parseMajorToMinor('')).toBeNull();
        expect(parseMajorToMinor('abc')).toBeNull();
    });

    it('scales x100 for explicit 2-decimal currencies (GBP/USD)', () => {
        expect(parseMajorToMinor('1.50', 'GBP')).toBe(150);
        expect(parseMajorToMinor('1.50', 'USD')).toBe(150);
    });

    it('scales x1000 for OMR (baisa), not x100', () => {
        expect(parseMajorToMinor('1.500', 'OMR')).toBe(1500);
        expect(parseMajorToMinor('10.999', 'OMR')).toBe(10999);
    });

    it('builds a CREDIT_CARD bank_accounts payload for manual cards', () => {
        expect(manualCardExternalId('user-123')).toMatch(/^manual-user-123-/);

        const payload = buildManualCreditCardPayload({
            userId: 'user-123',
            connectionId: 'conn-456',
            cardName: 'Barclaycard Platinum',
            cardNetwork: 'visa',
            balance: '321.10',
            creditLimit: '1200',
            apr: '29.9',
            statementBalance: '250',
            statementDate: '2026-05-01',
            minimumPayment: '25.50',
            paymentDueDate: '2026-05-15',
            currency: 'GBP',
        });

        expect(payload).toMatchObject({
            user_id: 'user-123',
            connection_id: 'conn-456',
            account_type: 'CREDIT_CARD',
            is_manual: true,
            account_name: 'Barclaycard Platinum',
            card_name: 'Barclaycard Platinum',
            card_network: 'visa',
            currency: 'GBP',
            balance_minor: 32110,
            credit_limit_minor: 120000,
            available_credit_minor: 87890,
            apr: 29.9,
            last_statement_balance_minor: 25000,
            last_statement_date: '2026-05-01',
            minimum_payment_minor: 2550,
            payment_due_date: '2026-05-15',
        });
    });

    it('builds a CREDIT_CARD payload for OMR at the correct x1000 scale', () => {
        const payload = buildManualCreditCardPayload({
            userId: 'user-om',
            connectionId: 'conn-om',
            cardName: 'Oman Card',
            cardNetwork: 'visa',
            balance: '321.500',
            creditLimit: '1200',
            apr: '',
            statementBalance: '',
            statementDate: '',
            minimumPayment: '',
            paymentDueDate: '',
            currency: 'OMR',
        });

        expect(payload.currency).toBe('OMR');
        expect(payload.balance_minor).toBe(321500);
        expect(payload.credit_limit_minor).toBe(1200000);
        expect(payload.available_credit_minor).toBe(1200000 - 321500);
    });

    it('omits optional numeric/date fields when left blank', () => {
        const payload = buildManualCreditCardPayload({
            userId: 'u',
            connectionId: 'c',
            cardName: 'Manual Card',
            cardNetwork: 'other',
            balance: '42',
            creditLimit: '',
            apr: '',
            statementBalance: '',
            statementDate: '',
            minimumPayment: '',
            paymentDueDate: '',
            currency: 'USD',
        });

        expect(payload.credit_limit_minor).toBeNull();
        expect(payload.available_credit_minor).toBeNull();
        expect(payload.apr).toBeNull();
        expect(payload.last_statement_balance_minor).toBeNull();
        expect(payload.last_statement_date).toBeNull();
        expect(payload.minimum_payment_minor).toBeNull();
        expect(payload.payment_due_date).toBeNull();
    });
});
