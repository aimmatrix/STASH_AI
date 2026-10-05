/**
 * apply_transaction_to_account / add_income_to_account take p_amount_minor in
 * the ACCOUNT's own minor units. Every caller hardcoded x100, so a 1.234 OMR
 * spend on an OMR account debited 123 baisa (0.123 OMR): 10x too little.
 * toAccountMinor scales by the account's currency (OMR x1000) and keeps the
 * old x100 for every other currency, and for an unknown one.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { SUPPORTED_CURRENCIES, toAccountMinor } from '../constants/Currencies';
import { accountDeltaRpcForSignedDelta } from '../lib/transactionEdit';

// transactionEdit imports these; mocked so no native module loads under jest.
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn() }));

describe('toAccountMinor', () => {
    it('scales an OMR account by 1000 baisa per rial', () => {
        expect(toAccountMinor(1.234, 'OMR')).toBe(1234);
        expect(toAccountMinor(12.5, 'OMR')).toBe(12500);
        expect(toAccountMinor(0.001, 'OMR')).toBe(1);
    });

    it('stays x100 for every 2-decimal supported currency, identical to the old Math.round(x * 100)', () => {
        const amounts = [0.01, 0.07, 1, 4.5, 12.5, 19.99, 1.005, 1234.56, 99999.99];
        const twoDecimal = Object.keys(SUPPORTED_CURRENCIES).filter((code) => code !== 'OMR');
        expect(twoDecimal.length).toBeGreaterThan(5);
        for (const code of twoDecimal) {
            for (const amount of amounts) {
                expect(toAccountMinor(amount, code)).toBe(Math.round(amount * 100));
            }
        }
    });

    it('falls back to x100 when the account currency is unknown, blank or missing', () => {
        for (const unknown of [null, undefined, '', '   ', 'XYZ']) {
            expect(toAccountMinor(1.234, unknown)).toBe(123);
            expect(toAccountMinor(12.5, unknown)).toBe(1250);
        }
    });

    it('matches the currency case-insensitively and ignores padding', () => {
        expect(toAccountMinor(1.234, 'omr')).toBe(1234);
        expect(toAccountMinor(1.234, ' OMR ')).toBe(1234);
    });

    it('leaves sign handling to the caller (the RPCs reject non-positive amounts)', () => {
        expect(toAccountMinor(-1.234, 'OMR')).toBe(-1234);
    });
});

describe('accountDeltaRpcForSignedDelta with the account currency', () => {
    it('debits an OMR account by the delta in baisa', () => {
        expect(accountDeltaRpcForSignedDelta(-1.234, 'OMR'))
            .toEqual({ rpc: 'apply_transaction_to_account', amountMinor: 1234 });
    });

    it('credits an OMR account back by the delta in baisa', () => {
        expect(accountDeltaRpcForSignedDelta(1.234, 'OMR'))
            .toEqual({ rpc: 'add_income_to_account', amountMinor: 1234 });
    });

    it('is unchanged without a currency (rows whose account could not say)', () => {
        expect(accountDeltaRpcForSignedDelta(-1.234))
            .toEqual({ rpc: 'apply_transaction_to_account', amountMinor: 123 });
        expect(accountDeltaRpcForSignedDelta(-12.5, 'GBP'))
            .toEqual({ rpc: 'apply_transaction_to_account', amountMinor: 1250 });
    });

    it('still returns nothing for a delta smaller than one minor unit', () => {
        expect(accountDeltaRpcForSignedDelta(0.0004, 'OMR')).toBeNull();
        expect(accountDeltaRpcForSignedDelta(0.004, 'GBP')).toBeNull();
    });
});

// A sixth caller must not bring the hardcoded scale back. Every file that sends
// p_amount_minor has to build it with toAccountMinor, not a literal x100.
describe('no hardcoded x100 feeding a balance RPC', () => {
    const ROOT = join(__dirname, '..');

    function sourceFiles(dir: string): string[] {
        return readdirSync(dir).flatMap((name) => {
            const path = join(dir, name);
            if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
            return /\.tsx?$/.test(name) ? [path] : [];
        });
    }

    const callers = ['app', 'components', 'hooks', 'lib', 'context']
        .flatMap((dir) => sourceFiles(join(ROOT, dir)))
        .map((path) => ({ file: relative(ROOT, path), text: readFileSync(path, 'utf8') }))
        .filter(({ text }) => text.includes('p_amount_minor'));

    it('finds the RPC callers (the scan is not silently empty)', () => {
        expect(callers.map((c) => c.file).sort()).toEqual([
            'components/AddCashModal.tsx',
            'components/QuickExpenseModal.tsx',
            'lib/offlineQueue.ts',
            'lib/scanTransactions.ts',
            'lib/transactionEdit.ts',
        ]);
    });

    it('builds every p_amount_minor with toAccountMinor, never "* 100"', () => {
        const offenders = callers.flatMap(({ file, text }) => text.split('\n')
            .map((line, i) => ({ file, line: i + 1, code: line.trim() }))
            // A minor-unit line scaled by a literal 100 (ignoring comments).
            .filter(({ code }) => !code.startsWith('//') && !code.startsWith('*'))
            .filter(({ code }) => /minor/i.test(code) && /\*\s*100\b/.test(code))
            .map(({ file: f, line, code }) => `${f}:${line}: ${code}`));
        expect(offenders).toEqual([]);

        const withoutHelper = callers.filter(({ text }) => !/toAccountMinor\(/.test(text)).map((c) => c.file);
        expect(withoutHelper).toEqual([]);
    });
});
