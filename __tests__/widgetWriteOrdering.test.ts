/* eslint-disable @typescript-eslint/no-require-imports -- each launch loads the module fresh inside jest.isolateModules */
// Weekly safe-to-spend re-review of 82a45baa: widget write ordering.
//
// Before: writeWidgetSnapshot set lastInputs when its build FINISHED, and re-ran itself
// whenever the withheld state had changed meanwhile. An older £50 build that finished
// after a newer £12 recovery therefore made £50 the current inputs again and, the bills
// having just been cleared, re-ran and landed "£50.00" with today's day key.
//
// Now a calculation becomes current when the dashboard hands it over; every build takes a
// build number before its first await, and only the newest build commits. Nothing retries.
// Refreshes (eye, privacy, language, what is withheld) rebuild the newest calculation and
// never choose a figure themselves.
//
// Every build reads the logging streak once; a held gate keeps that build in flight until
// the test releases it, so the order things finish in is forced, not timed.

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

const mockStreak = { gates: [] as Promise<number>[], calls: 0 };
jest.mock('../lib/loggingStreak', () => ({
    getLoggingStreak: jest.fn(() => {
        mockStreak.calls += 1;
        return mockStreak.gates.shift() ?? Promise.resolve(6);
    }),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { localDayKey } from '../lib/localDay';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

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
const flush = async () => { for (let i = 0; i < 6; i += 1) await new Promise(r => setTimeout(r, 0)); };
const writes = (from = 0) => mockNative.sets.slice(from).filter(s => s.key === KEY).map(s => s.value);

/**
 * Start something that builds (a calculation, or a call that refreshes) with its build
 * held at the streak read. Waits until that build has actually taken the gate, so the
 * next held build cannot take it instead.
 */
async function startHeld(start: () => unknown): Promise<{ release: () => void; done: Promise<unknown> }> {
    let release!: () => void;
    mockStreak.gates.push(new Promise<number>((resolve) => { release = () => resolve(6); }));
    const before = mockStreak.calls;
    const done = Promise.resolve(start());
    for (let i = 0; i < 20 && mockStreak.calls === before; i += 1) await new Promise(r => setTimeout(r, 0));
    expect(mockStreak.calls).toBe(before + 1);
    return { release, done };
}

const inputs = (safeToSpend: number, over: Record<string, unknown> = {}) => ({
    userId: 'user-1',
    safeToSpend,
    dailyAllowance: 45,
    currencyCode: 'GBP',
    ...over,
});

/** No money anywhere in what the widget can read, and the unavailable day key. */
function expectNoMoney(json: string | null) {
    expect(json).not.toBeNull();
    expect(json).not.toMatch(/£/);
    expect(json).not.toMatch(/\d+\.\d{2}/);
    const snap = JSON.parse(json!);
    expect(snap.dayKey).toBe('unavailable');
    expect(snap.safeRemaining).toBe('');
    expect(snap.safeRemainingCompact).toBe('');
}

/** The widget shows `amount` as today's figure. */
function expectShowing(amount: string) {
    expect(stored().safeRemaining).toBe(amount);
    expect(stored().dayKey).toBe(today());
}

/** No native write from `from` on ever carried `amount` (e.g. "50.00"). */
function expectNeverWritten(amount: string, from: number) {
    for (const value of writes(from)) expect(value).not.toContain(amount);
}

beforeEach(async () => {
    mockNative.store.clear();
    mockNative.sets.length = 0;
    mockNative.removes.length = 0;
    mockNative.reloads.length = 0;
    mockStreak.gates.length = 0;
    mockStreak.calls = 0;
    setActiveTranslationLanguage('en');
    await AsyncStorage.clear();
});

describe('1. the reported sequence: delayed £50 → unavailable → newer £12 recovery → old completion', () => {
    it('the widget stays on £12.00, and a later refresh still builds from the £12 calculation', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        expectShowing('£38.20');

        const old = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        w.setWidgetBillsUnresolved('user-1', true);
        await flush();
        expectNoMoney(raw());

        await w.writeWidgetSnapshot(inputs(12));
        w.setWidgetBillsUnresolved('user-1', false);
        await flush();
        expectShowing('£12.00');
        const recoveredAt = mockNative.sets.length;

        old.release();
        await old.done;
        await flush();
        // Before the fix: "£50.00" with today's day key.
        expectShowing('£12.00');
        expect(writes(recoveredAt)).toEqual([]);

        // lastInputs was not silently replaced: a refresh still says £12.
        await w.refreshWidgetSnapshot();
        await flush();
        expectShowing('£12.00');
        expectNeverWritten('50.00', 0);
    });
});

describe('2. calculations finishing out of order, nothing withheld', () => {
    it('the newest calculation wins whichever build finishes last', async () => {
        const w = launch();
        const a = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        const b = await startHeld(() => w.writeWidgetSnapshot(inputs(30)));
        await w.writeWidgetSnapshot(inputs(12));
        expectShowing('£12.00');

        b.release();
        await b.done;
        a.release();
        await a.done;
        await flush();

        expectShowing('£12.00');
        expectNeverWritten('30.00', 0);
        expectNeverWritten('50.00', 0);
        await w.refreshWidgetSnapshot();
        expectShowing('£12.00');
    });

    it('an older build finishing first while the newer one still builds lands nothing', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        const older = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        const newer = await startHeld(() => w.writeWidgetSnapshot(inputs(12)));
        const from = mockNative.sets.length;

        older.release();
        await older.done;
        await flush();
        expect(writes(from)).toEqual([]); // the old figure never reaches the App Group
        expectShowing('£38.20');

        newer.release();
        await newer.done;
        expectShowing('£12.00');
        expectNeverWritten('50.00', 0);
    });
});

describe('3. an old calculation finishing before or after the unavailable rewrite', () => {
    it('before: it lands nothing, the rewrite lands unavailable', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        const old = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        const rewrite = await startHeld(() => w.setWidgetBillsUnresolved('user-1', true));
        expectNoMoney(raw()); // the sentinel lands at once, before any build
        const invalidatedAt = mockNative.sets.length - 1;

        old.release();
        await old.done;
        await flush();
        expectNoMoney(raw());
        rewrite.release();
        await rewrite.done;
        await flush();

        for (const value of writes(invalidatedAt)) expectNoMoney(value);
        expectNoMoney(raw());
        // The full rebuild still lists nothing spendable on a refresh either.
        await w.refreshWidgetSnapshot();
        expectNoMoney(raw());
    });

    it('after: the rewrite stands', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        const old = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        const rewrite = await startHeld(() => w.setWidgetBillsUnresolved('user-1', true));
        const invalidatedAt = mockNative.sets.length - 1;

        rewrite.release();
        await rewrite.done;
        await flush();
        old.release();
        await old.done;
        await flush();

        for (const value of writes(invalidatedAt)) expectNoMoney(value);
        expectNoMoney(raw());
    });
});

describe('4. the unavailable state toggling while a calculation builds', () => {
    it('ending available: the building calculation shows, nothing older does', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        const calc = await startHeld(() => w.writeWidgetSnapshot(inputs(12)));
        w.setWidgetBillsUnresolved('user-1', true);
        expectNoMoney(raw());
        w.setWidgetBillsUnresolved('user-1', false);
        w.setWidgetBillsUnresolved('user-1', true);
        w.setWidgetBillsUnresolved('user-1', false);
        await flush();
        expectShowing('£12.00'); // the last refresh rebuilt the newest calculation

        calc.release();
        await calc.done;
        await flush();
        expectShowing('£12.00');
        // While withheld nothing spendable was written; once released, only £12.
        expect(writes().slice(1).some(v => v.includes('38.20'))).toBe(false);
    });

    it('ending withheld: the building calculation cannot land its figure', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        const calc = await startHeld(() => w.writeWidgetSnapshot(inputs(12)));
        w.setWidgetHeroOverride('user-1', { unavailable: true });
        w.setWidgetHeroOverride('user-1', null);
        w.setWidgetHeroOverride('user-1', { unavailable: true });
        const invalidatedAt = mockNative.sets.length - 1;
        await flush();

        calc.release();
        await calc.done;
        await flush();
        for (const value of writes(invalidatedAt)) expectNoMoney(value);
        expectNoMoney(raw());
    });
});

describe('5. a newer recovery calculation still building when the older one finishes', () => {
    it('neither the old build nor the superseded recovery build lands; the newest does', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        const old = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        w.setWidgetBillsUnresolved('user-1', true);
        await flush();
        const recovery = await startHeld(() => w.writeWidgetSnapshot(inputs(12)));
        const restore = await startHeld(() => w.setWidgetBillsUnresolved('user-1', false));
        const from = mockNative.sets.length;

        old.release();
        await old.done;
        await flush();
        expect(writes(from)).toEqual([]);
        expectNoMoney(raw());

        recovery.release(); // built while withheld: superseded by the restore
        await recovery.done;
        await flush();
        expect(writes(from)).toEqual([]);

        restore.release();
        await restore.done;
        await flush();
        expectShowing('£12.00');
        expectNeverWritten('50.00', 0);
    });
});

describe('6. presentation refreshes after recovery keep the newer calculation', () => {
    async function recovered(w: WidgetModule) {
        await w.writeWidgetSnapshot(inputs(38.2));
        const old = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        w.setWidgetBillsUnresolved('user-1', true);
        await w.writeWidgetSnapshot(inputs(12));
        w.setWidgetBillsUnresolved('user-1', false);
        await flush();
        old.release();
        await old.done;
        await flush();
        expectShowing('£12.00');
    }

    it('eye toggle, private-widgets toggle, language refresh and an explicit refresh', async () => {
        const w = launch();
        await recovered(w);

        await AsyncStorage.setItem('balance_hidden', 'true');
        await w.refreshWidgetSnapshot(); // components/BalanceHeader toggleHidden
        expect(stored().safeRemaining).toBe('••••');
        expect(raw()).not.toContain('50.00');
        await AsyncStorage.setItem('balance_hidden', 'false');
        await w.refreshWidgetSnapshot();
        expectShowing('£12.00');

        await AsyncStorage.setItem('widget_private_mode', '0');
        await w.refreshWidgetSnapshot(); // app/profile/app-security
        expect(stored().privateMode).toBe(false);
        expectShowing('£12.00');

        setActiveTranslationLanguage('fr');
        await w.refreshWidgetSnapshot(); // context/LanguageContext
        expect(stored().dayKey).toBe(today());
        expect(stored().safeRemaining).toContain('12');
        // Money fields only: updatedAt is a timestamp that can contain "50".
        const { updatedAt: _t, ...french } = stored();
        expect(JSON.stringify(french)).not.toMatch(/50[.,]00/);
        expect(stored().safeRemaining).not.toContain('50');

        setActiveTranslationLanguage('en');
        await w.refreshWidgetSnapshot();
        expectShowing('£12.00');
        expectNeverWritten('50.00', 0);
    });

    it('an older refresh finishing after a newer one cannot replace what the newer one read', async () => {
        const w = launch();
        await recovered(w);
        // The health score is read before the streak, where the build is held, so the
        // older refresh really built different content from the newer one.
        await AsyncStorage.setItem('@stashai:last_health_score', '70');
        const older = await startHeld(() => w.refreshWidgetSnapshot());
        await AsyncStorage.setItem('@stashai:last_health_score', '20');
        await w.refreshWidgetSnapshot();
        expect(stored().scoreValue).toBe(20);
        const newerAt = mockNative.sets.length;

        older.release();
        await older.done;
        await flush();
        expect(stored().scoreValue).toBe(20);
        expect(writes(newerAt)).toEqual([]);
        expectShowing('£12.00');
    });
});

describe('7. repeated refreshes while the bills stay unresolved', () => {
    it('no spending figure reappears, from any refresh or any older build', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        const old = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        w.setWidgetBillsUnresolved('user-1', true);
        const invalidatedAt = mockNative.sets.length - 1;

        for (let i = 0; i < 3; i += 1) await w.refreshWidgetSnapshot();
        await AsyncStorage.setItem('balance_hidden', 'true');
        await w.refreshWidgetSnapshot();
        await AsyncStorage.setItem('balance_hidden', 'false');
        await w.refreshWidgetSnapshot();
        w.setWidgetHeroOverride('user-1', null);
        w.setWidgetAccessUnavailable(null);
        old.release();
        await old.done;
        await w.writeWidgetSnapshot(inputs(12)); // a pass that still could not resolve them
        await w.refreshWidgetSnapshot();
        await flush();

        for (const value of writes(invalidatedAt)) expectNoMoney(value);
        expectNoMoney(raw());
    });

    it('the withheld rebuild carries no bill amount either', async () => {
        const w = launch();
        const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
        const subscriptions = [{ merchant: 'Netflix', amount: 9.99, next_billing_date: due }];
        await w.writeWidgetSnapshot(inputs(38.2, { subscriptions }));
        expect(stored().nextBillAmount).toContain('9.99');

        w.setWidgetBillsUnresolved('user-1', true);
        await flush();
        expectNoMoney(raw());
        expect(stored().nextBillMerchant).toBe('');
        expect(stored().nextBillAmount).toBe('');

        w.setWidgetBillsUnresolved('user-1', false);
        await flush();
        expect(stored().nextBillAmount).toContain('9.99'); // back with the figure
    });
});

describe('8. cold launch: a prior session\'s same-day snapshot and no inputs yet', () => {
    it('invalidation is immediate, and recovery shows the newest calculation, not an older one still building', async () => {
        await launch().writeWidgetSnapshot(inputs(38.2)); // the previous session
        expectShowing('£38.20');

        const w = launch();
        const sets = mockNative.sets.length;
        w.setWidgetBillsUnresolved('user-1', true); // no inputs this session
        expect(mockNative.sets.length).toBe(sets + 1); // synchronous: no build needed
        expectNoMoney(raw());

        const old = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        await w.writeWidgetSnapshot(inputs(12));
        w.setWidgetBillsUnresolved('user-1', false);
        await flush();
        expectShowing('£12.00');
        old.release();
        await old.done;
        await flush();
        expectShowing('£12.00');
        expectNeverWritten('50.00', 0);
    });

    it('a calculation already building when the hero withholds: the sentinel is still immediate', async () => {
        await launch().writeWidgetSnapshot(inputs(38.2));
        const w = launch();
        const calc = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        w.setWidgetHeroOverride('user-1', { unavailable: true });
        expectNoMoney(raw()); // before any build finishes
        const invalidatedAt = mockNative.sets.length - 1;
        calc.release();
        await calc.done;
        await flush();
        for (const value of writes(invalidatedAt)) expectNoMoney(value);
    });
});

describe('9. sign-out and account switches during pending builds', () => {
    it('sign-out: no build or refresh of the previous account lands, and the next account\'s refresh uses its own', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2, { accounts: [{ id: 'acc-1', label: 'Monzo', amount: 61.4, currency: 'GBP' }] }));
        const calc = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        const refresh = await startHeld(() => w.refreshWidgetSnapshot());
        w.clearWidgetSnapshot();
        expect(raw()).toBeNull();

        await w.writeWidgetSnapshot(inputs(7, { userId: 'user-2' }));
        expectShowing('£7.00');
        const from = mockNative.sets.length;
        calc.release();
        refresh.release();
        await Promise.all([calc.done, refresh.done]);
        await flush();
        expect(writes(from)).toEqual([]);

        await w.refreshWidgetSnapshot();
        expectShowing('£7.00');
        expect(raw()).not.toContain('Monzo');
        expectNeverWritten('50.00', 0);
    });

    it('sign-out with builds pending and no new account: the store stays empty', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        const calc = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        const rewrite = await startHeld(() => w.setWidgetBillsUnresolved('user-1', true));
        w.clearWidgetSnapshot();
        calc.release();
        rewrite.release();
        await Promise.all([calc.done, rewrite.done]);
        await flush();
        expect(raw()).toBeNull();
        await w.refreshWidgetSnapshot(); // no inputs, nothing withheld after the wipe
        expect(raw()).toBeNull();
    });

    it('account switch without a sign-out: the previous account\'s pending build never lands', async () => {
        const w = launch();
        const prior = await startHeld(() => w.writeWidgetSnapshot(inputs(50)));
        await w.writeWidgetSnapshot(inputs(7, { userId: 'user-2' }));
        expectShowing('£7.00');
        prior.release();
        await prior.done;
        await flush();
        expectShowing('£7.00');
        // The previous account's latch does not reach the current account either.
        w.setWidgetBillsUnresolved('user-1', true);
        await flush();
        expectShowing('£7.00');
        expectNeverWritten('50.00', 0);
    });
});

describe('10. ordinary behaviour is unchanged', () => {
    it('a successful update writes and reloads; an identical one is debounced', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        expectShowing('£38.20');
        expect(writes()).toHaveLength(1);
        expect(mockNative.reloads).toHaveLength(1);

        await w.writeWidgetSnapshot(inputs(38.2));
        await w.refreshWidgetSnapshot();
        expect(writes()).toHaveLength(1);
        expect(mockNative.reloads).toHaveLength(1);

        await w.writeWidgetSnapshot(inputs(12));
        expectShowing('£12.00');
        expect(writes()).toHaveLength(2);
        expect(mockNative.reloads).toHaveLength(2);
    });

    it('withhold then recover with no race: unavailable, then the newest figure', async () => {
        const w = launch();
        await w.writeWidgetSnapshot(inputs(38.2));
        w.setWidgetBillsUnresolved('user-1', true);
        await flush();
        expectNoMoney(raw());
        await w.writeWidgetSnapshot(inputs(12));
        expectNoMoney(raw());
        w.setWidgetBillsUnresolved('user-1', false);
        await flush();
        expectShowing('£12.00');
    });

    it('a cold session that withholds nothing writes nothing', async () => {
        await launch().writeWidgetSnapshot(inputs(38.2));
        const w = launch();
        const sets = mockNative.sets.length;
        await w.refreshWidgetSnapshot();
        w.setWidgetHeroOverride('user-1', null);
        await flush();
        expect(mockNative.sets.length).toBe(sets);
        expectShowing('£38.20');
    });
});
