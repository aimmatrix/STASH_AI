import fs from 'fs';
import path from 'path';

// loggingStreak transitively pulls lib/analytics → posthog → native modules;
// mock the nearest lib (repo jest convention).
jest.mock('../lib/loggingStreak', () => ({
    getLoggingStreak: jest.fn(async () => 6),
}));

// Capturing mock (overrides the automatic no-op __mocks__ one) so the
// ENCODING contract is asserted, not just key names — the widget once shipped
// dark because setObject stores JSON Data while Swift read dictionary(forKey:).
const setCalls: { key: string; value: unknown }[] = [];
const reloadCalls: string[] = [];
jest.mock('@bacons/apple-targets', () => ({
    ExtensionStorage: class {
        set(key: string, value: unknown) { setCalls.push({ key, value }); }
        remove() {}
        static reloadWidget(name: string) { reloadCalls.push(name); }
        static reloadControls() {}
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';

import { stripIsolates } from '../lib/currencyBidi';
import { buildWidgetSnapshot, pickNextBill, writeWidgetSnapshot, clearWidgetSnapshot, refreshWidgetSnapshot } from '../lib/widgetSnapshot';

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
        expect(bill.merchant).toContain('Spotify');
        expect(bill.amount).toContain('5.99');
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

    it('floors the Lock Screen compact figure — never rounds it up', async () => {
        // formatMoneyWhole's contract forbids dropping pence on a real
        // balance because it misstates the figure; flooring can only
        // understate spendable money, which is the safe direction.
        const snap = await buildWidgetSnapshot({ ...baseInputs, safeToSpend: 26.71 }, NOW);
        expect(snap.safeRemainingCompact).toBe('£26');   // not £27
        expect(snap.safeRemaining).toBe('£26.71');       // full figure unchanged

        const nearly = await buildWidgetSnapshot({ ...baseInputs, safeToSpend: 42.99 }, NOW);
        expect(nearly.safeRemainingCompact).toBe('£42'); // not £43
    });

    it('masks the compact figure too when balances are hidden', async () => {
        await AsyncStorage.setItem('balance_hidden', 'true');
        const snap = await buildWidgetSnapshot(baseInputs, NOW);
        expect(snap.safeRemainingCompact).toBe('••');
    });

    it('never emits a negative remaining figure', async () => {
        const snap = await buildWidgetSnapshot({ ...baseInputs, safeToSpend: -12 }, NOW);
        expect(snap.safeRemaining).toBe('£0.00');
        expect(snap.ringFraction).toBe(0);
    });
});

describe('writeWidgetSnapshot — encoding contract + content debounce', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
        setCalls.length = 0;
        reloadCalls.length = 0;
        clearWidgetSnapshot(); // resets module debounce state between tests
        setCalls.length = 0;   // drop the remove-side effects
        reloadCalls.length = 0;
    });

    it('writes ONE JSON STRING (never an object) and reloads the widget', async () => {
        await writeWidgetSnapshot(baseInputs);
        expect(setCalls).toHaveLength(1);
        expect(typeof setCalls[0].value).toBe('string'); // object → setObject → JSON Data → Swift reads nil
        const parsed = JSON.parse(setCalls[0].value as string);
        expect(parsed.safeRemaining).toBe('£38.20');
        expect(parsed.updatedAt).toBeGreaterThan(0);
        expect(reloadCalls).toEqual(['StashWidget']);
    });

    it('skips identical content but writes immediately when a figure changes', async () => {
        await writeWidgetSnapshot(baseInputs);
        await writeWidgetSnapshot(baseInputs); // same content, seconds apart
        expect(setCalls).toHaveLength(1);
        await writeWidgetSnapshot({ ...baseInputs, safeToSpend: 20 }); // user logged an expense
        expect(setCalls).toHaveLength(2);
        expect(JSON.parse(setCalls[1].value as string).safeRemaining).toBe('£20.00');
    });

    it('masks every money field when the app-side balance-hidden toggle is on', async () => {
        await AsyncStorage.setItem('balance_hidden', 'true');
        const snap = await buildWidgetSnapshot({
            ...baseInputs,
            subscriptions: [{ merchant: 'Netflix', amount: 9.99, next_billing_date: '2026-06-24' }],
        }, NOW);
        expect(snap.safeRemaining).toBe('••••');
        expect(snap.safeSubline).toBe('');
        expect(snap.nextBillMerchant).toBe('••••');
        expect(snap.nextBillAmount).toBe('••');
        expect(snap.nextBillWhen).toBe('Wed'); // the WHEN survives hiding — it is not a money figure, and blanking it made the widget claim "None tracked"
        expect(snap.streakDays).toBe(6);  // non-money metrics survive
    });

    it('amounts embedded in prose carry bidi isolates (Arabic gotcha)', async () => {
        const snap = await buildWidgetSnapshot({
            ...baseInputs,
            subscriptions: [{ merchant: 'Netflix', amount: 9.99, next_billing_date: '2026-06-24' }],
        }, NOW);
        expect(String(snap.nextBillAmount)).not.toBe(stripIsolates(String(snap.nextBillAmount)));
        expect(String(snap.safeSubline)).not.toBe(stripIsolates(String(snap.safeSubline)));
    });
});

describe('audit regressions', () => {
    beforeEach(() => AsyncStorage.clear());

    it('a merchant containing the old " · " separator cannot displace the amount (R1)', async () => {
        const snap = await buildWidgetSnapshot({
            ...baseInputs,
            subscriptions: [{ merchant: 'Transfer to Savings · Monzo', amount: 150, next_billing_date: '2026-06-24' }],
        }, NOW);
        expect(stripIsolates(String(snap.nextBillMerchant))).toBe('Transfer to Savings · Monzo');
        expect(String(snap.nextBillAmount)).toContain('150');
    });

    it('no daily budget → full ring and NO "of £0.00/day" line, matching the hero (R2)', async () => {
        const snap = await buildWidgetSnapshot({ ...baseInputs, safeToSpend: 0, dailyAllowance: 0 }, NOW);
        expect(snap.ringFraction).toBe(1);   // hero shows full green, not grey at-the-line
        expect(snap.safeSubline).toBe('');
    });

    it('stretch mode suppresses the of-per-day caption, matching the hero (R2)', async () => {
        const snap = await buildWidgetSnapshot({ ...baseInputs, isStretchMode: true }, NOW);
        expect(snap.safeSubline).toBe('');
        expect(snap.ringFraction).toBeCloseTo(38.2 / 45, 4); // the ring still drains
    });

    it('the spent-out From-tomorrow note survives stretch mode', async () => {
        const snap = await buildWidgetSnapshot({
            ...baseInputs, isStretchMode: true, safeToSpend: 0, projectedTomorrowAllowance: 20,
        }, NOW);
        expect(String(snap.safeSubline)).toContain('From tomorrow');
    });

    it('refreshWidgetSnapshot re-writes from the last inputs so the eye toggle lands NOW (B2)', async () => {
        clearWidgetSnapshot();
        setCalls.length = 0;
        await refreshWidgetSnapshot();          // before any write: no-op
        expect(setCalls).toHaveLength(0);
        await writeWidgetSnapshot(baseInputs);  // dashboard-driven write
        await AsyncStorage.setItem('balance_hidden', 'true');
        await refreshWidgetSnapshot();          // the eye toggled
        expect(setCalls).toHaveLength(2);
        const parsed = JSON.parse(setCalls[1].value as string);
        expect(parsed.safeRemaining).toBe('••••');
    });
});

describe('widget chrome localization (audit R4)', () => {
    beforeEach(() => AsyncStorage.clear());

    it('every chrome label rides the snapshot as a non-empty string', async () => {
        const snap = await buildWidgetSnapshot(baseInputs, NOW);
        for (const key of ['labelLeftToday', 'labelMoneyHealth', 'labelOutOf100', 'labelRunAudit',
            'labelDayLogged', 'labelDaysLogged', 'labelNextBill', 'labelNoneTracked',
            'labelOpenStash', 'labelOpenStashSub'] as const) {
            expect(typeof snap[key]).toBe('string');
            expect(String(snap[key]).length).toBeGreaterThan(0);
        }
    });

    it('labels follow the app-selected language', async () => {
        const { setActiveTranslationLanguage } = require('../lib/i18n/translationStore');
        try {
            setActiveTranslationLanguage('fr');
            const snap = await buildWidgetSnapshot(baseInputs, NOW);
            // Whatever the French copy is, it must differ from the English key.
            expect(snap.labelLeftToday).not.toBe('Left today');
        } finally {
            setActiveTranslationLanguage('en');
        }
    });

    it('the Swift views draw snapshot labels, never hardcoded chrome', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        // Views must reference the label fields; the string literals may
        // remain only as load()/struct fallbacks.
        for (const field of ['labelLeftToday', 'labelMoneyHealth', 'labelNextBill', 'labelNoneTracked']) {
            expect(swift).toContain(`snap.${field}`);
        }
        expect(swift).toContain('MicroLabel(text: snap.labelLeftToday)');
    });

    it('the extension ships a String Catalog for the system-facing strings', () => {
        const catalog = JSON.parse(fs.readFileSync(
            path.join(__dirname, '..', 'targets', 'widget', 'assets', 'Localizable.xcstrings'), 'utf8'));
        // The Edit Widget picker labels must be present for all 7 locales.
        for (const key of ['Safe to spend today', 'Money health score', 'Logging streak', 'Next bill']) {
            const locs = catalog.strings[key]?.localizations ?? {};
            expect(Object.keys(locs).sort()).toEqual(['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr']);
        }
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

    it('Swift decodes the STRING contract, never dictionary(forKey:)', () => {
        // Matching key names shipped a dark widget once: JS setObject stores
        // JSON Data while dictionary(forKey:) reads nil. The contract is a
        // JSON string end to end.
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        expect(swift).toContain('string(forKey: SNAPSHOT_KEY)');
        expect(swift).toContain('JSONSerialization');
        expect(swift).not.toContain('dictionary(forKey: SNAPSHOT_KEY)');
    });

    it('widgetSnapshot mirrors BalanceHeader\'s balance-hidden key exactly', () => {
        const header = fs.readFileSync(path.join(__dirname, '..', 'components', 'BalanceHeader.tsx'), 'utf8');
        const widget = fs.readFileSync(path.join(__dirname, '..', 'lib', 'widgetSnapshot.ts'), 'utf8');
        const m = header.match(/BALANCE_HIDDEN_KEY = '([^']+)'/);
        expect(m).not.toBeNull();
        expect(widget).toContain(`'${m![1]}'`);
    });

    it('keeps WidgetKit reloads off the JS thread without weakening sign-out deletion', () => {
        const nativeModule = fs.readFileSync(path.join(
            __dirname, '..', 'node_modules', '@bacons', 'apple-targets', 'ios', 'ExtensionStorageModule.swift',
        ), 'utf8');

        // Storage mutations complete first, then the expensive WidgetKit work
        // moves onto Expo's background queue. In particular, remove must stay
        // synchronous so sign-out cannot return while old account data remains.
        expect(nativeModule).toMatch(/^\s*Function\("setString"\)/m);
        expect(nativeModule).toMatch(/^\s*Function\("remove"\)/m);
        expect(nativeModule).toMatch(/^\s*AsyncFunction\("reloadWidget"\)/m);
        expect(nativeModule).not.toMatch(/^\s*Function\("reloadWidget"\)/m);
        // Reads stay synchronous because callers need the returned value.
        expect(nativeModule).toMatch(/^\s*Function\("get"\)/m);
    });
});
