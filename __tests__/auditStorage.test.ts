/**
 * __tests__/auditStorage.test.ts
 *
 * What the Strategic Audit keeps on the device (lib/auditStorage.ts):
 *   - only real audits are ever read back (a legacy error/upsell card is not one);
 *   - a Pro month cache prunes the other months, the retired v4 keys and the old
 *     6-hour Pro-required marker, and never touches a free audit;
 *   - sign-out wipes every audit, the free audit and the last health score
 *     (C8), from the auth listener that every sign-out path passes through.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    LAST_HEALTH_SCORE_STORAGE_KEY,
    STRATEGIC_AUDIT_PREFIX,
    auditRefreshKey,
    clearStrategicAuditStorage,
    freeAuditKey,
    monthKeyOf,
    proAuditCacheKey,
    readFreeAudit,
    readLastRefreshDay,
    readProAudit,
    writeFreeAudit,
    writeLastRefreshDay,
    writeProAudit,
} from '../lib/auditStorage';

const insight = { id: 'insight_1', icon: 'x', title: 'T', summary: 'S' };
const words = { headline: 'H', insights: [insight] as any };

beforeEach(async () => {
    await AsyncStorage.clear();
});

describe('keys', () => {
    it('are per user, month and currency; the free audit and the refresh day are per user', () => {
        expect(proAuditCacheKey('u1', '2026-09', 'GBP')).toBe('strategic_audit_v5_u1_2026-09_GBP');
        expect(freeAuditKey('u1')).toBe('strategic_audit_free_u1');
        expect(auditRefreshKey('u1')).toBe('strategic_audit_refreshed_u1');
        for (const k of [proAuditCacheKey('u1', '2026-09', 'GBP'), freeAuditKey('u1'), auditRefreshKey('u1')]) {
            expect(k.startsWith(STRATEGIC_AUDIT_PREFIX)).toBe(true);
        }
    });

    it('monthKeyOf is the LOCAL month', () => {
        expect(monthKeyOf(new Date(2026, 0, 31, 23, 59))).toBe('2026-01');
        expect(monthKeyOf(new Date(2026, 11, 1, 0, 0))).toBe('2026-12');
    });
});

describe('reading and writing', () => {
    it('round-trips the words with a save time', async () => {
        await writeProAudit('u1', '2026-09', 'GBP', words, new Date('2026-09-10T09:00:00Z'));
        expect(await readProAudit('u1', '2026-09', 'GBP')).toEqual({ headline: 'H', insights: [insight], savedAt: '2026-09-10T09:00:00.000Z' });
        expect(await readProAudit('u1', '2026-09', 'USD')).toBeNull();
        expect(await readProAudit('u2', '2026-09', 'GBP')).toBeNull();
    });

    it('never stores nothing-to-show', async () => {
        await writeFreeAudit('u1', { headline: 'H', insights: [] });
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
    });

    it('does not read back a legacy error or upsell card as an audit', async () => {
        for (const id of ['error', 'upgrade']) {
            await AsyncStorage.setItem(freeAuditKey('u1'), JSON.stringify({ insights: [{ id, title: 'x', summary: 'y' }] }));
            expect(await readFreeAudit('u1')).toBeNull();
        }
        await AsyncStorage.setItem(freeAuditKey('u1'), 'not json');
        expect(await readFreeAudit('u1')).toBeNull();
    });

    it('the refresh day is a YYYY-MM-DD or nothing', async () => {
        expect(await readLastRefreshDay('u1')).toBeNull();
        await writeLastRefreshDay('u1', '2026-09-29');
        expect(await readLastRefreshDay('u1')).toBe('2026-09-29');
        await AsyncStorage.setItem(auditRefreshKey('u1'), 'yesterday');
        expect(await readLastRefreshDay('u1')).toBeNull();
    });
});

describe('pruning', () => {
    it('a new Pro cache drops this user\'s other months and the retired keys, and keeps everything else', async () => {
        await AsyncStorage.multiSet([
            [proAuditCacheKey('u1', '2026-08', 'GBP'), '{}'],
            [proAuditCacheKey('u1', '2026-09', 'USD'), '{}'],
            [proAuditCacheKey('u2', '2026-08', 'GBP'), '{}'],
            ['strategic_audit_v4_2026-38_GBP_abc_3', '{}'],
            ['strategic_audit_pro_required_u1', '{}'],
            [freeAuditKey('u1'), JSON.stringify({ insights: [insight] })],
            [auditRefreshKey('u1'), '2026-09-01'],
            ['unrelated', 'x'],
        ]);
        await writeProAudit('u1', '2026-09', 'GBP', words);
        const keys = (await AsyncStorage.getAllKeys()).slice().sort();
        expect(keys).toEqual([
            proAuditCacheKey('u1', '2026-09', 'GBP'),
            proAuditCacheKey('u2', '2026-08', 'GBP'),
            auditRefreshKey('u1'),
            freeAuditKey('u1'),
            'unrelated',
        ].sort());
    });
});

describe('sign-out', () => {
    it('clears every audit key, the free audit, the refresh day and the last health score, and nothing else', async () => {
        await AsyncStorage.multiSet([
            [proAuditCacheKey('u1', '2026-09', 'GBP'), '{}'],
            [freeAuditKey('u1'), '{}'],
            [freeAuditKey('u2'), '{}'],
            [auditRefreshKey('u1'), '2026-09-29'],
            [LAST_HEALTH_SCORE_STORAGE_KEY, '62'],
            ['@stashai:other', 'keep'],
        ]);
        await clearStrategicAuditStorage();
        expect(await AsyncStorage.getAllKeys()).toEqual(['@stashai:other']);
    });

    it('never throws when storage fails', async () => {
        // AsyncStorage's jest mock is already a jest.fn: queue a one-shot rejection on it. (jest.spyOn +
        // mockRestore on an existing mock RESETS it, leaving getAllKeys returning undefined for every
        // test that runs after this one, so the file passed only in its written order.)
        const getAllKeys = AsyncStorage.getAllKeys as unknown as jest.Mock;
        getAllKeys.mockRejectedValueOnce(new Error('disk'));
        await expect(clearStrategicAuditStorage()).resolves.toBeUndefined();
        // the one-shot was consumed by that call, so nothing leaks into the next test
        expect(await AsyncStorage.getAllKeys()).toEqual([]);
    });

    it('the auth listener calls it on SIGNED_OUT (every sign-out path passes through there)', () => {
        const auth = readFileSync(join(__dirname, '..', 'context', 'AuthContext.tsx'), 'utf8');
        const block = auth.slice(auth.indexOf("if (_event === 'SIGNED_OUT')"));
        expect(block.slice(0, 2500)).toContain('clearStrategicAuditStorage()');
        expect(auth).toContain("from '../lib/auditStorage'");
    });

    it('the last-health-score key is the one notificationService and widgetSnapshot read', () => {
        const notif = readFileSync(join(__dirname, '..', 'lib', 'notificationService.ts'), 'utf8');
        const m = notif.match(/LAST_HEALTH_SCORE_KEY = '([^']+)'/);
        expect(m).not.toBeNull();
        expect(LAST_HEALTH_SCORE_STORAGE_KEY).toBe(m![1]);
    });
});
