import { authenticateOwner, clearOwnerAuthentication } from '../lib/ownerAuthentication';
import fs from 'fs';
import path from 'path';

// Capturing mock (overrides the automatic no-op __mocks__ one) so the App
// Group WRITES are asserted, not just that nothing threw.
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

import {
    WIDGET_PRIVATE_MODE_KEY,
    WIDGET_REVEAL_KEY,
    WIDGET_REVEAL_SECONDS,
    clearWidgetReveal,
    getWidgetPrivateMode,
    grantWidgetReveal,
    onWidgetPrivateModeChange,
    setWidgetPrivateMode,
} from '../lib/widgetPrivacy';

const NOW = new Date(2026, 8, 12, 20, 0, 0).getTime();

beforeEach(async () => {
    clearOwnerAuthentication();
    await AsyncStorage.clear();
    setCalls.length = 0;
    removeCalls.length = 0;
    reloadCalls.length = 0;
});

describe('private-mode preference', () => {
    it('is private by default', async () => {
        expect(await getWidgetPrivateMode()).toBe(true);
    });

    it('persists, notifies subscribers, and turning OFF drops any live reveal window', async () => {
        const seen: boolean[] = [];
        const unsub = onWidgetPrivateModeChange((v) => seen.push(v));
        await setWidgetPrivateMode(true);
        expect(await getWidgetPrivateMode()).toBe(true);
        expect(await AsyncStorage.getItem(WIDGET_PRIVATE_MODE_KEY)).toBe('1');
        expect(removeCalls).toEqual([WIDGET_REVEAL_KEY]); // enabling removes old authentication too
        removeCalls.length = 0;
        reloadCalls.length = 0;

        await setWidgetPrivateMode(false);
        expect(await getWidgetPrivateMode()).toBe(false);
        // A window with nothing to gate is removed, and the widget told.
        expect(removeCalls).toEqual([WIDGET_REVEAL_KEY]);
        expect(reloadCalls).toEqual(['StashWidget']);
        expect(seen).toEqual([true, false]);
        unsub();
    });
});

describe('grantWidgetReveal — the 10-second window', () => {
    it('is a no-op (no write, no reload) while private mode is off', async () => {
        await AsyncStorage.setItem(WIDGET_PRIVATE_MODE_KEY, '0');
        expect(await grantWidgetReveal(NOW)).toBe(false);
        expect(setCalls).toEqual([]);
        expect(reloadCalls).toEqual([]);
    });

    it('writes now + WIDGET_REVEAL_SECONDS as an epoch-seconds STRING and reloads the widget', async () => {
        await setWidgetPrivateMode(true);
        setCalls.length = 0;
        reloadCalls.length = 0;
        await authenticateOwner(async () => ({ success: true }));
        expect(await grantWidgetReveal(NOW)).toBe(true);
        expect(setCalls).toHaveLength(1);
        expect(setCalls[0].key).toBe(WIDGET_REVEAL_KEY);
        // A string, not a number: the Swift side reads string(forKey:) — the
        // same setString contract as the snapshot itself.
        expect(typeof setCalls[0].value).toBe('string');
        expect(Number(setCalls[0].value)).toBe(Math.round(NOW / 1000) + WIDGET_REVEAL_SECONDS);
        expect(reloadCalls).toEqual(['StashWidget']);
    });

    it('the window is short: within the 5–10s the product asked for', () => {
        expect(WIDGET_REVEAL_SECONDS).toBeGreaterThanOrEqual(5);
        expect(WIDGET_REVEAL_SECONDS).toBeLessThanOrEqual(10);
    });

    it('clearWidgetReveal removes the key and reloads only when asked', () => {
        clearWidgetReveal(false);
        expect(removeCalls).toEqual([WIDGET_REVEAL_KEY]);
        expect(reloadCalls).toEqual([]);
        clearWidgetReveal();
        expect(reloadCalls).toEqual(['StashWidget']);
    });
});

describe('contract with lib/widgetSnapshot.ts and the Swift widget', () => {
    const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

    it('widgetPrivacy mirrors the App Group and widget kind literals exactly', () => {
        const privacy = read('lib', 'widgetPrivacy.ts');
        const snapshot = read('lib', 'widgetSnapshot.ts');
        for (const literal of ['group.com.ammadd04.stashai', 'StashWidget']) {
            expect(privacy).toContain(`'${literal}'`);
            expect(snapshot).toContain(`'${literal}'`);
        }
        // No import cycle: widgetSnapshot imports widgetPrivacy, never the reverse.
        expect(privacy).not.toMatch(/from ['"]\.\/widgetSnapshot['"]/);
        expect(snapshot).toMatch(/from ['"]\.\/widgetPrivacy['"]/);
    });

    it('the Swift widget reads the reveal key as a string, clamps it, and builds the two-entry timeline', () => {
        const swift = read('targets', 'widget', 'index.swift');
        expect(swift).toContain(`"${WIDGET_REVEAL_KEY}"`);
        expect(swift).toContain('string(forKey: REVEAL_KEY)');
        expect(swift).toContain('REVEAL_MAX_SECONDS');
        // Real figures now, masked again at the deadline.
        expect(swift).toContain('entry(now, revealed: true), entry(deadline, revealed: false)');
        // A masked private figure deep-links to the reveal route, not the hero.
        expect(swift).toContain('"widget-reveal"');
    });

    it('the Swift widget masks ONLY the money metrics under private mode', () => {
        const swift = read('targets', 'widget', 'index.swift');
        expect(swift).toContain('var isPrivate: Bool { (snapshot?.privateMode ?? false) && !revealed }');
        // The bill's merchant/amount/when are drawn straight from the snapshot
        // — no isPrivate branch guards them.
        const nextBillSmall = swift.slice(swift.indexOf('case .nextBill:\n            VStack(alignment: .leading, spacing: 0)'));
        const block = nextBillSmall.slice(0, nextBillSmall.indexOf('.padding(18)'));
        expect(block).not.toContain('isPrivate');
        expect(block).toContain('snap.nextBillMerchant');
    });

    it('only a widget tap grants a window and the vault shares authentication', () => {
        const route = read('app', 'widget-reveal.tsx');
        expect(route).toContain('grantWidgetReveal');
        expect(route).toContain('authenticateOwner');
        const vault = read('components', 'BiometricVault.tsx');
        expect(vault).toContain('authenticateOwner');
        expect(vault).not.toContain('grantWidgetReveal');
        const layout = read('app', '_layout.tsx');
        expect(layout).toContain('<Stack.Screen name="widget-reveal" />');
    });
});

it('cannot grant a reveal without recent OS authentication', async () => {
    expect(await grantWidgetReveal()).toBe(false);
    expect(setCalls).toEqual([]);
});
it('rejects a successful prompt after its two-second handoff window', async () => {
    jest.useFakeTimers();
    try {
        await authenticateOwner(async () => ({ success: true }));
        jest.advanceTimersByTime(2001);
        expect(await grantWidgetReveal()).toBe(false);
        expect(setCalls).toEqual([]);
    } finally { jest.useRealTimers(); }
});

it('routes masked bill amounts through authentication and rejects clock-skewed deadlines', () => {
    const swift = fs.readFileSync(path.join(__dirname, '..', 'targets/widget/index.swift'), 'utf8');
    expect(swift).toContain('case .nextBill: path = entry.isPrivate ? "widget-reveal" : "billing"');
    expect(swift).toContain('remaining <= REVEAL_MAX_SECONDS');
    expect(swift).not.toContain('Text(snap.nextBillAmount)');
    expect(swift).toContain('Text(billMoneyText(snap)).privacySensitive()');
});

it('does not notify a successful privacy change when persistence fails', async () => {
    await AsyncStorage.setItem(WIDGET_PRIVATE_MODE_KEY, '0');
    const listener = jest.fn();
    const unsubscribe = onWidgetPrivateModeChange(listener);
    const write = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
    try {
        await expect(setWidgetPrivateMode(true)).rejects.toThrow('disk full');
        expect(listener).not.toHaveBeenCalled();
        expect(await getWidgetPrivateMode()).toBe(false);
    } finally { write.mockRestore(); unsubscribe(); }
});
