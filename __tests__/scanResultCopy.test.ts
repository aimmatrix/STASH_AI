/**
 * Result-screen copy for the screenshot scanner. Before this helper the screen
 * said "Account balances updated." even when NOTHING was inserted (the
 * 2026-09-12 incident screenshot), and never said why rows failed.
 */
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (t: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), t),
}));

import { scanResultCopy } from '../lib/scanResultCopy';

const base = { inserted: 0, queued: 0, rejected: 0, failed: 0, walletDelta: 0, lastError: null };

describe('scanResultCopy', () => {
    it('never claims balances updated when nothing was inserted', () => {
        expect(scanResultCopy(base, '£')).toBe('Nothing new to add.');
        expect(scanResultCopy({ ...base, rejected: 3, lastError: 'the server did not accept the row format' }, '£'))
            .not.toContain('Account balances updated.');
    });

    it('explains a server rejection with the reason and that rows are kept locally', () => {
        expect(scanResultCopy({ ...base, rejected: 10, lastError: 'the server did not accept the row format' }, '£'))
            .toBe('10 rows were rejected by the server and are kept on this device.\nReason: the server did not accept the row format');
        expect(scanResultCopy({ ...base, rejected: 1, lastError: null }, '£'))
            .toBe('1 row was rejected by the server and is kept on this device.');
    });

    it('keeps queued (will sync) and rejected (will not) counts separate', () => {
        expect(scanResultCopy({ ...base, queued: 5, rejected: 1, lastError: 'permission denied' }, '£'))
            .toBe('5 rows are saved on this device and will sync when you’re back online.\n1 row was rejected by the server and is kept on this device.\nReason: permission denied');
    });

    it('promises a sync for transient/offline queued rows', () => {
        expect(scanResultCopy({ ...base, queued: 1 }, '£'))
            .toBe('1 row is saved on this device and will sync when you’re back online.');
        expect(scanResultCopy({ ...base, queued: 4 }, '£'))
            .toBe('4 rows are saved on this device and will sync when you’re back online.');
    });

    it('reports wallet movement for inserted rows, then any queued rows', () => {
        expect(scanResultCopy({ ...base, inserted: 2, walletDelta: 30 }, '£')).toBe('£30.00 deducted from your wallet balance.');
        expect(scanResultCopy({ ...base, inserted: 1, walletDelta: -250 }, '£')).toBe('£250.00 added to your wallet balance.');
        expect(scanResultCopy({ ...base, inserted: 1, walletDelta: 0 }, '£')).toBe('Account balances updated.');
        expect(scanResultCopy({ ...base, inserted: 1, walletDelta: 5, queued: 1 }, '£'))
            .toBe('£5.00 deducted from your wallet balance.\n1 row is saved on this device and will sync when you’re back online.');
    });

    it('reports rows that could not even be stored', () => {
        expect(scanResultCopy({ ...base, failed: 2 }, '£')).toBe('2 rows couldn’t be saved — re-scan or add them manually.');
    });
});
