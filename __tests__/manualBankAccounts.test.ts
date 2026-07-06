import {
    buildManualBankAccountPayload,
    parseMajorToMinor,
} from '../lib/manualBankAccounts';

describe('manual bank account helpers', () => {
    it('scales x100 for GBP (default) and explicit 2-decimal currencies', () => {
        expect(parseMajorToMinor('1.50')).toBe(150);
        expect(parseMajorToMinor('1.50', 'GBP')).toBe(150);
    });

    it('scales x1000 for OMR (baisa), not x100', () => {
        expect(parseMajorToMinor('1.500', 'OMR')).toBe(1500);
    });

    it('builds a bank_accounts payload at the GBP scale', () => {
        const payload = buildManualBankAccountPayload({
            userId: 'user-1',
            connectionId: 'conn-1',
            accountLabel: 'Current Account',
            institutionDisplayName: 'Halifax',
            accountType: 'TRANSACTION',
            balance: '250.75',
            currency: 'GBP',
        });

        expect(payload.currency).toBe('GBP');
        expect(payload.balance_minor).toBe(25075);
    });

    it('builds a bank_accounts payload at the OMR (x1000) scale', () => {
        const payload = buildManualBankAccountPayload({
            userId: 'user-2',
            connectionId: 'conn-2',
            accountLabel: 'Muscat Account',
            institutionDisplayName: 'Bank Muscat',
            accountType: 'TRANSACTION',
            balance: '250.750',
            currency: 'OMR',
        });

        expect(payload.currency).toBe('OMR');
        expect(payload.balance_minor).toBe(250750);
    });
});
