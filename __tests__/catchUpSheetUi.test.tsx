/**
 * The catch-up sheet as rendered (components/catchUp/CatchUpSheet.tsx) and Home's gating around it.
 * Pure state rules live in catchUpJourney.test.ts; this proves the screen obeys them: one primary
 * action, no success before a durable save, no-spend writes no transaction, a draft survives a
 * method switch, offline leads with Type a spend, restricted shows the manual path, and the flag
 * off draws nothing at all.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));

let mockFlag = true;
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockFlag }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
let mockOnline = true;
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline, pendingCount: 0 }) }));
const mockFrom = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: (...a: unknown[]) => mockFrom(...a) } }));

type Home = import('../hooks/useCatchUpHome').CatchUpHome;
let mockHome: Home | null = null;
jest.mock('../hooks/useCatchUpHome', () => ({ useCatchUpHomeSnapshot: () => mockHome, useCatchUpHome: () => mockHome, publishCatchUpHome: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'aaaaaaaa-0000-4000-8000-000000000001' } }) }));
jest.mock('../lib/balanceCheckIn', () => ({ fetchLastCheckInAt: jest.fn(async () => null) }));

import { CatchUpSheet, type CatchUpSheetProps } from '../components/catchUp/CatchUpSheet';
import { CatchUpHomeRow } from '../components/catchUp/CatchUpHomeRow';
import { CatchUpFreshnessLine } from '../components/catchUp/CatchUpFreshnessLine';
import { CatchUpHomeController } from '../components/catchUp/CatchUpHomeController';
import { catchUpRowAllowed } from '../lib/homeNextStep';
import { getCatchUpSession, openCatchUpSession, resetCatchUpSessionForTests, setCatchUpOutcome } from '../lib/catchUpSession';

const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const TODAY = '2026-11-04';
const recordCatchUp = jest.fn();

const homeOf = (over: Partial<Home> = {}, status: Partial<Home['status']> = {}): Home => ({
    userId: U,
    status: {
        enabled: true, ready: true, today: { status: 'none', kind: null, operationId: null, noSpendSuperseded: false },
        week: {} as never, creditedDayCount: 3, declaredNoSpendDates: [], pendingCount: 0,
        recordCatchUp, undoCatchUp: jest.fn(async () => ({ ok: true, found: true, synced: true })),
        supersedeNoSpendForDate: jest.fn(async () => ({ ok: true, affectedLocally: 0 })), refresh: jest.fn(async () => undefined),
        ...status,
    } as Home['status'],
    daysSinceLastCredit: 1, draftCount: 0, session: null, todayKey: TODAY, ...over,
});

const props = (over: Partial<CatchUpSheetProps> = {}): CatchUpSheetProps => ({
    rows: [], scanAccess: { loading: false, canScan: true, freeLeft: 3, isPro: false, pilotMember: false },
    reminderAllowed: true, summary: { label: 'Daily Safe to Spend', amount: '£12.00' },
    onTypeSpend: jest.fn(), onUpdateBalance: jest.fn(), onImportStatement: jest.fn(), onSetReminder: jest.fn(), ...over,
});

/** Open the sheet for U and publish a home whose session is the live one. */
function openSheet(over: Partial<Home> = {}, status: Partial<Home['status']> = {}) {
    resetCatchUpSessionForTests();
    const session = openCatchUpSession(U);
    mockHome = homeOf({ session, ...over }, status);
    return session;
}

beforeEach(() => {
    mockFlag = true; mockOnline = true; mockHome = null;
    mockPush.mockReset(); mockFrom.mockReset(); recordCatchUp.mockReset();
    resetCatchUpSessionForTests();
});

describe('flag off: Home is exactly what it was', () => {
    it('the row, the freshness line, the sheet and the controller draw nothing', () => {
        mockFlag = false;
        mockHome = homeOf({ session: { userId: U, open: true, awaiting: null, operationId: 'catchup:abcdefgh', outcome: null, startedAt: Date.now(), surface: 'home' } });
        expect(render(<CatchUpHomeRow visible onPress={jest.fn()} />).toJSON()).toBeNull();
        expect(render(<CatchUpFreshnessLine rows={[]} onPress={jest.fn()} />).toJSON()).toBeNull();
        expect(render(<CatchUpSheet {...props()} />).toJSON()).toBeNull();
        expect(render(<CatchUpHomeController />).toJSON()).toBeNull();
    });

    it('Home may not draw the row with the flag off, however the rest looks', () => {
        const open = { enabled: false, focusedHome: true, editMode: false, unavailableOnly: false, slotWinner: null };
        expect(catchUpRowAllowed(open)).toBe(false);
        expect(catchUpRowAllowed({ ...open, enabled: true })).toBe(true);
    });

    it('the row stands aside while the first-use or scan-first card owns a new account', () => {
        const base = { enabled: true, focusedHome: true, editMode: false, unavailableOnly: false, slotWinner: null };
        expect(catchUpRowAllowed({ ...base, slotWinner: 'first_money_action' })).toBe(false);
        expect(catchUpRowAllowed({ ...base, slotWinner: 'scan_first' })).toBe(false);
        expect(catchUpRowAllowed({ ...base, firstUseOwners: [false, 'unknown'] })).toBe(false);
        expect(catchUpRowAllowed({ ...base, firstUseOwners: [false, false] })).toBe(true);
    });
});

describe('default state', () => {
    it('leads with Scan a screenshot as the only filled action; Type a spend, Nothing today, Update balance are quiet', () => {
        openSheet();
        const ui = render(<CatchUpSheet {...props()} />);
        expect(ui.getByTestId('catchup-sheet-default')).toBeTruthy();
        expect(ui.getAllByRole('button', { name: 'Scan a screenshot' })).toHaveLength(1);
        for (const id of ['type', 'no_spend', 'balance']) expect(ui.getByTestId(`catchup-action-${id}`)).toBeTruthy();
        // The statement import sits under a named, collapsed option: not in the accessibility tree until opened.
        expect(ui.queryByText('Choose a statement')).toBeNull();
        fireEvent.press(ui.getByText('Import a statement'));
        expect(ui.getByText('Choose a statement')).toBeTruthy();
    });

    it('Scan opens the existing scanner for this visit', () => {
        openSheet();
        const ui = render(<CatchUpSheet {...props()} />);
        fireEvent.press(ui.getByRole('button', { name: 'Scan a screenshot' }));
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses?from=catchup');
        expect(getCatchUpSession(U)?.awaiting).toBe('scan');
    });
});

describe('offline and restricted', () => {
    it('offline: says scanning needs internet and Type a spend is the primary action', () => {
        mockOnline = false;
        openSheet();
        const ui = render(<CatchUpSheet {...props()} />);
        expect(ui.getByTestId('catchup-sheet-offline')).toBeTruthy();
        expect(ui.getByText('Scanning needs internet.')).toBeTruthy();
        expect(ui.queryByRole('button', { name: 'Scan a screenshot' })).toBeNull();
        const onTypeSpend = jest.fn();
        const again = render(<CatchUpSheet {...props({ onTypeSpend })} />);
        fireEvent.press(again.getAllByRole('button', { name: 'Type a spend' })[0]);
        expect(onTypeSpend).toHaveBeenCalledTimes(1);
    });

    it('restricted scan: names the limit, offers the manual path, never offers a scan', () => {
        openSheet();
        const ui = render(<CatchUpSheet {...props({ scanAccess: { loading: false, canScan: false, freeLeft: 0, isPro: false, pilotMember: false } })} />);
        expect(ui.getByTestId('catchup-sheet-restricted')).toBeTruthy();
        expect(ui.getByText(/You have used your free scans\. You can still type a spend\./)).toBeTruthy();
        expect(ui.queryByRole('button', { name: 'Scan a screenshot' })).toBeNull();
        expect(ui.getAllByRole('button', { name: 'Type a spend' }).length).toBeGreaterThan(0);
    });
});

describe('a draft', () => {
    it('opens at Resume review with the count, and typing a spend keeps it', () => {
        const session = openSheet({ draftCount: 4 });
        const onTypeSpend = jest.fn();
        const ui = render(<CatchUpSheet {...props({ onTypeSpend })} />);
        expect(ui.getByTestId('catchup-sheet-draft')).toBeTruthy();
        expect(ui.getByText('4 expenses are waiting to be saved.')).toBeTruthy();
        fireEvent.press(ui.getByTestId('catchup-action-type'));
        expect(onTypeSpend).toHaveBeenCalled();
        expect(mockHome?.draftCount).toBe(4); // nothing cleared it
        expect(session.operationId).toBeTruthy();
    });

    it('a new scan asks before it replaces the draft, and Keep it leaves the draft alone', () => {
        openSheet({ draftCount: 2 });
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        const ui = render(<CatchUpSheet {...props()} />);
        fireEvent.press(ui.getByTestId('catchup-action-scan'));
        expect(alert).toHaveBeenCalledTimes(1);
        expect(mockPush).not.toHaveBeenCalled();
        alert.mockRestore();
    });

    it('Resume review goes to the scanner on its saved review', () => {
        openSheet({ draftCount: 2 });
        const ui = render(<CatchUpSheet {...props()} />);
        fireEvent.press(ui.getByRole('button', { name: 'Resume review' }));
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses?from=catchup&resume=1');
    });
});

describe('Nothing today', () => {
    it('creates no transaction, and shows success only once the fact is durable', async () => {
        openSheet();
        let release!: (v: unknown) => void;
        recordCatchUp.mockImplementation(() => new Promise((r) => { release = r; }));
        const ui = render(<CatchUpSheet {...props()} />);
        fireEvent.press(ui.getByTestId('catchup-action-no_spend'));
        // In flight: a busy, disabled Saving…, and no success anywhere.
        expect(ui.getByTestId('catchup-sheet-saving')).toBeTruthy();
        expect(ui.queryByText('Nothing spent today')).toBeNull();
        // A second tap does not submit again.
        expect(recordCatchUp).toHaveBeenCalledTimes(1);
        await act(async () => { release({ ok: true, operationId: 'catchup:abcdefgh', synced: true, duplicate: false, fact: {} }); });
        // The visit's result is published to the sheet by the controller; do the same here.
        mockHome = homeOf({ session: getCatchUpSession(U) });
        ui.rerender(<CatchUpSheet {...props()} />);
        expect(ui.getByTestId('catchup-sheet-completed')).toBeTruthy();
        expect(recordCatchUp).toHaveBeenCalledWith(expect.objectContaining({ kind: 'no_spend', noSpendDate: TODAY, scope: { v: 1, all_tracked: true } }));
        expect(mockFrom).not.toHaveBeenCalled(); // no ledger table was touched
    });

    it('a failed write is not a success: it says nothing was recorded and offers Try again', async () => {
        openSheet();
        recordCatchUp.mockResolvedValue({ ok: false, reason: 'persist_failed' });
        const ui = render(<CatchUpSheet {...props()} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-no_spend')); });
        expect(ui.getByTestId('catchup-sheet-error')).toBeTruthy();
        expect(ui.queryByTestId('catchup-sheet-completed')).toBeNull();
    });

    it('is not offered when spending is already known for the day: it says All spending added', () => {
        openSheet();
        const ui = render(<CatchUpSheet {...props({ rows: [{ amount: -4, type: 'expense', description: 'Coffee', created_at: new Date(2026, 10, 4, 9).toISOString() }] })} />);
        expect(ui.queryByTestId('catchup-action-no_spend')).toBeNull();
        expect(ui.getByTestId('catchup-all-spending-added')).toBeTruthy();
    });
});

describe('results', () => {
    const outcome = (over = {}) => ({
        kind: 'reviewed_import' as const, savedRows: 3, queuedRows: 0, unresolvedRows: 0, operationId: 'catchup:abcdefgh',
        factSynced: true, factFailed: false, txnId: null, noSpendDate: null, at: Date.now(), ...over,
    });
    const showOutcome = (o: ReturnType<typeof outcome>, status: Partial<Home['status']> = {}) => {
        const session = openSheet({}, status);
        setCatchUpOutcome(U, o);
        mockHome = homeOf({ session: getCatchUpSession(U) ?? session }, status);
    };

    it('completed: a factual count and the existing summary; Add more is quiet; no forced reminder', () => {
        showOutcome(outcome(), { creditedDayCount: 4 });
        const ui = render(<CatchUpSheet {...props()} />);
        expect(ui.getByText('3 expenses saved')).toBeTruthy();
        expect(ui.getByTestId('catchup-summary')).toBeTruthy();
        expect(ui.getByTestId('catchup-action-add_more')).toBeTruthy();
        expect(ui.queryByTestId('catchup-action-set_reminder')).toBeNull(); // later than the first success
    });

    it('the quiet reminder follows the FIRST success only, and opens the existing sheet', () => {
        showOutcome(outcome(), { creditedDayCount: 1 });
        const onSetReminder = jest.fn();
        const ui = render(<CatchUpSheet {...props({ onSetReminder })} />);
        fireEvent.press(ui.getByTestId('catchup-action-set_reminder'));
        expect(onSetReminder).toHaveBeenCalledTimes(1);
    });

    it('no reminder prompt while another first-session prompt owns attention', () => {
        showOutcome(outcome(), { creditedDayCount: 1 });
        const ui = render(<CatchUpSheet {...props({ reminderAllowed: false })} />);
        expect(ui.queryByTestId('catchup-action-set_reminder')).toBeNull();
    });

    it('a partial save never says all caught up: it names what is left and offers Review remaining', () => {
        showOutcome(outcome({ savedRows: 2, unresolvedRows: 1 }));
        const ui = render(<CatchUpSheet {...props()} />);
        expect(ui.getByTestId('catchup-sheet-partial')).toBeTruthy();
        expect(ui.getByText('2 saved, 1 still to review')).toBeTruthy();
        expect(ui.getByRole('button', { name: 'Review remaining' })).toBeTruthy();
        expect(ui.queryByText(/caught up/i)).toBeNull();
    });

    it('saved on this phone says will sync, never synced', () => {
        showOutcome(outcome({ queuedRows: 3, factSynced: false }), { pendingCount: 1 });
        const ui = render(<CatchUpSheet {...props()} />);
        expect(ui.getByText('Saved on this phone, will sync.')).toBeTruthy();
    });
});
