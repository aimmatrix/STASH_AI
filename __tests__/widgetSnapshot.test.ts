import fs from 'fs';
import path from 'path';

// loggingStreak transitively pulls lib/analytics → posthog → native modules;
// mock the nearest lib (repo jest convention).
jest.mock('../lib/loggingStreak', () => ({
    getLoggingStreak: jest.fn(async () => 6),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';

import { buildWidgetSnapshot, pickNextBill } from '../lib/widgetSnapshot';

// Deterministic "now": Monday 2026-06-22, noon local.
const NOW = new Date(2026, 5, 22, 12, 0, 0);

const baseInputs = {
    userId: 'user-1',
    safeToSpend: 38.2,
    dailyAllowance: 45,
    currencyCode: 'GBP',
};

describe('pickNextBill', () => {
    it('picks the soonest active upcoming bill and labels today/tomorrow/weekday', () => {
        const subs = [
            { merchant: 'Netflix', amount: 9.99, next_billing_date: '2026-06-24T00:00:00.000Z' }, // Wed
            { merchant: 'Spotify', amount: 5.99, next_billing_date: '2026-06-23T00:00:00.000Z' }, // tomorrow
            { merchant: 'Old', amount: 4, next_billing_date: '2026-06-20T00:00:00.000Z' },        // past — skipped
            { merchant: 'Off', amount: 4, next_billing_date: '2026-06-23T00:00:00.000Z', is_active: false },
        ];
        const bill = pickNextBill(subs, 'GBP', NOW)!;
        expect(bill.line).toContain('Spotify');
        expect(bill.line).toContain('5.99');
        expect(bill.when).toBe('Tomorrow');
    });

    it('reads the STORED calendar day, not the timezone-shifted instant', () => {
        // 2026-06-23T23:30Z stored — in a +offset zone that instant is already
        // the 24th locally; the bill still names the 23rd (repo gotcha).
        const bill = pickNextBill(
            [{ merchant: 'Gym', amount: 20, next_billing_date: '2026-06-23T23:30:00.000Z' }],
            'GBP', NOW,
        )!;
        expect(bill.when).toBe('Tomorrow');
    });

    it('returns null with nothing tracked, inactive-only, or zero amounts', () => {
        expect(pickNextBill(undefined, 'GBP', NOW)).toBeNull();
        expect(pickNextBill([], 'GBP', NOW)).toBeNull();
        expect(pickNextBill([{ merchant: 'X', amount: 0, next_billing_date: '2026-06-23' }], 'GBP', NOW)).toBeNull();
    });
});

describe('buildWidgetSnapshot', () => {
    beforeEach(() => AsyncStorage.clear());

    it('formats display-ready strings and a clamped ring fraction', async () => {
        const snap = await buildWidgetSnapshot(baseInputs, NOW);
        expect(snap.safeRemaining).toBe('£38.20');
        expect(String(snap.safeSubline)).toContain('£45.00');
        expect(snap.ringFraction).toBeCloseTo(38.2 / 45, 4);
        expect(snap.updatedAt).toBe(Math.round(NOW.getTime() / 1000));
    });

    it('spent-out day with a projection uses the From-tomorrow subline (hero parity)', async () => {
        const snap = await buildWidgetSnapshot({
            ...baseInputs, safeToSpend: 0, projectedTomorrowAllowance: 39.5,
        }, NOW);
        expect(snap.ringFraction).toBe(0);
        expect(snap.safeRemaining).toBe('£0.00');
        expect(String(snap.safeSubline)).toContain('From tomorrow');
        expect(String(snap.safeSubline)).toContain('£39.50');
    });

    it('scoreValue is -1 when no health score has been persisted, real when it has', async () => {
        const before = await buildWidgetSnapshot(baseInputs, NOW);
        expect(before.scoreValue).toBe(-1);
        await AsyncStorage.setItem('@stashai:last_health_score', '72');
        const after = await buildWidgetSnapshot(baseInputs, NOW);
        expect(after.scoreValue).toBe(72);
    });

    it('never emits a negative remaining figure', async () => {
        const snap = await buildWidgetSnapshot({ ...baseInputs, safeToSpend: -12 }, NOW);
        expect(snap.safeRemaining).toBe('£0.00');
        expect(snap.ringFraction).toBe(0);
    });
});

describe('key sync with notificationService', () => {
    it('widgetSnapshot mirrors LAST_HEALTH_SCORE_KEY exactly', () => {
        // The literal is redeclared to avoid dragging the notification stack
        // into every widgetSnapshot consumer — this assertion is the tether.
        const notif = fs.readFileSync(path.join(__dirname, '..', 'lib', 'notificationService.ts'), 'utf8');
        const widget = fs.readFileSync(path.join(__dirname, '..', 'lib', 'widgetSnapshot.ts'), 'utf8');
        const m = notif.match(/LAST_HEALTH_SCORE_KEY = '([^']+)'/);
        expect(m).not.toBeNull();
        expect(widget).toContain(`'${m![1]}'`);
    });

    it('the Swift widget reads the same App Group and snapshot key JS writes', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        const widget = fs.readFileSync(path.join(__dirname, '..', 'lib', 'widgetSnapshot.ts'), 'utf8');
        for (const literal of ['group.com.ammadd04.stashai', 'widget_snapshot_v1', 'StashWidget']) {
            expect(swift).toContain(literal);
            expect(widget).toContain(literal);
        }
    });
});
