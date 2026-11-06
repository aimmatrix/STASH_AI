/**
 * The catch-up sheet's analytics call points (components/catchUp/CatchUpSheet.tsx -> lib/catchUpTelemetry.ts):
 * shown once per visit with how it was opened, a method per chosen way, the no-spend completion, the undo, and the
 * money summary only when it is really on screen. The adapter itself is mocked; catchUpTelemetryWiring.test.ts pins it.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));

let mockFlag = true;
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockFlag }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: true, pendingCount: 0 }) }));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
type Home = import('../hooks/useCatchUpHome').CatchUpHome;
let mockHome: Home | null = null;
jest.mock('../hooks/useCatchUpHome', () => ({ useCatchUpHomeSnapshot: () => mockHome, useCatchUpHome: () => mockHome, publishCatchUpHome: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'aaaaaaaa-0000-4000-8000-000000000001' } }) }));
jest.mock('../lib/balanceCheckIn', () => ({ fetchLastCheckInAt: jest.fn(async () => null) }));
const mockTrack = {
    trackCatchUpShown: jest.fn(),
    trackCatchUpMethod: jest.fn(),
    trackCatchUpComplete: jest.fn(),
    trackCatchUpUndo: jest.fn(),
    trackCatchUpSummaryViewed: jest.fn(),
};
jest.mock('../lib/catchUpTelemetry', () => ({
    trackCatchUpShown: (...a: unknown[]) => mockTrack.trackCatchUpShown(...a),
    trackCatchUpMethod: (...a: unknown[]) => mockTrack.trackCatchUpMethod(...a),
    trackCatchUpComplete: (...a: unknown[]) => mockTrack.trackCatchUpComplete(...a),
    trackCatchUpUndo: (...a: unknown[]) => mockTrack.trackCatchUpUndo(...a),
    trackCatchUpSummaryViewed: (...a: unknown[]) => mockTrack.trackCatchUpSummaryViewed(...a),
}));

import { CatchUpSheet, type CatchUpSheetProps } from '../components/catchUp/CatchUpSheet';
import { getCatchUpSession, openCatchUpSession, resetCatchUpSessionForTests, setCatchUpOutcome } from '../lib/catchUpSession';

const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const recordCatchUp = jest.fn();
const undoCatchUp = jest.fn();

const homeOf = (over: Partial<Home> = {}, status: Partial<Home['status']> = {}): Home => ({
    userId: U,
    status: {
        enabled: true, ready: true, today: { status: 'none', kind: null, operationId: null, noSpendSuperseded: false },
        week: {} as never, creditedDayCount: 3, declaredNoSpendDates: [], pendingCount: 0,
        recordCatchUp, undoCatchUp, supersedeNoSpendForDate: jest.fn(async () => ({ ok: true, affectedLocally: 0 })),
        refresh: jest.fn(async () => undefined), ...status,
    } as Home['status'],
    daysSinceLastCredit: 1, draftCount: 0, session: null, todayKey: '2026-11-04', ...over,
});
const props = (over: Partial<CatchUpSheetProps> = {}): CatchUpSheetProps => ({
    rows: [], scanAccess: { loading: false, canScan: true, freeLeft: 3, isPro: false, pilotMember: false },
    reminderAllowed: true, summary: { label: 'Daily Safe to Spend', amount: '£12.00' },
    onTypeSpend: jest.fn(), onUpdateBalance: jest.fn(), onImportStatement: jest.fn(), onSetReminder: jest.fn(), ...over,
});
function openSheet(surface?: 'home' | 'reminder', over: Partial<Home> = {}, status: Partial<Home['status']> = {}) {
    resetCatchUpSessionForTests();
    const session = openCatchUpSession(U, Date.now(), surface);
    mockHome = homeOf({ session, ...over }, status);
    return session;
}
const outcome = (over = {}) => ({
    kind: 'reviewed_import' as const, savedRows: 3, queuedRows: 0, unresolvedRows: 0, operationId: 'catchup:abcdefgh',
    factSynced: true, factFailed: false, txnId: null, noSpendDate: null, at: Date.now(), ...over,
});

beforeEach(() => {
    mockFlag = true; mockHome = null;
    for (const fn of Object.values(mockTrack)) fn.mockReset();
    mockPush.mockReset(); recordCatchUp.mockReset(); undoCatchUp.mockReset();
    resetCatchUpSessionForTests();
});

describe('shown', () => {
    it('is reported once when the visit opens, with how it was opened and whether a review is waiting', () => {
        const session = openSheet('reminder', { draftCount: 2 });
        const ui = render(<CatchUpSheet {...props()} />);
        expect(mockTrack.trackCatchUpShown).toHaveBeenCalledTimes(1);
        expect(mockTrack.trackCatchUpShown).toHaveBeenCalledWith({ userId: U, operationId: session.operationId, surface: 'reminder', hasDraft: true });
        // A re-render or a state change inside the same visit is not a second offer.
        mockHome = homeOf({ session, draftCount: 2 }, { creditedDayCount: 5 });
        ui.rerender(<CatchUpSheet {...props()} />);
        expect(mockTrack.trackCatchUpShown).toHaveBeenCalledTimes(1);
    });

    it('Home\'s own entry is the home surface', () => {
        openSheet();
        render(<CatchUpSheet {...props()} />);
        expect(mockTrack.trackCatchUpShown).toHaveBeenCalledWith(expect.objectContaining({ surface: 'home', hasDraft: false }));
    });

    it('is not reported while the sheet is closed', () => {
        const session = openSheet();
        mockHome = homeOf({ session: { ...session, open: false } });
        render(<CatchUpSheet {...props()} />);
        expect(mockTrack.trackCatchUpShown).not.toHaveBeenCalled();
    });
});

describe('method', () => {
    it.each([
        ['type', 'type'],
        ['no_spend', 'no_spend'],
    ])('choosing %s reports %s for this visit', async (actionId, method) => {
        const session = openSheet();
        recordCatchUp.mockResolvedValue({ ok: false, reason: 'persist_failed' });
        const ui = render(<CatchUpSheet {...props()} />);
        await act(async () => { fireEvent.press(ui.getByTestId(`catchup-action-${actionId}`)); });
        expect(mockTrack.trackCatchUpMethod).toHaveBeenCalledWith({ method, operationId: session.operationId });
    });

    it('the primary Scan a screenshot reports scan and opens the existing scanner', async () => {
        const session = openSheet();
        const ui = render(<CatchUpSheet {...props()} />);
        await act(async () => { fireEvent.press(ui.getByLabelText('Scan a screenshot')); });
        expect(mockTrack.trackCatchUpMethod).toHaveBeenCalledWith({ method: 'scan', operationId: session.operationId });
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses?from=catchup');
    });

    it('Update balance is passed through but is not a catch-up method (the adapter drops it)', async () => {
        const session = openSheet();
        const ui = render(<CatchUpSheet {...props()} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-balance')); });
        expect(mockTrack.trackCatchUpMethod).toHaveBeenCalledWith({ method: 'balance', operationId: session.operationId });
    });
});

describe('completion and undo', () => {
    it('Nothing today reports a durable no-spend completion with whether it reached the server', async () => {
        const session = openSheet();
        recordCatchUp.mockResolvedValue({ ok: true, operationId: session.operationId, synced: false, duplicate: false, fact: {} });
        const ui = render(<CatchUpSheet {...props()} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-no_spend')); });
        expect(mockTrack.trackCatchUpComplete).toHaveBeenCalledWith({
            userId: U, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: false, operationId: session.operationId, duplicate: false,
        });
    });

    it('a failed write reports no completion', async () => {
        openSheet();
        recordCatchUp.mockResolvedValue({ ok: false, reason: 'persist_failed' });
        const ui = render(<CatchUpSheet {...props()} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-no_spend')); });
        expect(mockTrack.trackCatchUpComplete).not.toHaveBeenCalled();
    });

    it('Undo reports the undone operation and its kind only once the foundation took it back', async () => {
        openSheet();
        setCatchUpOutcome(U, outcome({ kind: 'no_spend', savedRows: 0, noSpendDate: '2026-11-04' }));
        mockHome = homeOf({ session: getCatchUpSession(U) });
        undoCatchUp.mockResolvedValueOnce({ ok: false, found: false, synced: false });
        const ui = render(<CatchUpSheet {...props()} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-undo')); });
        expect(mockTrack.trackCatchUpUndo).not.toHaveBeenCalled();
        undoCatchUp.mockResolvedValueOnce({ ok: true, found: true, synced: true });
        mockHome = homeOf({ session: getCatchUpSession(U) });
        ui.rerender(<CatchUpSheet {...props()} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-undo')); });
        expect(mockTrack.trackCatchUpUndo).toHaveBeenCalledWith({ operationId: 'catchup:abcdefgh', kind: 'no_spend' });
    });
});

describe('summary viewed', () => {
    it('is reported when the money summary shows straight after a completion', () => {
        openSheet();
        setCatchUpOutcome(U, outcome());
        mockHome = homeOf({ session: getCatchUpSession(U) });
        render(<CatchUpSheet {...props()} />);
        expect(mockTrack.trackCatchUpSummaryViewed).toHaveBeenCalledTimes(1);
        expect(mockTrack.trackCatchUpSummaryViewed).toHaveBeenCalledWith({ operationId: 'catchup:abcdefgh', afterCompletion: true });
    });

    it('is not reported while the summary is still updating or unavailable', () => {
        openSheet();
        setCatchUpOutcome(U, outcome());
        mockHome = homeOf({ session: getCatchUpSession(U) });
        render(<CatchUpSheet {...props({ summary: 'updating' })} />);
        render(<CatchUpSheet {...props({ summary: null })} />);
        expect(mockTrack.trackCatchUpSummaryViewed).not.toHaveBeenCalled();
    });
});

it('flag off: nothing is reported', () => {
    mockFlag = false;
    openSheet();
    render(<CatchUpSheet {...props()} />);
    for (const fn of Object.values(mockTrack)) expect(fn).not.toHaveBeenCalled();
});
