import {
    buildManualBankAccountPayload,
    parseMajorToMinor,
    parseOverdraftEar,
    type ManualBankAccountInput,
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

    describe('overdraft limit + EAR', () => {
        const base: ManualBankAccountInput = {
            userId: 'user-3',
            connectionId: 'conn-3',
            accountLabel: 'Current Account',
            institutionDisplayName: 'Halifax',
            accountType: 'TRANSACTION',
            balance: '100',
            currency: 'GBP',
        };

        it('stores a valid overdraft limit in minor units', () => {
            expect(buildManualBankAccountPayload({ ...base, overdraftLimit: '250' }).overdraft_minor).toBe(25000);
            expect(buildManualBankAccountPayload({ ...base, overdraftLimit: '250.50' }).overdraft_minor).toBe(25050);
        });

        it('scales the overdraft limit by the account currency', () => {
            const payload = buildManualBankAccountPayload({
                ...base,
                currency: 'OMR',
                overdraftLimit: '250.750',
            });
            expect(payload.overdraft_minor).toBe(250750);
        });

        it('stores NULL for an omitted, empty, zero, negative or unparseable limit', () => {
            expect(buildManualBankAccountPayload(base).overdraft_minor).toBeNull();
            expect(buildManualBankAccountPayload({ ...base, overdraftLimit: '' }).overdraft_minor).toBeNull();
            expect(buildManualBankAccountPayload({ ...base, overdraftLimit: '   ' }).overdraft_minor).toBeNull();
            expect(buildManualBankAccountPayload({ ...base, overdraftLimit: '0' }).overdraft_minor).toBeNull();
            expect(buildManualBankAccountPayload({ ...base, overdraftLimit: '-50' }).overdraft_minor).toBeNull();
            expect(buildManualBankAccountPayload({ ...base, overdraftLimit: 'abc' }).overdraft_minor).toBeNull();
        });

        it('forces both overdraft fields NULL on a SAVINGS account', () => {
            const payload = buildManualBankAccountPayload({
                ...base,
                accountType: 'SAVINGS',
                overdraftLimit: '250',
                overdraftEar: '39.9',
            });
            expect(payload.overdraft_minor).toBeNull();
            expect(payload.apr).toBeNull();
        });

        it('stores a valid EAR in apr, rounded to 2dp', () => {
            expect(buildManualBankAccountPayload({ ...base, overdraftEar: '39.9' }).apr).toBe(39.9);
            expect(buildManualBankAccountPayload({ ...base, overdraftEar: '0' }).apr).toBe(0);
            expect(buildManualBankAccountPayload({ ...base, overdraftEar: '100' }).apr).toBe(100);
            expect(buildManualBankAccountPayload({ ...base, overdraftEar: '39.999' }).apr).toBe(40);
        });

        it('rejects an out-of-range or unparseable EAR', () => {
            expect(buildManualBankAccountPayload({ ...base, overdraftEar: '150' }).apr).toBeNull();
            expect(buildManualBankAccountPayload({ ...base, overdraftEar: '-1' }).apr).toBeNull();
            expect(buildManualBankAccountPayload({ ...base, overdraftEar: '' }).apr).toBeNull();
            expect(buildManualBankAccountPayload({ ...base, overdraftEar: 'nope' }).apr).toBeNull();
            expect(buildManualBankAccountPayload(base).apr).toBeNull();
        });
    });

    describe('parseOverdraftEar', () => {
        it('parses dot- and comma-decimal rates', () => {
            expect(parseOverdraftEar('39.9')).toBe(39.9);
            // EU decimal-pad emits a comma — must not read as 399.
            expect(parseOverdraftEar('39,9')).toBe(39.9);
        });

        it('returns null outside 0-100 and for junk', () => {
            expect(parseOverdraftEar('150')).toBeNull();
            expect(parseOverdraftEar('-1')).toBeNull();
            expect(parseOverdraftEar('')).toBeNull();
            expect(parseOverdraftEar('  ')).toBeNull();
            expect(parseOverdraftEar('abc')).toBeNull();
        });
    });
});
