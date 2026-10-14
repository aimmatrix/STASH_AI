/**
 * The one-time "3 free scans" announcement on Home.
 *
 *  - lib/scanGiftPopup.ts: pure eligibility (scanAnnouncementFor) and the
 *    acknowledgement persistence (local first, server row, bounded retry).
 *  - components/ScanGiftPopup.tsx: one primary action, a quiet way out.
 *  - app/(tabs)/index.tsx: wiring checks (source-level; the dashboard is too big to mount).
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render } from '@testing-library/react-native';

const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
    },
}));
const mockServer: Record<string, string> = {}; // `${user}` -> reason
const mockServerCtl = { failRead: false, failWrite: false, writes: [] as Array<{ user: string; reason: string }> };
jest.mock('../lib/featureNudges', () => ({
    SCAN_ANNOUNCEMENT_NUDGE_KEY: 'scan_allowance_3_v1',
    readNudgeSeen: jest.fn(async (user: string) => (mockServerCtl.failRead ? null : user in mockServer)),
    markNudgeSeenChecked: jest.fn(async (user: string, _key: string, reason: string) => {
        if (mockServerCtl.failWrite) return false;
        mockServer[user] = reason;
        mockServerCtl.writes.push({ user, reason });
        return true;
    }),
}));
// Same translate-on-render behaviour as components/Text (string children, translate={false} opt-out).
jest.mock('../components/Text', () => {
    const RN = jest.requireActual('react-native');
    const { translateUiString } = jest.requireActual('../lib/i18n/translationStore');
    return {
        Text: ({ children, translate, ...rest }: any) => (
            <RN.Text {...rest}>{translate !== false && typeof children === 'string' ? translateUiString(children) : children}</RN.Text>
        ),
    };
});
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ScanGiftPopup } from '../components/ScanGiftPopup';
import {
    ackScanAnnouncement,
    loadScanAnnouncementAck,
    MAX_SYNC_ATTEMPTS,
    recordScanAnnouncementShown,
    scanAnnouncementFor,
    scanAnnouncementKey,
    syncPendingScanAnnouncement,
    type ScanAnnouncementAccess,
} from '../lib/scanGiftPopup';
import { hasBlockingDashboardModal, shouldDeferSecondaryPrompts } from '../components/dashboard/dashboardModalSequence';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const source = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');
const stored = (u: string) => JSON.parse(mockStorage[scanAnnouncementKey(u)] ?? 'null');

beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    for (const k of Object.keys(mockServer)) delete mockServer[k];
    mockServerCtl.failRead = false;
    mockServerCtl.failWrite = false;
    mockServerCtl.writes = [];
});

describe('scanAnnouncementFor', () => {
    const base: ScanAnnouncementAccess = { loading: false, isPro: false, freeLeft: 3, cap: 3, fromServer: true };

    it('3 of 3 left -> unlocked', () => {
        expect(scanAnnouncementFor(base, 'not_acked')).toEqual({ variant: 'unlocked', remaining: 3, cap: 3 });
    });
    it('2 and 1 left -> remaining', () => {
        expect(scanAnnouncementFor({ ...base, freeLeft: 2 }, 'not_acked')).toEqual({ variant: 'remaining', remaining: 2, cap: 3 });
        expect(scanAnnouncementFor({ ...base, freeLeft: 1 }, 'not_acked')).toEqual({ variant: 'remaining', remaining: 1, cap: 3 });
    });
    it.each([
        ['loading', { ...base, loading: true }],
        ['cache only (not from server)', { ...base, fromServer: false }],
        ['Pro (paid, promo or trial)', { ...base, isPro: true }],
        ['0 left', { ...base, freeLeft: 0 }],
        ['count unknown', { ...base, freeLeft: null }],
        ['cap unknown', { ...base, cap: null }],
        ['cap 1 (server not rolled out / guest)', { ...base, cap: 1, freeLeft: 1 }],
        ['cap 2', { ...base, cap: 2, freeLeft: 2 }],
        ['left above cap', { ...base, freeLeft: 4 }],
    ])('null: %s', (_l, access) => {
        expect(scanAnnouncementFor(access as ScanAnnouncementAccess, 'not_acked')).toBeNull();
    });
    it.each(['acked', 'unknown'] as const)('null when ack is %s', (ack) => {
        expect(scanAnnouncementFor(base, ack)).toBeNull();
    });
});

describe('acknowledgement persistence', () => {
    it('a new user is not acked; a failed server read is unknown, not acked (and not cached)', async () => {
        expect(await loadScanAnnouncementAck('a')).toBe('not_acked');
        mockServerCtl.failRead = true;
        expect(await loadScanAnnouncementAck('a')).toBe('unknown');
        expect(stored('a')).toBeNull();
    });

    it('storage unreadable -> unknown (defer)', async () => {
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('disk'));
        expect(await loadScanAnnouncementAck('a')).toBe('unknown');
    });

    it('ack writes local first, then the server row with the reason', async () => {
        await ackScanAnnouncement('a', 'acted');
        expect(stored('a')).toMatchObject({ acked: true, reason: 'acted', pendingSync: false });
        expect(mockServerCtl.writes).toEqual([{ user: 'a', reason: 'acted' }]);
        expect(await loadScanAnnouncementAck('a')).toBe('acked');
    });

    it('local ack is in place before the server write resolves', async () => {
        const seen: Array<unknown> = [];
        const nudges = jest.requireMock('../lib/featureNudges');
        nudges.markNudgeSeenChecked.mockImplementationOnce(async () => { seen.push(stored('a')); return true; });
        await ackScanAnnouncement('a', 'dismissed');
        expect(seen[0]).toMatchObject({ acked: true, pendingSync: true });
    });

    it('a tap that lands while "shown" is still being written is never lost (per-user serial queue)', async () => {
        // The "shown" read is slow; the ack happens meanwhile. Unserialized, the
        // slower "shown" write would put back acked:false.
        (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(
            (key: string) => new Promise((r) => setTimeout(() => r(mockStorage[key] ?? null), 20)),
        );
        const shown = recordScanAnnouncementShown('a');
        await ackScanAnnouncement('a', 'dismissed');
        await shown;
        expect(stored('a')).toMatchObject({ acked: true, reason: 'dismissed', shownCount: 1 });
        expect(await loadScanAnnouncementAck('a')).toBe('acked');
    });

    it('server failure keeps pendingSync and retries are bounded', async () => {
        mockServerCtl.failWrite = true;
        await ackScanAnnouncement('a', 'dismissed');
        expect(stored('a')).toMatchObject({ acked: true, pendingSync: true, syncAttempts: 1 });
        expect(await loadScanAnnouncementAck('a')).toBe('acked'); // suppressed regardless
        for (let i = 0; i < 10; i++) await syncPendingScanAnnouncement('a');
        expect(stored('a').syncAttempts).toBe(MAX_SYNC_ATTEMPTS);
        const nudges = jest.requireMock('../lib/featureNudges');
        expect(nudges.markNudgeSeenChecked).toHaveBeenCalledTimes(MAX_SYNC_ATTEMPTS);
        mockServerCtl.failWrite = false;
        await syncPendingScanAnnouncement('a'); // exhausted: no more tries
        expect(mockServer.a).toBeUndefined();
    });

    it('a later visit syncs a pending ack once the server is back', async () => {
        mockServerCtl.failWrite = true;
        await ackScanAnnouncement('a', 'dismissed');
        mockServerCtl.failWrite = false;
        await syncPendingScanAnnouncement('a');
        expect(stored('a').pendingSync).toBe(false);
        expect(mockServer.a).toBe('dismissed');
    });

    it('an ack from another device (server row) is honoured and cached', async () => {
        mockServer.a = 'dismissed';
        expect(await loadScanAnnouncementAck('a')).toBe('acked');
        expect(stored('a')).toMatchObject({ acked: true, pendingSync: false });
    });

    it('shownCount: one unanswered showing is allowed, the second auto-acks and syncs dismissed', async () => {
        await recordScanAnnouncementShown('a');
        expect(stored('a')).toMatchObject({ shownCount: 1, acked: false });
        expect(await loadScanAnnouncementAck('a')).toBe('not_acked');
        await recordScanAnnouncementShown('a');
        expect(stored('a')).toMatchObject({ shownCount: 2, acked: true, reason: 'dismissed', pendingSync: true });
        expect(await loadScanAnnouncementAck('a')).toBe('acked');
        await syncPendingScanAnnouncement('a');
        expect(mockServer.a).toBe('dismissed');
    });

    it('shownCount 2 found without ack on load is acknowledged', async () => {
        mockStorage[scanAnnouncementKey('a')] = JSON.stringify({ acked: false, shownCount: 2, pendingSync: false, syncAttempts: 0, reason: null });
        expect(await loadScanAnnouncementAck('a')).toBe('acked');
    });

    it('account A never suppresses account B', async () => {
        await ackScanAnnouncement('a', 'dismissed');
        expect(await loadScanAnnouncementAck('a')).toBe('acked');
        expect(await loadScanAnnouncementAck('b')).toBe('not_acked');
        expect(scanAnnouncementKey('a')).not.toBe(scanAnnouncementKey('b'));
    });

    it('queueing alone never writes an ack', async () => {
        await loadScanAnnouncementAck('a');
        expect(mockStorage[scanAnnouncementKey('a')]).toBeUndefined();
        expect(mockServerCtl.writes).toEqual([]);
    });
});

describe('ScanGiftPopup', () => {
    const props = { visible: true, cap: 3, onUse: jest.fn(), onDismiss: jest.fn() };

    afterEach(() => setActiveTranslationLanguage('en'));

    it('unlocked: title, body, detail, one primary button, a quiet Not now', () => {
        const view = render(<ScanGiftPopup {...props} variant="unlocked" remaining={3} />);
        expect(view.getByText('You’ve unlocked 3 free scans')).toBeTruthy();
        expect(view.getByText('Try scanning a screenshot from your bank app to add your spending without typing it all in.')).toBeTruthy();
        expect(view.getByText('3 free scans total. No card needed.')).toBeTruthy();
        expect(view.getByText('Try a scan')).toBeTruthy();
        expect(view.getByText('Not now')).toBeTruthy();
        expect(view.getAllByLabelText('Try a scan')).toHaveLength(1);
    });

    it('remaining plural and singular', () => {
        const two = render(<ScanGiftPopup {...props} variant="remaining" remaining={2} />);
        expect(two.getByText('You have 2 free scans left')).toBeTruthy();
        two.unmount();
        const one = render(<ScanGiftPopup {...props} variant="remaining" remaining={1} />);
        expect(one.getByText('You have 1 free scan left')).toBeTruthy();
    });

    it('promises no purchase, trial or price', () => {
        const view = render(<ScanGiftPopup {...props} variant="unlocked" remaining={3} />);
        const all = JSON.stringify(view.toJSON());
        expect(all).not.toMatch(/£|\$|€|trial|subscribe|upgrade|Pro\b/i);
    });

    it('Try a scan calls onUse only; Not now, X and backdrop dismiss', () => {
        const onUse = jest.fn();
        const onDismiss = jest.fn();
        const view = render(<ScanGiftPopup {...props} onUse={onUse} onDismiss={onDismiss} variant="unlocked" remaining={3} />);
        fireEvent.press(view.getByLabelText('Try a scan'));
        expect(onUse).toHaveBeenCalledTimes(1);
        expect(onDismiss).not.toHaveBeenCalled();
        fireEvent.press(view.getByText('Not now'));
        fireEvent.press(view.getByLabelText('Close'));
        fireEvent.press(view.getAllByLabelText('Not now')[0]);
        expect(onDismiss).toHaveBeenCalledTimes(3);
    });

    it('title is a header', () => {
        const view = render(<ScanGiftPopup {...props} variant="unlocked" remaining={3} />);
        expect(view.getByRole('header')).toBeTruthy();
    });

    it('renders in Dutch with translated labels', () => {
        setActiveTranslationLanguage('nl');
        const view = render(<ScanGiftPopup {...props} variant="remaining" remaining={2} />);
        expect(view.getByText('Je hebt nog 2 gratis scans')).toBeTruthy();
        expect(view.getByText('3 gratis scans in totaal. Geen kaart nodig.')).toBeTruthy();
        expect(view.getByText('Probeer een scan')).toBeTruthy();
        expect(view.getByText('Niet nu')).toBeTruthy();
        expect(view.getByLabelText('Probeer een scan')).toBeTruthy();
        expect(view.getAllByLabelText('Niet nu').length).toBeGreaterThan(0);
    });

    it('draws nothing while hidden', () => {
        const view = render(<ScanGiftPopup {...props} visible={false} variant="unlocked" remaining={3} />);
        expect(view.queryByText('You’ve unlocked 3 free scans')).toBeNull();
    });
});

describe('dashboard sequencing and wiring', () => {
    const idle = {
        tourVisible: false, whatsNewVisible: false, recapVisible: false, pmfVisible: false, paywallVisible: false,
        notifPromptVisible: false, subToastVisible: false, subModalVisible: false, billedModalVisible: false,
        firstRunHeroVisible: false,
    };

    it('while the announcement is up, every other prompt waits', () => {
        expect(hasBlockingDashboardModal({ ...idle, scanGiftVisible: true })).toBe(true);
        expect(shouldDeferSecondaryPrompts({ ...idle, scanGiftVisible: true })).toBe(true);
        expect(hasBlockingDashboardModal({ ...idle, scanGiftVisible: false })).toBe(false);
    });

    it('waits while any other auto-presented prompt is up or the notification ask is pending (day 0 decision, 15 Oct)', () => {
        const others = [
            'tourVisible', 'whatsNewVisible', 'recapVisible', 'pmfVisible', 'paywallVisible', 'notifPromptVisible',
            'subToastVisible', 'subModalVisible', 'billedModalVisible', 'firstRunHeroVisible', 'roastPromptVisible',
            'bankNamePromptVisible', 'giveawayCardVisible', 'coachPromptVisible', 'planDateSheetVisible',
            'softUpdateVisible', 'notifPromptPending',
        ] as const;
        for (const flag of others) {
            expect({ flag, defer: shouldDeferSecondaryPrompts({ ...idle, [flag]: true }) }).toEqual({ flag, defer: true });
        }
        expect(shouldDeferSecondaryPrompts(idle)).toBe(false);
    });

    const home = source('app/(tabs)/index.tsx');
    const effectAt = home.indexOf('const scanGiftPreview = scanAnnouncementFor(scanAccess');
    const effect = home.slice(effectAt, home.indexOf('const closeScanGift = useCallback'));
    const handlers = home.slice(home.indexOf('const closeScanGift = useCallback'), home.indexOf('// Once-per-release "a new version is ready" prompt. Last in line'));

    it('uses the pure eligibility, the server ack, and the attempted ref', () => {
        expect(effectAt).toBeGreaterThan(-1);
        expect(effect).toContain('loadScanAnnouncementAck(userId)');
        expect(effect).toContain('scanAnnouncementFor(scanGiftAccessRef.current, ack)');
        expect(effect).toContain('scanGiftAttemptedUserRef.current === userId');
        expect(home).not.toContain('markScanGiftSeen');
    });

    it('never announces to an account this device last knew as Pro (a failed entitlement refresh reads as free)', () => {
        expect(effect).toContain('if (await readLastKnownPro(userId)) return;');
        expect(effect.indexOf('readLastKnownPro(userId)')).toBeLessThan(effect.indexOf('setScanGiftVisible(true);'));
    });

    it('waits behind blocking rules, focus and an active app; shown-count only once visible', () => {
        expect(effect.match(/deferSecondaryPrompts\(\)/g)?.length).toBeGreaterThanOrEqual(2);
        expect(effect).toContain('isFocusedRef.current');
        expect(effect).toContain("AppState.currentState !== 'active'");
        expect(effect.indexOf('setScanGiftVisible(true);')).toBeLessThan(effect.indexOf('recordScanAnnouncementShown(userId)'));
    });

    it('Try a scan: double-tap guard, ack acted, one push', () => {
        expect(handlers).toContain('if (scanGiftActedRef.current) return;');
        expect(handlers).toContain("ackScanAnnouncement(user.id, 'acted')");
        expect(handlers).toContain("ackScanAnnouncement(user.id, 'dismissed')");
        expect(handlers.match(/router\.push\('\/scan-expenses' as Href\)/g)).toHaveLength(1);
        expect(home).toContain('scanGiftVisible: scanGiftVisibleRef.current,');
    });
});
