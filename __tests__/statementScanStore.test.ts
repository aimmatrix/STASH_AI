/**
 * __tests__/statementScanStore.test.ts
 *
 * The last finished Money Scan is kept on the device so leaving the screen does
 * not lose it. Every storage call is best-effort; anything unusable is deleted.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    LAST_SCAN_MAX_AGE_MS,
    LAST_SCAN_SCHEMA_VERSION,
    clearAllStatementScanData,
    clearLastScan,
    countedScansKey,
    lastScanKey,
    loadLastScan,
    markLastScanSeen,
    newScanId,
    parseSavedScan,
    recordSeenScan,
    saveLastScan,
} from '../lib/statementScanStore';

const NOW = new Date('2026-10-05T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const DATA = { analysis: { subscriptions: [], months_covered: 2 }, reconciliation: { ok: null } };
const PROFILE = { monthly_income: 2000, income_sources: [], living_situation: null };

beforeEach(async () => { await AsyncStorage.clear(); });

describe('save -> restore', () => {
    it('round-trips the response, the profile snapshot and the seen flag', async () => {
        expect(await saveLastScan('u1', { data: DATA, profile: PROFILE, currencyCode: 'GBP', seen: true, scanId: 'scan-1' }, NOW)).toBe(true);
        const saved = await loadLastScan('u1', NOW);
        expect(saved).toEqual({
            v: LAST_SCAN_SCHEMA_VERSION,
            scanId: 'scan-1',
            savedAt: NOW.toISOString(),
            seen: true,
            currencyCode: 'GBP',
            profile: PROFILE,
            data: DATA,
        });
    });

    it('is keyed per user', async () => {
        await saveLastScan('u1', { data: DATA, profile: null, currencyCode: 'GBP', seen: true }, NOW);
        expect(await loadLastScan('u2', NOW)).toBeNull();
        expect(lastScanKey('u1')).toBe('@stashai:last_statement_scan:u1');
    });

    it('an unseen save (the screen was left) comes back unseen, with no profile snapshot', async () => {
        await saveLastScan('u1', { data: DATA, profile: null, currencyCode: 'GBP', seen: false }, NOW);
        const saved = await loadLastScan('u1', NOW);
        expect(saved?.seen).toBe(false);
        expect(saved?.profile).toBeNull();
    });

    it('a second scan replaces the first', async () => {
        await saveLastScan('u1', { data: { analysis: { n: 1 } }, profile: null, currencyCode: 'GBP', seen: true }, NOW);
        await saveLastScan('u1', { data: { analysis: { n: 2 } }, profile: null, currencyCode: 'GBP', seen: true }, NOW);
        expect((await loadLastScan('u1', NOW))?.data.analysis.n).toBe(2);
    });
});

describe('what is not restored (and is deleted)', () => {
    const write = (value: unknown) => AsyncStorage.setItem(lastScanKey('u1'), typeof value === 'string' ? value : JSON.stringify(value));
    const entry = (over: Record<string, unknown> = {}) => ({
        v: LAST_SCAN_SCHEMA_VERSION, savedAt: NOW.toISOString(), seen: true, currencyCode: 'GBP', profile: null, data: DATA, ...over,
    });

    it('older than 30 days', async () => {
        await write(entry({ savedAt: new Date(NOW.getTime() - LAST_SCAN_MAX_AGE_MS - 1000).toISOString() }));
        expect(await loadLastScan('u1', NOW)).toBeNull();
        expect(await AsyncStorage.getItem(lastScanKey('u1'))).toBeNull();
    });

    it('29 days old is still restored', async () => {
        await write(entry({ savedAt: new Date(NOW.getTime() - 29 * DAY).toISOString() }));
        expect(await loadLastScan('u1', NOW)).not.toBeNull();
    });

    it('corrupt JSON', async () => {
        await write('{not json');
        expect(await loadLastScan('u1', NOW)).toBeNull();
        expect(await AsyncStorage.getItem(lastScanKey('u1'))).toBeNull();
    });

    it.each([
        ['not an object', '"hello"'],
        ['an array', '[]'],
        ['wrong schema version', entry({ v: 99 })],
        ['no savedAt', entry({ savedAt: undefined })],
        ['unreadable date', entry({ savedAt: 'yesterday-ish' })],
        ['a date from the future', entry({ savedAt: new Date(NOW.getTime() + 5 * DAY).toISOString() })],
        ['no currency', entry({ currencyCode: '' })],
        ['no analysis', entry({ data: {} })],
        ['analysis not an object', entry({ data: { analysis: 'x' } })],
    ])('%s', async (_name, value) => {
        await write(value as any);
        expect(await loadLastScan('u1', NOW)).toBeNull();
        expect(await AsyncStorage.getItem(lastScanKey('u1'))).toBeNull();
    });

    it('nothing stored is just null', async () => {
        expect(await loadLastScan('u1', NOW)).toBeNull();
        expect(parseSavedScan(null)).toBeNull();
        expect(parseSavedScan(undefined)).toBeNull();
    });
});

describe('clear', () => {
    it('removes the saved scan (used when the budget is applied or a new scan is started)', async () => {
        await saveLastScan('u1', { data: DATA, profile: null, currencyCode: 'GBP', seen: true }, NOW);
        await clearLastScan('u1');
        expect(await loadLastScan('u1', NOW)).toBeNull();
    });
});

describe('seen bookkeeping', () => {
    it('markLastScanSeen flips the flag and keeps when the scan ran', async () => {
        await saveLastScan('u1', { data: DATA, profile: null, currencyCode: 'GBP', seen: false }, NOW);
        await markLastScanSeen('u1', new Date(NOW.getTime() + DAY));
        const saved = await loadLastScan('u1', new Date(NOW.getTime() + DAY));
        expect(saved?.seen).toBe(true);
        expect(saved?.savedAt).toBe(NOW.toISOString());
    });

    const keys = (scanId: string, score: number | null = 61) => ({
        scanId, countedKey: 'counted', scanCountKey: 'count', firstScoreKey: 'first', score,
    });

    it('recordSeenScan bumps the counter and seeds the baseline once per scan', async () => {
        expect(await recordSeenScan(keys('a', 61))).toBe(true);
        expect(await AsyncStorage.getItem('count')).toBe('1');
        expect(await AsyncStorage.getItem('first')).toBe('61');
        expect(await recordSeenScan(keys('b', 70))).toBe(true);
        expect(await AsyncStorage.getItem('count')).toBe('2');
        expect(await AsyncStorage.getItem('first')).toBe('61');
    });

    it('counting the same scan twice is impossible', async () => {
        await recordSeenScan(keys('a'));
        expect(await recordSeenScan(keys('a'))).toBe(false);
        expect(await AsyncStorage.getItem('count')).toBe('1');
    });

    it('if the counted marker cannot be written, the counter is NOT bumped (undercount beats double count)', async () => {
        jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
        expect(await recordSeenScan(keys('a'))).toBe(false);
        expect(await AsyncStorage.getItem('count')).toBeNull();
        expect(await AsyncStorage.getItem('first')).toBeNull();
    });

    it('keeps only the last 20 counted ids', async () => {
        for (let n = 0; n < 25; n += 1) await recordSeenScan(keys(`id-${n}`));
        const ids = JSON.parse((await AsyncStorage.getItem('counted'))!);
        expect(ids).toHaveLength(20);
        expect(ids[0]).toBe('id-5');
        expect(ids[19]).toBe('id-24');
    });

    it('recordSeenScan writes no baseline without a score, and nothing without keys', async () => {
        await recordSeenScan({ scanId: 'a', countedKey: 'counted', scanCountKey: null, firstScoreKey: 'first', score: null });
        await recordSeenScan({ scanId: 'b', countedKey: null, scanCountKey: null, firstScoreKey: null, score: 50 });
        expect(await AsyncStorage.getItem('first')).toBeNull();
    });

    it('a save mints an id when none is given, and an old entry without one gets a stable id', async () => {
        await saveLastScan('u1', { data: DATA, profile: null, currencyCode: 'GBP', seen: false }, NOW);
        const a = await loadLastScan('u1', NOW);
        expect(a?.scanId).toBeTruthy();
        expect(newScanId()).not.toBe(newScanId());
        expect(countedScansKey('u1')).toBe('@stashai:statement_scans_counted:u1');

        await AsyncStorage.setItem(lastScanKey('u1'), JSON.stringify({
            v: LAST_SCAN_SCHEMA_VERSION, savedAt: NOW.toISOString(), seen: false,
            currencyCode: 'GBP', profile: null, data: DATA,
        }));
        const first = await loadLastScan('u1', NOW);
        const second = await loadLastScan('u1', NOW);
        expect(first?.scanId).toBe(`legacy-${NOW.toISOString()}`);
        expect(second?.scanId).toBe(first?.scanId);
    });
});

describe('storage failures never throw', () => {
    afterEach(() => jest.restoreAllMocks());

    it('save returns false when the write fails', async () => {
        jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
        expect(await saveLastScan('u1', { data: DATA, profile: null, currencyCode: 'GBP', seen: true }, NOW)).toBe(false);
    });

    it('load returns null when the read fails', async () => {
        jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('boom'));
        expect(await loadLastScan('u1', NOW)).toBeNull();
    });

    it('clear and markSeen swallow failures', async () => {
        jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValueOnce(new Error('boom'));
        await expect(clearLastScan('u1')).resolves.toBeUndefined();
        jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('boom'));
        await expect(markLastScanSeen('u1', NOW)).resolves.toBeUndefined();
    });
});

describe('a very large response', () => {
    it('drops the itemised lines (the bulk) rather than failing to read back on Android', async () => {
        const lines = Array.from({ length: 12000 }, (_, i) => ({
            date: '2026-09-01', merchant: `Merchant number ${i} with a long name`, amount: 12.34, type: 'expense', category: 'Food',
            note: 'x'.repeat(100),
        }));
        const data = { analysis: { subscriptions: [], months_covered: 3, itemized_transactions: lines } };
        expect(await saveLastScan('u1', { data, profile: null, currencyCode: 'GBP', seen: true }, NOW)).toBe(true);
        const saved = await loadLastScan('u1', NOW);
        expect(saved?.data.analysis.months_covered).toBe(3);
        expect(saved?.data.analysis.itemized_transactions).toBeUndefined();
    });
});

describe('clearAllStatementScanData (sign-out cleanup)', () => {
    it('removes every account\'s saved scan and counted ids, and nothing else', async () => {
        await saveLastScan('u1', { data: DATA, profile: null, currencyCode: 'GBP', seen: true }, NOW);
        await saveLastScan('u2', { data: DATA, profile: null, currencyCode: 'GBP', seen: true }, NOW);
        await recordSeenScan({ scanId: 'scan-1', countedKey: countedScansKey('u1'), scanCountKey: null, firstScoreKey: null, score: 55 });
        await AsyncStorage.setItem(countedScansKey('u2'), '["x"]');
        await AsyncStorage.setItem('@stashai:first_statement_score', '61');
        await AsyncStorage.setItem('@stashai:statement_scans', '3');

        await clearAllStatementScanData();

        expect(await AsyncStorage.getItem(lastScanKey('u1'))).toBeNull();
        expect(await AsyncStorage.getItem(lastScanKey('u2'))).toBeNull();
        expect(await AsyncStorage.getItem(countedScansKey('u1'))).toBeNull();
        expect(await AsyncStorage.getItem(countedScansKey('u2'))).toBeNull();
        expect(await AsyncStorage.getItem('@stashai:first_statement_score')).toBe('61');
        expect(await AsyncStorage.getItem('@stashai:statement_scans')).toBe('3');
    });

    it('never throws when storage fails', async () => {
        const spy = jest.spyOn(AsyncStorage, 'getAllKeys').mockRejectedValueOnce(new Error('disk'));
        await expect(clearAllStatementScanData()).resolves.toBeUndefined();
        spy.mockRestore();
    });
});
