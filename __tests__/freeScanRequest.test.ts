/**
 * supabase/functions/_shared/freeScanRequest.ts: request-id validation, the
 * payload hash that makes a replay safe, the outcome -> HTTP mapping and the
 * free_scan report the proxy adds to a free user's 200.
 */
import { webcrypto } from 'crypto';
import {
    buildFreeScanReport,
    hashScanImages,
    parseScanRequestId,
    scanOutcomeToHttp,
} from '../supabase/functions/_shared/freeScanRequest';

beforeAll(() => {
    if (!(globalThis as { crypto?: { subtle?: unknown } }).crypto?.subtle) {
        Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
    }
});

const part = (mimeType: string, data: string) => ({ inlineData: { mimeType, data } });

describe('parseScanRequestId', () => {
    const ID = '3f2b8c1e-5a4d-4e7b-9c10-0a1b2c3d4e5f';
    it('accepts a uuid string and lowercases it', () => {
        expect(parseScanRequestId({ scan_request_id: ID })).toBe(ID);
        expect(parseScanRequestId({ scan_request_id: ` ${ID.toUpperCase()} ` })).toBe(ID);
    });
    it('returns null (legacy path) for anything else', () => {
        for (const bad of [undefined, null, 5, '', 'abc', ID + 'x', {}, [ID], '3f2b8c1e5a4d4e7b9c100a1b2c3d4e5f']) {
            expect(parseScanRequestId({ scan_request_id: bad })).toBeNull();
        }
        for (const bad of [null, undefined, 'x', [], 7]) expect(parseScanRequestId(bad)).toBeNull();
        expect(parseScanRequestId({})).toBeNull();
    });
});

describe('hashScanImages', () => {
    it('is a stable sha256 hex', async () => {
        const h = await hashScanImages([part('image/png', 'AAAA')]);
        expect(h).toMatch(/^[0-9a-f]{64}$/);
        expect(await hashScanImages([part('image/png', 'AAAA')])).toBe(h);
    });
    it('changes with data, mime, order and count', async () => {
        const a = part('image/png', 'AAAA');
        const b = part('image/png', 'BBBB');
        const base = await hashScanImages([a, b]);
        expect(await hashScanImages([b, a])).not.toBe(base);
        expect(await hashScanImages([a])).not.toBe(base);
        expect(await hashScanImages([part('image/jpeg', 'AAAA'), b])).not.toBe(base);
        expect(await hashScanImages([a, part('image/png', 'BBBC')])).not.toBe(base);
    });
    it('cannot be confused across an image boundary', async () => {
        expect(await hashScanImages([part('image/png', 'AB'), part('image/png', 'CD')]))
            .not.toBe(await hashScanImages([part('image/png', 'ABCD')]));
    });
});

describe('scanOutcomeToHttp', () => {
    it('lets charged and replay through', () => {
        expect(scanOutcomeToHttp('charged')).toEqual({ kind: 'charged' });
        expect(scanOutcomeToHttp('replay')).toEqual({ kind: 'replay' });
    });
    it('maps exhausted and denied to the paywall 402', () => {
        for (const o of ['exhausted', 'denied']) {
            expect(scanOutcomeToHttp(o)).toEqual({ kind: 'reject', status: 402, body: { error: 'free_scan_used', code: 'pro_required' } });
        }
    });
    it('maps pending and conflict to 409s that are not paywalls', () => {
        expect(scanOutcomeToHttp('pending')).toEqual({ kind: 'reject', status: 409, body: { error: 'free_scan_pending', code: 'scan_in_progress' } });
        expect(scanOutcomeToHttp('conflict')).toEqual({ kind: 'reject', status: 409, body: { error: 'scan_request_conflict' } });
    });
    it('maps expired (same images, past the replay window) to its own 409, never the conflict that re-mints', () => {
        expect(scanOutcomeToHttp('expired')).toEqual({ kind: 'reject', status: 409, body: { error: 'scan_request_expired' } });
    });
    it('fails closed (503) on an unknown or missing outcome', () => {
        for (const o of [undefined, null, '', 'weird', 5]) {
            expect(scanOutcomeToHttp(o)).toEqual({ kind: 'reject', status: 503, body: { error: 'quota_check_unavailable' } });
        }
    });
});

describe('buildFreeScanReport', () => {
    it('is cap - used', () => {
        expect(buildFreeScanReport({ used_count: 1, cap_count: 3 }, false, false)).toEqual({ remaining: 2, cap: 3, replay: false });
        expect(buildFreeScanReport({ used_count: 3, cap_count: 3 }, false, true)).toEqual({ remaining: 0, cap: 3, replay: true });
    });
    it('adds the slot back when this request refunded it', () => {
        expect(buildFreeScanReport({ used_count: 3, cap_count: 3 }, true, false).remaining).toBe(1);
        expect(buildFreeScanReport({ used_count: 1, cap_count: 3 }, true, false).remaining).toBe(3);
    });
    it('never goes negative or above the cap, and tolerates junk', () => {
        expect(buildFreeScanReport({ used_count: 9, cap_count: 3 }, false, false).remaining).toBe(0);
        expect(buildFreeScanReport({ used_count: 0, cap_count: 3 }, true, false).remaining).toBe(3);
        expect(buildFreeScanReport({}, false, false)).toEqual({ remaining: 0, cap: 0, replay: false });
        expect(buildFreeScanReport({ used_count: 'x', cap_count: null }, true, false)).toEqual({ remaining: 0, cap: 0, replay: false });
    });
});
