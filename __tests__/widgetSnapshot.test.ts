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
const removeCalls: string[] = [];
const reloadCalls: string[] = [];
jest.mock('@bacons/apple-targets', () => ({
    ExtensionStorage: class {
        set(key: string, value: unknown) { setCalls.push({ key, value }); }
        remove(key: string) { removeCalls.push(key); }
        static reloadWidget(name: string) { reloadCalls.push(name); }
        static reloadControls() {}
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';

import { stripIsolates } from '../lib/currencyBidi';
import { buildWidgetSnapshot, pickNextBill, writeWidgetSnapshot, clearWidgetSnapshot, refreshWidgetSnapshot, setWidgetAccessUnavailable, setWidgetHeroOverride, widgetHeroOverrideFor, WIDGET_DAY_UNAVAILABLE } from '../lib/widgetSnapshot';
import { localDayKey } from '../lib/localDay';
import { resolveHeroFigure } from '../lib/heroFigure';

// Test hygiene (audit 2026-09-29): several tests leave state behind that only the
// NEXT describe's beforeEach happened to clean (balance_hidden=true in
// AsyncStorage, the module's content debounce / hero override, fake timers), so
// the file passed in file order and failed under --randomize. Reset everything
// after EVERY test instead of relying on who runs next.
afterEach(async () => {
    jest.useRealTimers();
    await AsyncStorage.clear();
    clearWidgetSnapshot();
});

// Deterministic "now": Monday 2026-06-22, noon local.
const NOW = new Date(2026, 5, 22, 12, 0, 0);

const localDay = () => localDayKey(new Date());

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

describe('private widgets (lib/widgetPrivacy.ts) — the flag rides the snapshot, the figures stay real', () => {
    beforeEach(() => AsyncStorage.clear());

    it('privateMode is true by default and respects an explicit opt-out', async () => {
        expect((await buildWidgetSnapshot(baseInputs, NOW)).privateMode).toBe(true);
        await AsyncStorage.setItem('widget_private_mode', '0');
        expect((await buildWidgetSnapshot(baseInputs, NOW)).privateMode).toBe(false);
    });

    it('does NOT mask in JS — Swift masks per timeline entry so a reveal window can show the number', async () => {
        await AsyncStorage.setItem('widget_private_mode', '1');
        const snap = await buildWidgetSnapshot({
            ...baseInputs,
            subscriptions: [{ merchant: 'Netflix', amount: 9.99, next_billing_date: '2026-06-24' }],
        }, NOW);
        expect(snap.safeRemaining).toBe('£38.20');          // real, not ••••
        expect(snap.nextBillMerchant).toContain('Netflix'); // the bill is never in scope
        expect(snap.nextBillWhen).toBe('Wed');
        expect(typeof snap.labelTapToReveal).toBe('string');
        expect(String(snap.labelTapToReveal).length).toBeGreaterThan(0);
    });

    it('the eye toggle still masks at the source even with private mode on (both layers independent)', async () => {
        await AsyncStorage.setItem('widget_private_mode', '1');
        await AsyncStorage.setItem('balance_hidden', 'true');
        const snap = await buildWidgetSnapshot(baseInputs, NOW);
        expect(snap.safeRemaining).toBe('••••');
        expect(snap.privateMode).toBe(true);
    });

    it('sign-out drops the reveal window along with the snapshot', () => {
        removeCalls.length = 0;
        clearWidgetSnapshot();
        expect(removeCalls).toEqual(expect.arrayContaining(['widget_snapshot_v1', 'widget_reveal_until_v1']));
    });

    it('the Swift widget decodes privateMode + the hint label and marks money privacy-sensitive', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        expect(swift).toContain('(dict["privateMode"] as? NSNumber)?.boolValue ?? true');
        expect(swift).toContain('t("labelTapToReveal", "Tap to reveal")');
        expect(swift).toContain('snap.labelTapToReveal');
        // Layer 1: iOS's own Lock Screen / StandBy redaction on the money.
        expect(swift).toContain('.privacySensitive()');
        // iOS 18 tinted Home Screens keep the ring and the number legible.
        expect(swift).toContain('.widgetAccentable()');
    });
});

describe('widget families (2026-09 refresh)', () => {
    it('ships small + medium on the Home Screen and circular + rectangular + inline on the Lock Screen', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        for (const family of ['.systemSmall', '.systemMedium', '.accessoryCircular', '.accessoryRectangular', '.accessoryInline']) {
            expect(swift).toContain(family);
        }
        // Every family has a stale/empty state, in the user's language.
        for (const fn of ['rectangularEmpty(entry.snapshot)', 'inlineEmpty(entry.snapshot)', 'empty(entry.snapshot)']) {
            expect(swift).toContain(fn);
        }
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

    it('masks spending while keeping the next bill visible when the balance toggle is on', async () => {
        await AsyncStorage.setItem('balance_hidden', 'true');
        const snap = await buildWidgetSnapshot({
            ...baseInputs,
            subscriptions: [{ merchant: 'Netflix', amount: 9.99, next_billing_date: '2026-06-24' }],
        }, NOW);
        expect(snap.safeRemaining).toBe('••••');
        expect(snap.safeSubline).toBe('');
        expect(snap.nextBillMerchant).toContain('Netflix');
        expect(snap.nextBillAmount).toContain('9.99');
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
        // The picked account's name replaces "Left today" on an account page.
        expect(swift).toMatch(/MicroLabel\(text: (acc\?\.label \?\? )?snap\.labelLeftToday\)/);
    });

    it('the extension ships a String Catalog for the system-facing strings', () => {
        const catalog = JSON.parse(fs.readFileSync(
            path.join(__dirname, '..', 'targets', 'widget', 'assets', 'Localizable.xcstrings'), 'utf8'));
        // The Edit Widget picker labels must be present for all 7 locales.
        for (const key of ['Safe to spend this week', 'Money health score', 'Logging streak', 'Next bill']) {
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

describe('account pages + accent colour (widget "Account" picker, hero colour mirror)', () => {
    const { __resetSafeToSpendColorCache, setSafeToSpendColor } = jest.requireActual('../lib/safeToSpendColor');
    beforeEach(async () => {
        __resetSafeToSpendColorCache();
        await AsyncStorage.clear();
    });

    const pages = [
        { id: 'total', kind: 'total', label: 'All accounts', amount: 26.71, currency: 'GBP' },
        { id: 'acc-1', kind: 'account', label: 'Monzo', amount: 12.5, currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: 375, isNegativeBalance: false, spreadDays: 30 },
        { id: 'acc-2', kind: 'account', label: 'Amex', amount: 0, currency: 'USD', accountType: 'CREDIT_CARD', balanceMajor: -42.25, isNegativeBalance: true },
    ];

    it('emits one entry per hero page in the page currency, total first', async () => {
        const snap = await buildWidgetSnapshot({ ...baseInputs, accounts: pages }, NOW);
        const accounts = snap.accounts as any[];
        expect(accounts.map((a) => a.id)).toEqual(['total', 'acc-1', 'acc-2']);
        expect(accounts[0].safeRemaining).toBe(snap.safeRemaining);
        expect(accounts[0].overdrawn).toBe(false);
        expect(stripIsolates(accounts[1].safeRemaining)).toContain('12.50');
        expect(accounts[1].safeSubline).toBe('÷ 30 days');
        expect(accounts[1].overdrawn).toBe(false);
        // Overdrawn card shows its SIGNED balance and the over-limit caption.
        expect(accounts[2].overdrawn).toBe(true);
        expect(stripIsolates(accounts[2].safeRemaining)).toContain('42.25');
        expect(stripIsolates(accounts[2].safeRemaining)).toMatch(/-|−/);
        expect(accounts[2].safeSubline).toBe('Over limit');
        // Compact is WHOLE units, truncated towards zero — never overstates
        // an overdraft, never renders fake pence at 76pt.
        expect(stripIsolates(accounts[2].safeRemainingCompact)).toContain('42');
        expect(stripIsolates(accounts[2].safeRemainingCompact)).not.toContain('43');
        expect(accounts[2].safeRemainingCompact).not.toMatch(/[.,]\d/);
        expect(accounts[1].safeRemainingCompact).not.toMatch(/[.,]\d/);
        expect(stripIsolates(accounts[1].safeRemainingCompact)).toContain('12');
        // Each account page carries the hero's ring colour: the default
        // emerald when nothing is picked (never the old per-type sky/violet/
        // teal — that made the green swatch render blue on account pages).
        expect(accounts[1].color).toBe('#10B981');
        expect(accounts[2].color).toBe('#F87171');
        expect(accounts[0].color).toBe('');
    });

    it('is an empty list with no pager, so the widget offers only the total', async () => {
        const snap = await buildWidgetSnapshot(baseInputs, NOW);
        expect(snap.accounts).toEqual([]);
    });

    it('masks every account money field when balances are hidden', async () => {
        await AsyncStorage.setItem('balance_hidden', 'true');
        const snap = await buildWidgetSnapshot({ ...baseInputs, accounts: pages }, NOW);
        for (const a of snap.accounts as any[]) {
            expect(a.safeRemaining).toBe('••••');
            expect(a.safeRemainingCompact).toBe('••');
            expect(a.safeSubline).toBe('');
        }
    });

    it('carries the picked hero colour, empty when default', async () => {
        expect((await buildWidgetSnapshot(baseInputs, NOW)).accentColor).toBe('');
        await setSafeToSpendColor('#F472B6');
        expect((await buildWidgetSnapshot(baseInputs, NOW)).accentColor).toBe('#F472B6');
        // …and the picked colour drives non-overdrawn account rings too.
        const snap = await buildWidgetSnapshot({ ...baseInputs, accounts: pages }, NOW);
        const accounts = snap.accounts as any[];
        expect(accounts[1].color).toBe('#F472B6');
        expect(accounts[2].color).toBe('#F87171');
    });

    it('the Swift widget keeps the warning tones fixed and reads the accent only for the healthy tone', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        // Warn / low / zero ramps are byte-identical to the hero's.
        expect(swift).toContain('if p < 0.15 { return Tone(from: Color(rgb: 0x7F1D1D), to: Color(rgb: 0xEF4444), text: Color(rgb: 0xEF4444)) }');
        expect(swift).toContain('if p < 0.40 { return Tone(from: Color(rgb: 0xB45309), to: Color(rgb: 0xFBBF24), text: Color(rgb: 0xFBBF24)) }');
        expect(swift).toContain('if p <= 0 { return Tone(from: Color(rgb: 0x4B5563), to: Color(rgb: 0x6B7280), text: Color(rgb: 0x9CA3AF)) }');
        // The accent is consulted in exactly the two safe-to-spend call sites.
        expect(swift.match(/snap\.accent/g)?.length).toBe(1);
        // Existing placed widgets (account = nil) and "total" both mean the budget.
        expect(swift).toContain('guard let id, id != "total" else { return nil }');
        // The Account row is hidden for metrics that ignore it.
        expect(swift).toContain('When(\\.$metric, .equalTo, StashMetric.safeToSpend)');
    });
});


// ── 2026-09-29 audit B4 + B5 ─────────────────────────────────────────────────
describe('widget day key (audit B4) — "left today" belongs to one local day', () => {
    it('stamps the LOCAL calendar day the figure was written for', async () => {
        const snap = await buildWidgetSnapshot(baseInputs, NOW);
        expect(snap.dayKey).toBe('2026-06-22');
        // Late evening stays on the same local day (no UTC slip).
        const late = await buildWidgetSnapshot(baseInputs, new Date(2026, 5, 22, 23, 59, 30));
        expect(late.dayKey).toBe('2026-06-22');
        const early = await buildWidgetSnapshot(baseInputs, new Date(2026, 5, 23, 0, 0, 5));
        expect(early.dayKey).toBe('2026-06-23');
    });

    it('the day key is part of the content identity, so a new day always writes', async () => {
        setCalls.length = 0;
        clearWidgetSnapshot();
        jest.useFakeTimers({ now: new Date(2026, 5, 22, 12, 0, 0) });
        await writeWidgetSnapshot(baseInputs);
        const before = setCalls.length;
        jest.setSystemTime(new Date(2026, 5, 23, 0, 30, 0));
        await writeWidgetSnapshot(baseInputs);
        jest.useRealTimers();
        expect(setCalls.length).toBe(before + 1);
    });

    it('Swift shows the neutral Open Stash state when the snapshot day is not the entry day, and adds a midnight entry', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        expect(swift).toContain('dayKey: s("dayKey")');
        expect(swift).toContain('func isStaleForDay(of date: Date)');
        // Compared against the ENTRY's date, not Date(), so the midnight entry renders deterministically.
        expect(swift).toContain('!snap.isStaleForDay(of: entry.date)');
        // A pre-upgrade snapshot (no dayKey) keeps the 48h rule only.
        expect(swift).toContain('!dayKey.isEmpty && dayKey != WidgetSnapshot.dayKey(for: date)');
        // A second timeline entry at the next local midnight.
        expect(swift).toContain('Calendar.current.date(byAdding: .day, value: 1, to: midnight)');
        expect(swift).toContain('entries.append(entry(nextMidnight, revealed: false))');
    });

    it('Swift builds today\'s key from a GREGORIAN calendar (Buddhist/Hijri/Persian devices never matched the JS key)', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        const start = swift.indexOf('static func dayKey(for date: Date)');
        const body = swift.slice(start, swift.indexOf('}', swift.indexOf('return String(format', start)));
        expect(body).toContain('Calendar(identifier: .gregorian)');
        expect(body).toContain('.timeZone = TimeZone.current');
        expect(body).not.toContain('Calendar.current');
        // The midnight arithmetic keeps the device calendar: a day boundary is the same instant everywhere.
        expect(swift).toContain('Calendar.current.startOfDay(for: now)');
    });
});

describe('widget figure = hero figure (audit B5)', () => {
    const runway = { todaySafeToSpend: 12.5, dailyAllowance: 20, tomorrowAllowance: 21 };
    const data = { safeToSpend: 38.2, dailyAllowance: 45, monthlyBudget: 900, payCycleDaysRemaining: 20, projectedTomorrowAllowance: 46 };

    beforeEach(() => { setCalls.length = 0; clearWidgetSnapshot(); });

    it('resolveHeroFigure prefers an active runway over the budget figure', () => {
        expect(resolveHeroFigure({ runway, data })).toEqual({
            safeToSpend: 12.5, dailyAllowance: 20, projectedTomorrowAllowance: 21, source: 'runway',
        });
        expect(resolveHeroFigure({ runway: null, data })).toMatchObject({ safeToSpend: 38.2, dailyAllowance: 45, source: 'budget' });
        // The pager's total page reads the display total.
        expect(resolveHeroFigure({ runway: null, data: { ...data, safeToSpendDisplayTotal: 30 }, pagerShowsTotal: true }).safeToSpend).toBe(30);
        // A stale offline snapshot is "unavailable", never yesterday's number.
        expect(resolveHeroFigure({ runway: null, data, stale: true })).toMatchObject({ safeToSpend: 0, source: 'unavailable' });
    });

    it('writes the runway figure to the widget while a runway is active, and the engine figure again after', async () => {
        await writeWidgetSnapshot({ ...baseInputs, safeToSpend: 38.2, dailyAllowance: 45 });
        const last = () => JSON.parse(setCalls[setCalls.length - 1].value as string);
        expect(stripIsolates(last().safeRemaining)).toContain('38.20');

        const hero = resolveHeroFigure({ runway, data });
        setWidgetHeroOverride('user-1', { safeToSpend: hero.safeToSpend, dailyAllowance: hero.dailyAllowance, projectedTomorrowAllowance: hero.projectedTomorrowAllowance });
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        expect(stripIsolates(last().safeRemaining)).toContain('12.50');
        expect(stripIsolates(last().safeSubline)).toContain('20');

        setWidgetHeroOverride('user-1', null);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        expect(stripIsolates(last().safeRemaining)).toContain('38.20');
    });

    it('while the hero says "unavailable" the widget shows Open Stash, not the fresh engine figure', async () => {
        const last = () => JSON.parse(setCalls[setCalls.length - 1].value as string);
        await writeWidgetSnapshot({ ...baseInputs, safeToSpend: 38.2, dailyAllowance: 45 });
        expect(last().dayKey).toBe(localDay());

        setWidgetHeroOverride('user-1', { unavailable: true });
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        // A day key no real day can equal: Swift's isStaleForDay then draws the
        // neutral "Open Stash" state, and no headline money ships at all.
        expect(last().dayKey).toBe(WIDGET_DAY_UNAVAILABLE);
        expect(last().safeRemaining).toBe('');
        expect(last().safeRemainingCompact).toBe('');
        expect(last().safeSubline).toBe('');

        // A dashboard write that lands while the hero is still unavailable stays unavailable.
        await writeWidgetSnapshot({ ...baseInputs, safeToSpend: 12, dailyAllowance: 45 });
        expect(last().dayKey).toBe(WIDGET_DAY_UNAVAILABLE);

        // The hero recovers: the widget follows.
        setWidgetHeroOverride('user-1', null);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        expect(last().dayKey).toBe(localDay());
        expect(stripIsolates(last().safeRemaining)).toContain('12.00');
    });

    it('index.tsx maps a resolver source of unavailable onto the widget', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        expect(src).toContain('setWidgetHeroOverride(user.id, widgetHeroOverrideFor(heroFigure))');
        expect(widgetHeroOverrideFor({ safeToSpend: 0, dailyAllowance: 0, projectedTomorrowAllowance: null, source: 'unavailable' })).toEqual({ unavailable: true });
    });

    it('an override for another account never reaches this account\'s widget', async () => {
        setWidgetHeroOverride('someone-else', { safeToSpend: 1, dailyAllowance: 2, projectedTomorrowAllowance: null });
        await writeWidgetSnapshot({ ...baseInputs, safeToSpend: 38.2 });
        expect(stripIsolates(JSON.parse(setCalls[setCalls.length - 1].value as string).safeRemaining)).toContain('38.20');
        setWidgetHeroOverride('someone-else', null);
    });
});


describe('seven-day access pilot: an ended free week never leaves live money on the widget (ACCEPTANCE N11)', () => {
    beforeEach(() => { setCalls.length = 0; clearWidgetSnapshot(); });
    const tick = async () => { await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0)); };
    const last = () => JSON.parse(setCalls[setCalls.length - 1].value as string);

    it('expired / not started shows Open Stash, even over a runway figure, and follows access back', async () => {
        await writeWidgetSnapshot({ ...baseInputs, safeToSpend: 38.2, dailyAllowance: 45 });
        setWidgetHeroOverride('user-1', { safeToSpend: 12.5, dailyAllowance: 20, projectedTomorrowAllowance: 21 });
        await tick();
        expect(stripIsolates(last().safeRemaining)).toContain('12.50');

        setWidgetAccessUnavailable('user-1');
        await tick();
        expect(last().dayKey).toBe(WIDGET_DAY_UNAVAILABLE);
        expect(last().safeRemaining).toBe('');

        // Subscribed (or a new week started): the figure returns.
        setWidgetAccessUnavailable(null);
        await tick();
        expect(stripIsolates(last().safeRemaining)).toContain('12.50');
        setWidgetHeroOverride('user-1', null);
    });

    it('is scoped to the account it was set for', async () => {
        setWidgetAccessUnavailable('someone-else');
        await writeWidgetSnapshot({ ...baseInputs, safeToSpend: 38.2 });
        expect(stripIsolates(last().safeRemaining)).toContain('38.20');
        setWidgetAccessUnavailable(null);
    });
});

describe('weekly-plan widget / circle parity', () => {
    const data = { safeToSpend: 3.3, dailyAllowance: 4, monthlyBudget: 0 };
    const plan = { status: 'ready' as const, daily: 27.85, kind: 'estimate' as const, shortBy: 0 };
    const last = () => JSON.parse(setCalls[setCalls.length - 1].value as string);
    const flush = async () => { await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0)); };

    beforeEach(() => { setCalls.length = 0; clearWidgetSnapshot(); });

    it('sends exactly plan.daily, including the Total account page, and stays in sync after a refresh', async () => {
        await writeWidgetSnapshot({ ...baseInputs, ...data, isStretchMode: true,
            accounts: [{ id: 'total', kind: 'total', label: 'All accounts', amount: 3.3, currency: 'GBP' }] });
        const hero = resolveHeroFigure({ runway: null, data, plan });
        setWidgetHeroOverride('user-1', widgetHeroOverrideFor(hero));
        await flush();
        expect(stripIsolates(last().safeRemaining)).toContain('27.85');
        expect(last().accounts[0].safeRemaining).toBe(last().safeRemaining);
        const fresh = resolveHeroFigure({ runway: null, data, plan: { ...plan, daily: 24.61 } });
        setWidgetHeroOverride('user-1', widgetHeroOverrideFor(fresh));
        await flush();
        expect(stripIsolates(last().safeRemaining)).toContain('24.61');
    });

    it.each(['shortfall', 'expired', 'error'] as const)('matches the %s circle state', async status => {
        await writeWidgetSnapshot({ ...baseInputs, ...data });
        const p = status === 'shortfall' ? { ...plan, daily: null, kind: 'shortfall' as const, shortBy: 100 }
            : { ...plan, status, daily: null };
        const hero = resolveHeroFigure({ runway: null, data, plan: p });
        setWidgetHeroOverride('user-1', widgetHeroOverrideFor(hero));
        await flush();
        if (status === 'error') {
            expect(last().dayKey).toBe(WIDGET_DAY_UNAVAILABLE);
            expect(last().safeRemaining).toBe('');
        } else {
            expect(stripIsolates(last().safeRemaining)).toContain('0.00');
            expect(last().ringFraction).toBe(0);
        }
    });

    it('a plan override cannot change another account\'s widget', async () => {
        await writeWidgetSnapshot({ ...baseInputs, ...data });
        setWidgetHeroOverride('other-user', widgetHeroOverrideFor(resolveHeroFigure({ runway: null, data, plan })));
        await flush();
        expect(stripIsolates(last().safeRemaining)).toContain('3.30');
    });
});

// 2026-10-06 — the widget mirrors the hero, and the hero headlines the WEEK.
describe('weekly widget (mirrors the weekly hero)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { buildWeeklyFigure } = require('../lib/weeklySafeToSpend');
    /** Thursday of a full week at £30 a day: a £210 week. */
    const week = (today: number) => buildWeeklyFigure({
        poolNow: 690, spreadDays: 21, elapsed: 3, todaySpending: today, spentBeforeToday: 30,
        window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 17 },
    });
    const plain = (s: unknown) => stripIsolates(String(s));

    it('headlines what is left this week, "of £X/week", with the week ring and labels', async () => {
        const snap = await buildWidgetSnapshot({ ...baseInputs, weekly: week(20) }, NOW);
        expect(snap.safeRemaining).toBe('£160.00');
        expect(snap.safeRemainingCompact).toBe('£160');
        expect(plain(snap.safeSubline)).toBe('of £210.00/week');
        expect(snap.ringFraction).toBeCloseTo(160 / 210);
        expect(snap.labelLeftToday).toBe('Left this week');
        expect(snap.labelOpenStashSub).toBe("to refresh this week's number");
    });

    it('colours the ring by pace like the hero: toneFraction is left against an even week now', async () => {
        // £70 of £210 on Thursday: the fill reads 33%, the colour reads 70 of an even £120.
        const snap = await buildWidgetSnapshot({ ...baseInputs, weekly: week(110) }, NOW);
        expect(snap.ringFraction).toBeCloseTo(70 / 210);
        expect(snap.toneFraction).toBeCloseTo(70 / 120);
        const over = await buildWidgetSnapshot({ ...baseInputs, safeToSpend: 0, weekly: week(250) }, NOW);
        expect(over.toneFraction).toBe(0);
    });

    it('over the week: a signed figure, "Over this week", an empty ring and what next week starts at', async () => {
        const snap = await buildWidgetSnapshot({ ...baseInputs, safeToSpend: 0, weekly: week(250) }, NOW);
        expect(plain(snap.safeRemaining)).toMatch(/^-£70\.00$/);
        expect(snap.labelLeftToday).toBe('Over this week');
        expect(snap.ringFraction).toBe(0);
        expect(plain(snap.safeSubline)).toMatch(/^Next week starts at £\d+\.\d{2}$/);
    });

    it('with no weekly figure (a runway or plan hero) it is the daily widget it always was', async () => {
        const snap = await buildWidgetSnapshot(baseInputs, NOW);
        expect(snap.safeRemaining).toBe('£38.20');
        expect(snap.labelLeftToday).toBe('Left today');
        expect(plain(snap.safeSubline)).toBe('of £45.00/day');
    });

    it('a hero override (runway / plan) drops the weekly figure from the write', async () => {
        const setBefore = setCalls.length;
        setWidgetHeroOverride('user-1', widgetHeroOverrideFor(resolveHeroFigure({
            runway: { todaySafeToSpend: 12, dailyAllowance: 20, tomorrowAllowance: 20 }, data: null,
        })));
        await writeWidgetSnapshot({ ...baseInputs, weekly: week(20) });
        const written = JSON.parse(String(setCalls[setCalls.length - 1].value));
        expect(setCalls.length).toBeGreaterThan(setBefore);
        expect(written.safeRemaining).toBe('£12.00');
        expect(written.labelLeftToday).toBe('Left today');
    });

    it('hidden balance masks the weekly figure exactly as it masks the daily one', async () => {
        await AsyncStorage.setItem('balance_hidden', 'true');
        const snap = await buildWidgetSnapshot({ ...baseInputs, weekly: week(20) }, NOW);
        expect(snap.safeRemaining).toBe('••••');
        expect(snap.safeSubline).toBe('');
    });

    it('account pages show their week too, of their own weekly allowance', async () => {
        const accountPages = [
            { id: 'total', kind: 'total', label: 'Your budget', amount: 12, currency: 'GBP', basis: 'budget' as const },
            { id: 'acc1', kind: 'account', label: 'Revolut', amount: 41.33, currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: 1240, spreadDays: 30,
                weekSpentBefore: 60, weekSpentToday: 20, weekElapsed: 3 },
            { id: 'card', kind: 'account', label: 'Amex', amount: 900, currency: 'GBP', accountType: 'CREDIT_CARD', balanceMajor: 900 },
            { id: 'od', kind: 'account', label: 'Barclays', amount: 0, currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: -42, isNegativeBalance: true, spreadDays: 30 },
        ];
        const snap = await buildWidgetSnapshot({ ...baseInputs, weekly: week(20), accounts: accountPages }, NOW);
        const [, current, card, overdrawn] = snap.accounts as any[];
        // (£1,240 + £20 today + £60 earlier) ÷ 33 days = £40 a day → a £280 week, £200 left.
        expect(current.safeRemaining).toBe('£200.00');
        expect(current.safeRemainingCompact).toBe('£200');
        expect(plain(current.safeSubline)).toBe('of £280.00/week');
        // A card's credit and an overdrawn balance are not a week of spending.
        expect(card.safeRemaining).toBe('£900.00');
        expect(plain(card.safeSubline)).toBe('Credit you can borrow');
        expect(plain(overdrawn.safeRemaining)).toMatch(/^-£42\.00$/);
        // …and without a weekly figure the account is the daily page it always was.
        const daily = await buildWidgetSnapshot({ ...baseInputs, accounts: accountPages }, NOW);
        expect((daily.accounts as any[])[1].safeRemaining).toBe('£41.33');
    });

    it('a no-allowance week keeps the full ring and no subline', async () => {
        const none = buildWeeklyFigure({
            poolNow: 0, spreadDays: 12, elapsed: 3, todaySpending: 0, spentBeforeToday: 80,
            window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 5 },
        });
        const snap = await buildWidgetSnapshot({ ...baseInputs, safeToSpend: 0, dailyAllowance: 0, weekly: none }, NOW);
        expect(snap.ringFraction).toBe(1);
        expect(snap.safeSubline).toBe('');
        expect(snap.safeRemaining).toBe('£0.00');
    });
});
