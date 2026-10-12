/**
 * The server-side `checkin_pushed` capture (supabase/functions/atlas-checkin):
 * the keys the previous inline call sent minus `merchant`, plus
 * `source: 'atlas_checkin'`, and a deterministic uuid so a retried capture is
 * the same PostHog event. Built from an allowlist, so merchant text, amounts or
 * a custom category can never reach PostHog through it.
 */
import * as fs from 'fs';
import * as path from 'path';
import { checkinPushedCapture, isoWeekKey } from '../supabase/functions/_shared/checkinAnalytics';
import { deterministicUuid } from '../supabase/functions/_shared/revenueCatAnalytics';

const USER = '11111111-1111-4111-8111-111111111111';
const CHECKIN = '22222222-2222-4222-8222-222222222222';
const base = { userId: USER, checkinId: CHECKIN, weekKey: '2026-W41', cadence: 'biweekly' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('checkinPushedCapture payload', () => {
    test('exactly the old keys minus merchant, plus source', () => {
        const capture = checkinPushedCapture(base);
        expect(capture.event).toBe('checkin_pushed');
        expect(capture.distinct_id).toBe(USER);
        expect(capture.properties).toEqual({ checkin_id: CHECKIN, cadence: 'biweekly', source: 'atlas_checkin' });
    });

    test('no merchant key and no merchant text anywhere, even when a caller passes it', () => {
        const capture = checkinPushedCapture({
            ...base,
            category: 'Tesco Express Leeds birthday',
            // A stray field from a careless caller must not ride along.
            ...({ merchant: 'tesco', merchantLabel: 'Tesco', avgAmount: 15.5, symbol: '£' } as object),
        } as Parameters<typeof checkinPushedCapture>[0]);
        expect(Object.keys(capture.properties)).not.toContain('merchant');
        const text = JSON.stringify(capture).toLowerCase();
        expect(text).not.toContain('tesco');
        expect(text).not.toContain('merchant');
        expect(text).not.toContain('15.5');
        expect(text).not.toContain('£');
        expect(text).not.toContain('birthday');
    });

    test('category is accepted but never sent (the old call never sent it)', () => {
        expect(checkinPushedCapture({ ...base, category: 'Groceries' }).properties).not.toHaveProperty('category');
    });

    test('a missing check-in id or cadence is omitted, never sent as null', () => {
        expect(checkinPushedCapture({ userId: USER, checkinId: null, weekKey: '2026-W41', cadence: null }).properties)
            .toEqual({ source: 'atlas_checkin' });
        expect(checkinPushedCapture({ userId: USER, weekKey: '2026-W41' }).properties).toEqual({ source: 'atlas_checkin' });
    });

    test('every property value is a short code or the uuid join key', () => {
        for (const [key, value] of Object.entries(checkinPushedCapture(base).properties)) {
            expect(typeof value).toBe('string');
            if (key === 'checkin_id') expect(value).toBe(CHECKIN);
            else expect(value).toMatch(/^[a-z_]{1,20}$/);
        }
    });
});

describe('checkinPushedCapture uuid', () => {
    test('a valid v4-shaped uuid from the shared deterministicUuid', () => {
        const { uuid } = checkinPushedCapture(base);
        expect(uuid).toMatch(UUID_RE);
        expect(uuid).toBe(deterministicUuid(`checkin_pushed:${USER}:${CHECKIN}`));
    });

    test('stable for the same input (a retry is the same PostHog event)', () => {
        expect(checkinPushedCapture(base).uuid).toBe(checkinPushedCapture({ ...base }).uuid);
        // Cadence is not part of the key: the same check-in is one event.
        expect(checkinPushedCapture({ ...base, cadence: 'weekly' }).uuid).toBe(checkinPushedCapture(base).uuid);
    });

    test('differs across check-ins and users', () => {
        const other = checkinPushedCapture({ ...base, checkinId: '33333333-3333-4333-8333-333333333333' });
        expect(other.uuid).not.toBe(checkinPushedCapture(base).uuid);
        const otherUser = checkinPushedCapture({ ...base, userId: '44444444-4444-4444-8444-444444444444' });
        expect(otherUser.uuid).not.toBe(checkinPushedCapture(base).uuid);
    });

    test('without a check-in id it is keyed on the week: stable within one, different across weeks', () => {
        const w41 = checkinPushedCapture({ userId: USER, weekKey: '2026-W41' });
        expect(w41.uuid).toBe(checkinPushedCapture({ userId: USER, checkinId: null, weekKey: '2026-W41' }).uuid);
        expect(w41.uuid).toBe(deterministicUuid(`checkin_pushed:${USER}:2026-W41`));
        expect(checkinPushedCapture({ userId: USER, weekKey: '2026-W42' }).uuid).not.toBe(w41.uuid);
        // An empty id is treated as missing, so it cannot collapse every week into one key.
        expect(checkinPushedCapture({ userId: USER, checkinId: '', weekKey: '2026-W42' }).uuid)
            .toBe(checkinPushedCapture({ userId: USER, weekKey: '2026-W42' }).uuid);
    });
});

describe('isoWeekKey', () => {
    test.each([
        ['2026-10-11T19:00:00Z', '2026-W41'], // a Sunday cron run belongs to the week that started Monday 5 Oct
        ['2026-10-12T00:00:00Z', '2026-W42'],
        ['2026-01-01T12:00:00Z', '2026-W01'], // Thursday: week 1 of 2026
        ['2027-01-01T12:00:00Z', '2026-W53'], // Friday: still the last ISO week of 2026
        ['2024-12-30T12:00:00Z', '2025-W01'], // Monday: week 1 of 2025
    ])('%s -> %s', (iso, key) => {
        expect(isoWeekKey(new Date(iso))).toBe(key);
    });
});

describe('atlas-checkin wiring (source scan)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../supabase/functions/atlas-checkin/index.ts'), 'utf8');
    const call = src.slice(src.indexOf('await captureAnalytics('), src.indexOf('} catch { /* analytics is best-effort'));

    test('the push capture goes through the builder and sends no merchant', () => {
        expect(call).toContain('checkinPushedCapture(');
        expect(call).not.toMatch(/merchant/i);
    });

    test('the capture body carries the uuid, and the fetch has a 5 s abort cleared in finally', () => {
        const fn = src.slice(src.indexOf('async function captureAnalytics('), src.indexOf('// ─── Per-user push-token fetch'));
        expect(fn).toContain('uuid: capture.uuid');
        expect(fn).toContain('signal: controller.signal');
        expect(fn).toMatch(/finally\s*\{\s*clearTimeout\(timer\);/);
        expect(src).toContain('const POSTHOG_CAPTURE_TIMEOUT_MS = 5000;');
    });
});
