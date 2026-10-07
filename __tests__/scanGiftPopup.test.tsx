/**
 * The one-time "you've got 1 free scan" gift popup on Home.
 *
 *  - lib/scanGiftPopup.ts: who is offered it (free, one scan left, count known)
 *    and the once-per-account seen-key, which fails closed on a storage error.
 *  - components/ScanGiftPopup.tsx: one primary action, a quiet way out, nothing
 *    drawn while hidden.
 *  - app/(tabs)/index.tsx: the dashboard shows it through the shared blocking-
 *    modal rules, stamps the key when it SHOWS, and opens the scanner on "Use".
 *  - it joins the auto-presented list that must never use a native <Modal>.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render } from '@testing-library/react-native';

const mockAsyncStorage = AsyncStorage as unknown as { getItem: jest.Mock; setItem: jest.Mock };

const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
    },
}));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));

import { ScanGiftPopup } from '../components/ScanGiftPopup';
import { hasScanToGift, hasSeenScanGift, markScanGiftSeen, scanGiftSeenKey } from '../lib/scanGiftPopup';
import { hasBlockingDashboardModal, shouldDeferSecondaryPrompts } from '../components/dashboard/dashboardModalSequence';

const source = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
});

describe('hasScanToGift', () => {
    const free = { loading: false, isPro: false, freeLeft: 1 };

    it('offers the gift to a free account with a scan left', () => {
        expect(hasScanToGift(free)).toBe(true);
    });

    it.each([
        ['Pro', { ...free, isPro: true }],
        ['still loading', { ...free, loading: true }],
        ['scan already spent', { ...free, freeLeft: 0 }],
        ['count unknown (offline, no cache)', { ...free, freeLeft: null }],
    ])('does not offer it: %s', (_label, access) => {
        expect(hasScanToGift(access)).toBe(false);
    });
});

describe('seen-key', () => {
    it('is per user', () => {
        expect(scanGiftSeenKey('a')).not.toBe(scanGiftSeenKey('b'));
    });

    it('is unseen until marked, then seen for that user only', async () => {
        expect(await hasSeenScanGift('a')).toBe(false);
        await markScanGiftSeen('a');
        expect(await hasSeenScanGift('a')).toBe(true);
        expect(await hasSeenScanGift('b')).toBe(false);
    });

    it('reads a storage failure as already seen, so nobody is shown it twice', async () => {
        mockAsyncStorage.getItem.mockRejectedValueOnce(new Error('disk'));
        expect(await hasSeenScanGift('a')).toBe(true);
    });

    it('a failed write never throws', async () => {
        mockAsyncStorage.setItem.mockRejectedValueOnce(new Error('disk'));
        await expect(markScanGiftSeen('a')).resolves.toBeUndefined();
    });
});

describe('ScanGiftPopup', () => {
    it('says one thing and offers one button', () => {
        const view = render(<ScanGiftPopup visible onUse={jest.fn()} onDismiss={jest.fn()} />);
        expect(view.getByText("You've got 1 free scan")).toBeTruthy();
        expect(view.getByText('Use my free scan')).toBeTruthy();
        expect(view.getByText('Maybe later')).toBeTruthy();
    });

    it('"Use my free scan" opens the scanner and nothing else', () => {
        const onUse = jest.fn();
        const onDismiss = jest.fn();
        const view = render(<ScanGiftPopup visible onUse={onUse} onDismiss={onDismiss} />);
        fireEvent.press(view.getByLabelText('Use my free scan'));
        expect(onUse).toHaveBeenCalledTimes(1);
        expect(onDismiss).not.toHaveBeenCalled();
    });

    it('"Maybe later", the X and the backdrop all dismiss', () => {
        const onUse = jest.fn();
        const onDismiss = jest.fn();
        const view = render(<ScanGiftPopup visible onUse={onUse} onDismiss={onDismiss} />);
        fireEvent.press(view.getByText('Maybe later'));
        fireEvent.press(view.getByLabelText('Close'));
        fireEvent.press(view.getAllByLabelText('Maybe later')[0]);
        expect(onDismiss).toHaveBeenCalledTimes(3);
        expect(onUse).not.toHaveBeenCalled();
    });

    it('draws nothing while hidden', () => {
        const view = render(<ScanGiftPopup visible={false} onUse={jest.fn()} onDismiss={jest.fn()} />);
        expect(view.queryByText("You've got 1 free scan")).toBeNull();
    });
});

describe('dashboard sequencing', () => {
    const idle = {
        tourVisible: false, whatsNewVisible: false, recapVisible: false, pmfVisible: false, paywallVisible: false,
        notifPromptVisible: false, subToastVisible: false, subModalVisible: false, billedModalVisible: false,
        firstRunHeroVisible: false,
    };

    it('while the gift is up, every other prompt waits (and it never opens over another)', () => {
        expect(hasBlockingDashboardModal({ ...idle, scanGiftVisible: true })).toBe(true);
        expect(shouldDeferSecondaryPrompts({ ...idle, scanGiftVisible: true })).toBe(true);
        expect(hasBlockingDashboardModal({ ...idle, scanGiftVisible: false })).toBe(false);
    });

    const home = source('app/(tabs)/index.tsx');
    const effectAt = home.indexOf('const scanGiftEligible = hasScanToGift(scanAccess);');
    const effect = home.slice(effectAt, home.indexOf('const closeScanGift = useCallback'));

    it('is offered only when hasScanToGift says so, and only once per account', () => {
        expect(effectAt).toBeGreaterThan(-1);
        expect(effect).toContain('!scanGiftEligible');
        expect(effect).toContain('hasSeenScanGift(userId)');
        expect(effect).toContain('void markScanGiftSeen(userId);');
    });

    it('waits behind the shared blocking rules, focus and an active app, re-checked when it opens', () => {
        expect(effect.match(/deferSecondaryPrompts\(\)/g)?.length).toBeGreaterThanOrEqual(2);
        expect(effect).toContain('isFocusedRef.current');
        expect(effect).toContain("AppState.currentState !== 'active'");
    });

    it('stamps the key when it is SHOWN, not when it is actioned', () => {
        const stamp = effect.indexOf('void markScanGiftSeen(userId);');
        const show = effect.indexOf('setScanGiftVisible(true);');
        expect(stamp).toBeGreaterThan(-1);
        expect(show).toBeGreaterThan(stamp);
    });

    it('"Use my free scan" opens the scanner, and the blocking flag is in the shared state', () => {
        expect(home).toMatch(/handleScanGiftUse[\s\S]{0,400}router\.push\('\/scan-expenses' as Href\)/);
        expect(home).toContain('scanGiftVisible: scanGiftVisibleRef.current,');
        expect(home).toContain('<ScanGiftPopup');
    });
});
