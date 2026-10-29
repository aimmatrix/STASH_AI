/* eslint-disable @typescript-eslint/no-require-imports -- each launch loads the module fresh inside jest.isolateModules */
// Weekly safe-to-spend review R2, the widget half (re-review of b6c69d00).
//
// lib/widgetSnapshot keeps its last inputs in a module variable, so a new JS session
// starts with none. The App Group (native UserDefaults) does NOT start empty: it still
// holds what the previous session wrote, with today's day key. Before the fix, Home's
// setWidgetHeroOverride(userId, { unavailable: true }) went through refreshWidgetSnapshot,
// which did nothing without inputs: zero writes, zero removals, zero reloads, and the
// widget kept showing the old spending number while Home said "Allowance unavailable".
//
// Each "launch" below is a fresh copy of the module (jest.isolateModules) over ONE
// native store that survives it, as UserDefaults survives the app being killed. The
// cold-launch tests never write from the new session before invalidating: a session
// that already had inputs would hide the defect.

const mockNative = {
    store: new Map<string, string>(),
    sets: [] as { key: string; value: string }[],
    removes: [] as string[],
    reloads: [] as string[],
};
jest.mock('@bacons/apple-targets', () => ({
    ExtensionStorage: class {
        set(key: string, value: unknown) {
            mockNative.store.set(key, value as string);
            mockNative.sets.push({ key, value: value as string });
        }
        get(key: string) { return mockNative.store.get(key) ?? null; }
        remove(key: string) {
            mockNative.store.delete(key);
            mockNative.removes.push(key);
        }
        static reloadWidget(name: string) { mockNative.reloads.push(name); }
        static reloadControls() {}
    },
}));

/** Builds read the streak; a held gate keeps a build in flight until the test releases it. */
const mockStreak = { gates: [] as Promise<number>[] };
jest.mock('../lib/loggingStreak', () => ({
    getLoggingStreak: jest.fn(() => mockStreak.gates.shift() ?? Promise.resolve(6)),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { localDayKey } from '../lib/localDay';
import { resolveHeroFigure } from '../lib/heroFigure';

type WidgetModule = typeof import('../lib/widgetSnapshot');

const KEY = 'widget_snapshot_v1';

/** A new app process: fresh module state, the same native store. */
function launch(): WidgetModule {
    let mod: WidgetModule | undefined;
    jest.isolateModules(() => { mod = require('../lib/widgetSnapshot'); });
    return mod!;
}

const raw = () => mockNative.store.get(KEY) ?? null;
const stored = () => JSON.parse(raw()!) as Record<string, any>;
const today = () => localDayKey(new Date());
const settle = async () => { for (let i = 0; i < 6; i += 1) await new Promise(r => setTimeout(r, 0)); };

function hold(): { gate: Promise<number>; release: () => void } {
    let release!: () => void;
    const gate = new Promise<number>((resolve) => { release = () => resolve(6); });
    return { gate, release };
}

const inputs = (over: Record<string, unknown> = {}) => ({
    userId: 'user-1',
    safeToSpend: 38.2,
    dailyAllowance: 45,
    currencyCode: 'GBP',
    accounts: [
        { id: 'total', kind: 'total', label: 'Total', amount: 38.2, currency: 'GBP', basis: 'budget' as const },
        { id: 'acc-1', label: 'Monzo', amount: 61.4, currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: 900 },
    ],
    ...over,
});

/** No money anywhere in what the widget can read: no amount, no currency sign. */
function expectNoMoney(json: string | null) {
    expect(json).not.toBeNull();
    expect(json).not.toMatch(/£/);
    expect(json).not.toMatch(/\d+\.\d{2}/);
    const snap = JSON.parse(json!);
    expect(snap.dayKey).toBe('unavailable');
    expect(snap.safeRemaining).toBe('');
    expect(snap.safeRemainingCompact).toBe('');
    expect(snap.safeSubline).toBe('');
    for (const page of snap.accounts) {
        expect(page.safeRemaining).toBe('');
        expect(page.safeRemainingCompact).toBe('');
        expect(page.safeSubline).toBe('');
    }
}

/** Every native write from `from` on carried no money. */
function expectNoMoneyWrittenSince(from: number) {
    const later = mockNative.sets.slice(from).filter(s => s.key === KEY);
    expect(later.length).toBeGreaterThan(0);
    for (const s of later) expectNoMoney(s.value);
}

/** The previous session: a complete calculation put £38.20 on the widget today. */
async function previousSessionWroteToday() {
    const before = launch();
    await before.writeWidgetSnapshot(inputs());
    expect(stored().dayKey).toBe(today());
    expect(stored().safeRemaining).toBe('£38.20');
    expect(raw()).toContain('61.40');
}

beforeEach(async () => {
    mockNative.store.clear();
    mockNative.sets.length = 0;
    mockNative.removes.length = 0;
    mockNative.reloads.length = 0;
    mockStreak.gates.length = 0;
    await AsyncStorage.clear();
});

describe('cold launch: an unavailable hero invalidates what an earlier session left', () => {
    it('no inputs this session + a same-day native snapshot: the sentinel replaces it and the widget reloads', async () => {
        await previousSessionWroteToday();
        const w = launch(); // the app was killed; UserDefaults kept the snapshot
        const sets = mockNative.sets.length;
        const reloads = mockNative.reloads.length;

        // Home: the cached dashboard is withheld (unresolved bill), the hero says unavailable.
        w.setWidgetHeroOverride('user-1', { unavailable: true });

        // Before the fix: 0 writes, 0 removals, 0 reloads; the £38.20 snapshot stood.
        expect(mockNative.sets.length).toBe(sets + 1);
        expect(mockNative.reloads.length).toBe(reloads + 1);
        expectNoMoney(raw());
        // Swift draws its neutral state with the snapshot's own (translated) labels.
        expect(stored().labelOpenStash).toBe('Open Stash');
        expect(stored().accounts).toEqual([]);
        // Nothing invented: no zero figure, no ring, no score or streak from nowhere.
        expect(stored().ringFraction).toBe(0);
        expect(stored().scoreValue).toBe(-1);
    });

    it('the access pilot and unresolved bills invalidate a cold widget the same way', async () => {
        await previousSessionWroteToday();
        launch().setWidgetAccessUnavailable('user-1');
        expectNoMoney(raw());

        await previousSessionWroteToday();
        launch().setWidgetBillsUnresolved('user-1', true);
        expectNoMoney(raw());
    });

    it('a cold session that withholds nothing leaves the native snapshot alone', async () => {
        await previousSessionWroteToday();
        const w = launch();
        const sets = mockNative.sets.length;
        w.setWidgetHeroOverride('user-1', null);
        await w.refreshWidgetSnapshot();
        w.setWidgetHeroOverride('user-1', { safeToSpend: 12.5, dailyAllowance: 20, projectedTomorrowAllowance: 21 });
        await settle();
        expect(mockNative.sets.length).toBe(sets);
        expect(stored().safeRemaining).toBe('£38.20');
    });

    it('the dashboard unresolved-bill path reaches it: heroStale → Home resolver → widget override', async () => {
        await previousSessionWroteToday();
        const w = launch();
        // What app/(tabs)/index.tsx does with a restored, withheld cache (no runway).
        const cached = { safeToSpend: 38.2, dailyAllowance: 45, monthlyBudget: 900, heroStale: true };
        const hero = resolveHeroFigure({ runway: null, runwayUnavailable: cached.heroStale, data: cached });
        expect(hero.source).toBe('unavailable');
        w.setWidgetHeroOverride('user-1', w.widgetHeroOverrideFor(hero));
        expectNoMoney(raw());
    });
});

describe('warm session: the existing unavailable behaviour', () => {
    it('a full rebuild under the override: no money, account pages kept for the picker, streak still carried', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs());
        expect(stored().safeRemaining).toBe('£38.20');

        w.setWidgetHeroOverride('user-1', { unavailable: true });
        await settle();

        expectNoMoney(raw());
        expect(stored().accounts.map((p: any) => p.id)).toEqual(['total', 'acc-1']);
        expect(stored().accounts[1].label).toBe('Monzo');
        expect(stored().streakDays).toBe(6);
    });
});

describe('a write already in flight cannot put a figure back', () => {
    it('cold: a complete calculation building when the hero goes unavailable lands as unavailable', async () => {
        await previousSessionWroteToday();
        const w = launch();
        const slow = hold();
        mockStreak.gates.push(slow.gate);

        const pending = w.writeWidgetSnapshot(inputs({ safeToSpend: 50 })); // built with no override yet
        await Promise.resolve();
        const invalidatedAt = mockNative.sets.length;
        w.setWidgetHeroOverride('user-1', { unavailable: true });
        expectNoMoney(raw()); // the sentinel is immediate

        slow.release();
        await pending;
        await settle();
        // Before the fix this write landed "£50.00" with today's day key.
        expectNoMoneyWrittenSince(invalidatedAt);
        expectNoMoney(raw());
    });

    it('warm: an older write that finishes AFTER the unavailable rewrite cannot overwrite it', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs());
        const older = hold();
        const rewrite = hold();
        mockStreak.gates.push(older.gate, rewrite.gate);

        const pending = w.writeWidgetSnapshot(inputs({ safeToSpend: 50 }));
        await Promise.resolve();
        const invalidatedAt = mockNative.sets.length;
        w.setWidgetHeroOverride('user-1', { unavailable: true }); // refresh: the second build

        rewrite.release(); // the unavailable rewrite lands first…
        await settle();
        expectNoMoney(raw());
        older.release();   // …then the build that started before it
        await pending;
        await settle();

        expectNoMoneyWrittenSince(invalidatedAt);
        expectNoMoney(raw());
    });

    it('sign-out still wins over an in-flight write (audit R6, unchanged)', async () => {
        const w = launch();
        const slow = hold();
        mockStreak.gates.push(slow.gate);
        const pending = w.writeWidgetSnapshot(inputs());
        await Promise.resolve();
        w.clearWidgetSnapshot();
        slow.release();
        await pending;
        await settle();
        expect(raw()).toBeNull();
    });
});

describe('while the bills stay unresolved nothing restores a spendable figure', () => {
    it('refreshes, the eye toggle, a language refresh and dashboard writes all stay unavailable', async () => {
        await previousSessionWroteToday();
        const w = launch();
        w.setWidgetHeroOverride('user-1', { unavailable: true });
        const invalidatedAt = mockNative.sets.length - 1;

        await w.refreshWidgetSnapshot();
        await w.refreshWidgetSnapshot();
        await AsyncStorage.setItem('balance_hidden', 'true');
        await w.refreshWidgetSnapshot();
        await AsyncStorage.setItem('balance_hidden', 'false');
        await w.refreshWidgetSnapshot();
        w.setWidgetAccessUnavailable(null); // an unrelated latch releasing changes nothing
        await settle();
        expectNoMoney(raw());

        // A dashboard write while the hero is still withholding (it has inputs now).
        await w.writeWidgetSnapshot(inputs({ safeToSpend: 12 }));
        await w.refreshWidgetSnapshot();
        expectNoMoneyWrittenSince(invalidatedAt);
        expectNoMoney(raw());
    });

    it('the bills latch alone (no cache, so no Home override) holds through writes until cleared', async () => {
        await previousSessionWroteToday();
        const w = launch();
        w.setWidgetBillsUnresolved('user-1', true);
        const invalidatedAt = mockNative.sets.length - 1;
        // Another account's clear does not release this account's latch.
        w.setWidgetBillsUnresolved('user-2', false);
        await w.refreshWidgetSnapshot();
        await w.writeWidgetSnapshot(inputs({ safeToSpend: 12 }));
        expectNoMoneyWrittenSince(invalidatedAt);
        expectNoMoney(raw());
    });
});

describe('recovery: a later complete calculation restores the current figure', () => {
    it('Home override: the write lands withheld, then the hero recovers and the NEW figure shows', async () => {
        await previousSessionWroteToday();
        const w = launch();
        w.setWidgetHeroOverride('user-1', { unavailable: true });
        expectNoMoney(raw());

        // The bill now converts: a complete pass writes, while Home still shows the withheld cache.
        await w.writeWidgetSnapshot(inputs({ safeToSpend: 12, accounts: undefined }));
        expectNoMoney(raw());
        // Home re-renders with the fresh data: the hero is the budget figure again.
        w.setWidgetHeroOverride('user-1', null);
        await settle();

        expect(stored().dayKey).toBe(today());
        expect(stored().safeRemaining).toBe('£12.00');
        expect(stored().safeRemaining).not.toBe('£38.20');
        expect(String(stored().safeSubline)).toContain('45.00');
    });

    it('the hero recovering while that write is still building still ends on the new figure', async () => {
        await previousSessionWroteToday();
        const w = launch();
        w.setWidgetHeroOverride('user-1', { unavailable: true });
        const slow = hold();
        mockStreak.gates.push(slow.gate);
        const pending = w.writeWidgetSnapshot(inputs({ safeToSpend: 12, accounts: undefined }));
        await Promise.resolve();
        w.setWidgetHeroOverride('user-1', null); // no inputs yet: nothing to restore from
        expectNoMoney(raw());
        slow.release();
        await pending;
        await settle();
        expect(stored().dayKey).toBe(today());
        expect(stored().safeRemaining).toBe('£12.00');
    });

    it('bills latch: the complete pass writes withheld, the clear right after restores it', async () => {
        await previousSessionWroteToday();
        const w = launch();
        w.setWidgetBillsUnresolved('user-1', true);
        // hooks/useDashboardData: writeWidgetSnapshot during the pass, then the clear.
        const pending = w.writeWidgetSnapshot(inputs({ safeToSpend: 12 }));
        w.setWidgetBillsUnresolved('user-1', false);
        await pending;
        await settle();
        expect(stored().dayKey).toBe(today());
        expect(stored().safeRemaining).toBe('£12.00');
        expect(stored().accounts[1].safeRemaining).toBe('£61.40');
    });
});

describe('account isolation', () => {
    it('after sign-out the next account\'s cold invalidation and recovery never show the previous account', async () => {
        await previousSessionWroteToday();
        launch().clearWidgetSnapshot(); // user-1 signs out
        expect(raw()).toBeNull();

        const w = launch(); // user-2 signs in on a later launch
        w.setWidgetHeroOverride('user-2', { unavailable: true });
        expectNoMoney(raw());
        expect(raw()).not.toContain('Monzo');

        await w.writeWidgetSnapshot(inputs({ userId: 'user-2', safeToSpend: 7, accounts: undefined }));
        w.setWidgetHeroOverride('user-2', null);
        await settle();
        expect(stored().safeRemaining).toBe('£7.00');
        expect(mockNative.sets.filter(s => s.key === KEY).slice(1).some(s => s.value.includes('38.20'))).toBe(false);
    });

    it('one account\'s unresolved bills never withhold another account\'s figure', async () => {
        const w = launch();
        w.setWidgetBillsUnresolved('user-1', true);
        await w.writeWidgetSnapshot(inputs({ userId: 'user-2', safeToSpend: 7, accounts: undefined }));
        expect(stored().safeRemaining).toBe('£7.00');
    });

    it('sign-out drops the bills latch and the override, so the next account starts clean', async () => {
        const w = launch();
        w.setWidgetBillsUnresolved('user-1', true);
        w.setWidgetHeroOverride('user-1', { unavailable: true });
        w.clearWidgetSnapshot();
        const sets = mockNative.sets.length;
        await w.refreshWidgetSnapshot(); // nothing withheld, no inputs: no write
        expect(mockNative.sets.length).toBe(sets);
        await w.writeWidgetSnapshot(inputs({ userId: 'user-1', safeToSpend: 9, accounts: undefined }));
        expect(stored().safeRemaining).toBe('£9.00');
    });
});
