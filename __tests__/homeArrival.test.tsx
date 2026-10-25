/**
 * Home's arrival with a free Pro start pending (BUILD-SPEC H1 and H2; GAP O-G05,
 * O-G06, P-G06, P-G07, P-G14).
 *
 * The dashboard is too big to mount (see scanGiftPopup.test.tsx), so this test
 * runs the REAL pieces Home composes in the order Home composes them: the access
 * arrival hook (hooks/useHomeAccessArrival.ts), the real status banner, the real
 * first-use hook and card, and the real plan Pro section. Only the access
 * provider's facts (phase, armed, pending, failed) and the screen's focus are
 * driven by the test. The first-use card is HELD while the account is eligible or
 * has not started (F1), so while the start is armed, pending or failed the start
 * banner is the one primary action. A source-level check pins that Home hands the
 * two holds to the shared predicates of the three prompts that must wait (plan Pro
 * card, scan-gift popup, notification pre-prompt; lib/access/homePromptHolds.ts,
 * truth-tabled in homePromptHolds.test.ts) and that nothing else in Home opens
 * the notice.
 */

import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AppState } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => ({ isRtl: false, language: 'en' }) }));
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (fn: () => void) => { const R = jest.requireActual('react'); R.useEffect(fn, [fn]); },
}));
jest.mock('../components/dashboard/RemindersOffBanner', () => ({ readNotificationAsk: async () => 'ask' }));
jest.mock('../lib/loggingReminder', () => ({ loadLoggingReminder: async () => null }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../hooks/useAccessOffer', () => ({ useAccessOffer: () => ({ status: 'unavailable' }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: false }), openGlobalPaywall: jest.fn() }));
jest.mock('../lib/promo', () => ({ isPromoWindowActive: () => false, promoPhase: () => 'over' }));
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: async () => ({ customerInfo: null, expiresAt: null }),
    // An annual price exists, so the plan Pro card WOULD draw if Home did not hold it.
    getCurrentOffering: async () => ({ availablePackages: [{ packageType: 'ANNUAL', identifier: 'annual', product: { identifier: 'annual', priceString: '£39.99' } }] }),
}));

// The access facts the provider would publish; the test changes them between renders.
const mockOpenStart = jest.fn();
const mockRefresh = jest.fn(async () => {});
type Facts = { enabled: boolean; phase: string; autoStartArmed: boolean; startPending: boolean; startFailed: boolean };
let mockFacts: Facts;
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        ...mockFacts,
        grant: null,
        state: { grantHours: 336, enforcementEnabled: true, experiment: null },
        openStart: (...a: unknown[]) => mockOpenStart(...a),
        refresh: () => mockRefresh(),
        serverNow: () => Date.parse('2026-10-23T12:00:00Z'),
    }),
}));

import { AccessStatusBanner } from '../components/access/AccessStatusBanner';
import { FirstMoneyActionCard } from '../components/plan/FirstMoneyActionCard';
import { PlanHomeSection } from '../components/plan/PlanHomeSection';
import { useAccess } from '../context/accessValue';
import {
    ARRIVAL_DELAY_MS,
    arrivalReadKey,
    arrivalStampKey,
    holdsUpsells,
    resetHomeArrivalSession,
    SAVED_NOTICE_ARRIVAL_DELAY_MS,
    useHomeAccessArrival,
} from '../hooks/useHomeAccessArrival';
import { firstUseHeldForPilot, useFirstUse } from '../hooks/useFirstUse';
import { markPlanHome } from '../lib/plan/planHome';

const NOW = Date.parse('2026-10-23T12:00:00Z');
const noop = () => undefined;
const READY = { status: 'ready' as const, flow: 'vnext' as const, kind: 'estimate' as const, daily: 20, billsUnknown: false, estimatedBills: false };

let mockFocused = true;
let mockBlocking = false;
let probe: { holdUpsells: boolean; firstUseMayShow: boolean } = { holdUpsells: false, firstUseMayShow: false };

/** What Home renders at the top, in Home's order: banner, plan Pro section, the first-use card. */
function HomeTop({ blocking }: { blocking: () => boolean }) {
    const access = useAccess();
    const firstUse = useFirstUse({
        userId: 'u1', plan: READY, isOnline: true, scan: { loading: false, canScan: true },
        pilotHold: firstUseHeldForPilot(access), loggedSince: 0, now: () => NOW,
    });
    const { holdUpsells } = useHomeAccessArrival({
        userId: 'u1', access, isFocused: mockFocused, hasBlockingModal: blocking,
        delayMs: firstUse.savedNotice ? SAVED_NOTICE_ARRIVAL_DELAY_MS : ARRIVAL_DELAY_MS,
    });
    // The two prompts that must wait read exactly these two values in Home.
    probe = { holdUpsells, firstUseMayShow: firstUse.eligible !== false };
    return (
        <>
            <AccessStatusBanner />
            {!holdUpsells ? <PlanHomeSection planStatus="ready" /> : null}
            {firstUse.eligible === true ? (
                <FirstMoneyActionCard
                    mode={firstUse.mode} savedNotice={firstUse.savedNotice} action={firstUse.action}
                    freeScansLabel={null} reminderAsk={firstUse.reminderAsk} reminderAnswered={firstUse.reminderAnswered} reminderTimeLabel={null}
                    onScan={noop} onManual={noop} onSeeScanAccess={noop} onSetReminder={noop} onReminderNotNow={noop} onOpenSettings={noop} onDismiss={noop}
                />
            ) : null}
        </>
    );
}

const flat = (el: { props: { style?: unknown } }): Record<string, unknown> => Object.assign({}, ...[el.props.style].flat(Infinity).filter(Boolean));
/** Buttons Home paints in the Pro-green fill: the "one primary" count. */
const filledGreenButtons = () => screen.queryAllByRole('button').filter((b) => /^#10b981$/i.test(String(flat(b).backgroundColor ?? '')));

const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const advance = async (ms: number) => { await settle(); await act(async () => { jest.advanceTimersByTime(ms); }); await settle(); };
const arrive = (blocking: () => boolean = () => mockBlocking) => render(<HomeTop blocking={blocking} />);

beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    await AsyncStorage.clear();
    resetHomeArrivalSession();
    mockFocused = true;
    mockBlocking = false;
    mockFacts = { enabled: true, phase: 'eligible', autoStartArmed: true, startPending: false, startFailed: false };
    // A plan the vNext onboarding just saved (two hours ago): the first-use card is eligible.
    await markPlanHome({ userId: 'u1', endDate: '2026-11-02', dateMode: 'date', savedAt: '2026-10-23T10:00:00.000Z', flow: 'vnext' });
});
afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

describe('H1 arrival: first-use eligible and the free-Pro start armed', () => {
    it('holds the first-use card (no filled button competes), opens the notice once, and holds the gift popup, pre-prompt and plan Pro ask', async () => {
        arrive();
        await settle();
        await act(async () => { jest.advanceTimersByTime(50); });
        await settle();

        // F1: the card is held while the start is armed, so it cannot tell the person anything about scans,
        // and no filled button competes with the notice that is about to open. No green "Start my free Pro"
        // card either (the automatic start is on its way), and no plan Pro ask.
        expect(screen.queryByTestId('first-use-scan')).toBeNull();
        expect(screen.queryByTestId('first-money-action-card')).toBeNull();
        expect(screen.queryByTestId('access-banner-start')).toBeNull();
        expect(screen.queryByText('Keep your plan current with Pro')).toBeNull();
        expect(filledGreenButtons()).toHaveLength(0);

        // The two prompts that wait read exactly these: the card may still show (it is held, not gone) AND
        // the start is armed.
        expect(probe).toEqual({ holdUpsells: true, firstUseMayShow: true });

        // The notice opens once, after the beat Home gives its number.
        expect(mockOpenStart).not.toHaveBeenCalled();
        await advance(ARRIVAL_DELAY_MS);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
        expect(mockOpenStart).toHaveBeenCalledWith('home_first_visit');

        // Coming back to Home (still armed, e.g. the notice was swiped away) does not reopen it this session.
        await advance(ARRIVAL_DELAY_MS * 5);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
        expect(filledGreenButtons()).toHaveLength(0);
    });

    it('once the free Pro is active the first-use card appears, with its scan as the one filled button', async () => {
        const ui = arrive();
        await advance(ARRIVAL_DELAY_MS);
        expect(screen.queryByTestId('first-use-scan')).toBeNull();
        mockFacts = { ...mockFacts, phase: 'active', autoStartArmed: false };
        ui.rerender(<HomeTop blocking={() => mockBlocking} />);
        await settle();
        expect(await screen.findByTestId('first-use-scan')).toBeTruthy();
        expect(filledGreenButtons()).toHaveLength(1);
        expect(probe).toEqual({ holdUpsells: false, firstUseMayShow: true });
    });

    it('waits an extra beat on the visit that says "Plan saved." so the drawn check finishes first', async () => {
        const { updateFirstUse } = jest.requireActual('../lib/plan/firstUse') as typeof import('../lib/plan/firstUse');
        await updateFirstUse('u1', { savedNoticePending: true });
        arrive();
        await advance(ARRIVAL_DELAY_MS + 100);
        expect(mockOpenStart).not.toHaveBeenCalled();
        await advance(SAVED_NOTICE_ARRIVAL_DELAY_MS - ARRIVAL_DELAY_MS);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
    });

    it('does not open while Home is not focused (P-G06), and opens when it is back', async () => {
        mockFocused = false;
        const ui = arrive();
        await advance(ARRIVAL_DELAY_MS * 3);
        expect(mockOpenStart).not.toHaveBeenCalled();
        mockFocused = true;
        ui.rerender(<HomeTop blocking={() => mockBlocking} />);
        await advance(ARRIVAL_DELAY_MS);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
    });

    it('does not open while the app is in the background, and opens when it comes back', async () => {
        let listener: ((s: string) => void) | undefined;
        jest.spyOn(AppState, 'addEventListener').mockImplementation(((_t: string, cb: (s: string) => void) => { listener = cb; return { remove: jest.fn() }; }) as never);
        // jest's AppState has no currentState of its own; define it for this test only.
        let current = 'background';
        Object.defineProperty(AppState, 'currentState', { configurable: true, get: () => current });
        arrive();
        await advance(ARRIVAL_DELAY_MS * 3);
        expect(mockOpenStart).not.toHaveBeenCalled();
        current = 'active';
        await act(async () => { listener?.('active'); });
        await advance(ARRIVAL_DELAY_MS);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
    });

    it('waits for another dashboard modal and then opens', async () => {
        mockBlocking = true;
        const blocked = () => mockBlocking;
        const ui = arrive(blocked);
        await advance(ARRIVAL_DELAY_MS * 3);
        expect(mockOpenStart).not.toHaveBeenCalled();
        // A notice that could not show is never stamped as shown.
        expect(await AsyncStorage.getItem(arrivalStampKey('u1'))).toBeNull();
        mockBlocking = false;
        // Home's callback changes identity when a modal closes: that is what re-runs the effect.
        ui.rerender(<HomeTop blocking={() => mockBlocking} />);
        await advance(ARRIVAL_DELAY_MS);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
    });

    it('does not open a second time for the same account in one session, but a member who has not started is armed too', async () => {
        mockFacts = { ...mockFacts, phase: 'not_started' };
        arrive();
        await advance(ARRIVAL_DELAY_MS);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
    });

    it('stamps access:offer-autoshown only when the notice reaches a terminal state (P-G07)', async () => {
        const ui = arrive();
        await advance(ARRIVAL_DELAY_MS);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
        // The notice is on screen and the start is still armed: not stamped.
        expect(await AsyncStorage.getItem(arrivalStampKey('u1'))).toBeNull();
        // The start worked: the phase left eligible.
        mockFacts = { ...mockFacts, phase: 'active', autoStartArmed: false };
        ui.rerender(<HomeTop blocking={() => mockBlocking} />);
        await settle();
        expect(await AsyncStorage.getItem(arrivalStampKey('u1'))).not.toBeNull();
    });

    it('a failed start is terminal too: the green card shows and the next session retries once as home_retry', async () => {
        const ui = arrive();
        await advance(ARRIVAL_DELAY_MS);
        mockFacts = { ...mockFacts, autoStartArmed: false, startFailed: true };
        ui.rerender(<HomeTop blocking={() => mockBlocking} />);
        await settle();
        expect(await AsyncStorage.getItem(arrivalStampKey('u1'))).not.toBeNull();
        // The fallback card is the way in now, and the upsells are no longer held back. The first-use card stays held
        // (F1): the start card is the ONE filled button, and nothing tells a not-started member their scans ran out.
        expect(screen.getByTestId('access-banner-start')).toBeTruthy();
        expect(probe.holdUpsells).toBe(false);
        expect(probe.firstUseMayShow).toBe(true);
        expect(screen.queryByTestId('first-money-action-card')).toBeNull();
        expect(screen.queryByText("You've used your free scans. Typing an expense is free and works offline.")).toBeNull();
        expect(filledGreenButtons()).toHaveLength(1);
        expect(filledGreenButtons()[0].props.testID).toBe('access-banner-start-cta');
        ui.unmount();

        // A new app session: eligible again (the failure flag is per session), stamp present.
        resetHomeArrivalSession();
        mockOpenStart.mockClear();
        mockFacts = { ...mockFacts, autoStartArmed: true, startFailed: false };
        arrive();
        await advance(ARRIVAL_DELAY_MS);
        expect(mockOpenStart).toHaveBeenCalledTimes(1);
        expect(mockOpenStart).toHaveBeenCalledWith('home_retry');
    });

    it('re-reads access once on the first Home arrival for the account, never again', async () => {
        const ui = arrive();
        await settle();
        expect(mockRefresh).toHaveBeenCalledTimes(1);
        expect(await AsyncStorage.getItem(arrivalReadKey('u1'))).not.toBeNull();
        ui.unmount();
        // Same session, then a new session: the stored marker keeps it to once per account.
        arrive();
        resetHomeArrivalSession();
        arrive();
        await settle();
        expect(mockRefresh).toHaveBeenCalledTimes(1);
    });

    it('does nothing at all when the pilot is off', async () => {
        mockFacts = { enabled: false, phase: 'not_in_pilot', autoStartArmed: false, startPending: false, startFailed: false };
        arrive();
        await advance(ARRIVAL_DELAY_MS * 3);
        expect(mockOpenStart).not.toHaveBeenCalled();
        expect(mockRefresh).not.toHaveBeenCalled();
        expect(probe.holdUpsells).toBe(false);
    });
});

describe('H2 no transient Pro upsell while the access answer is not final', () => {
    it('holds the plan Pro ask while the first read is running and releases it when the answer is no pilot', async () => {
        mockFacts = { enabled: true, phase: 'loading', autoStartArmed: false, startPending: true, startFailed: false };
        const ui = arrive();
        await advance(100);
        expect(probe.holdUpsells).toBe(true);
        expect(screen.queryByText('Keep your plan current with Pro')).toBeNull();

        mockFacts = { enabled: true, phase: 'not_in_pilot', autoStartArmed: false, startPending: false, startFailed: false };
        ui.rerender(<HomeTop blocking={() => mockBlocking} />);
        await advance(100);
        expect(probe.holdUpsells).toBe(false);
        expect(await screen.findByText('Keep your plan current with Pro')).toBeTruthy();
    });

    it('holds while a not-decided answer is being asked again (startPending), with the phase still on legacy rules', async () => {
        mockFacts = { enabled: true, phase: 'not_in_pilot', autoStartArmed: false, startPending: true, startFailed: false };
        arrive();
        await advance(100);
        expect(probe.holdUpsells).toBe(true);
        expect(screen.queryByText('Keep your plan current with Pro')).toBeNull();
    });

    it('holdsUpsells is a pure function of the access facts', () => {
        const base = { enabled: true, phase: 'not_in_pilot' as const, startPending: false, autoStartArmed: false };
        expect(holdsUpsells(base)).toBe(false);
        expect(holdsUpsells({ ...base, phase: 'loading' })).toBe(true);
        expect(holdsUpsells({ ...base, startPending: true })).toBe(true);
        expect(holdsUpsells({ ...base, autoStartArmed: true, phase: 'eligible' })).toBe(true);
        expect(holdsUpsells({ ...base, enabled: false, startPending: true, autoStartArmed: true })).toBe(false);
    });
});

describe('Home wiring (source level; the dashboard is too big to mount)', () => {
    const home = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');

    /** The `useEffect(` that contains `marker`, through its dependency array. */
    function effectContaining(marker: string): string {
        const at = home.indexOf(marker);
        expect(at).toBeGreaterThan(-1);
        const start = home.lastIndexOf('useEffect(', at);
        const end = home.indexOf('\n  }, [', at);
        return home.slice(start, home.indexOf(']);', end) + 3);
    }

    it('runs the arrival hook once, and nothing else in Home opens the start notice', () => {
        expect(home.match(/useHomeAccessArrival\(/g)).toHaveLength(1);
        expect(home.match(/openStart\(/g) ?? []).toHaveLength(0);
        expect(home).not.toContain('accessStartRetriedThisSession');
        expect(home).not.toContain('access:offer-autoshown');
    });

    it('feeds the hook Home\'s own focus, modal check and a longer beat for the "Plan saved." visit', () => {
        const call = home.slice(home.indexOf('useHomeAccessArrival({'), home.indexOf('useHomeAccessArrival({') + 400);
        expect(call).toContain('isFocused,');
        expect(call).toContain('hasBlockingModal: hasBlockingDashboardModal');
        expect(call).toContain('firstUse.savedNotice ? SAVED_NOTICE_ARRIVAL_DELAY_MS : ARRIVAL_DELAY_MS');
    });

    it.each([
        ['the notification pre-prompt queue', 'notifPrePromptMayQueue({'],
        ['the notification pre-prompt show', 'notifPrePromptMayShow({'],
        ['the scan-gift popup', 'scanGiftMayEvaluate({'],
    ])('%s asks the shared predicate with both holds and re-runs when either changes', (_name, marker) => {
        const effect = effectContaining(marker);
        const call = effect.slice(effect.indexOf(marker), effect.indexOf('})', effect.indexOf(marker)));
        // The decision is lib/access/homePromptHolds.ts (truth-tabled in homePromptHolds.test.ts): Home must hand it both facts.
        expect(call).toContain('firstUseMayShow');
        expect(call).toContain('holdUpsells');
        expect(effect).toMatch(/\[[^\]]*holdUpsells[^\]]*\]\);$/);
        expect(effect).toMatch(/\[[^\]]*firstUseMayShow[^\]]*\]\);$/);
    });

    it('holds the first-use card while the free-Pro start owns Home (F1) and feeds the hook the pilot facts', () => {
        expect(home).toContain('const firstUsePilotHold = firstUseHeldForPilot(access);');
        const call = home.slice(home.indexOf('const firstUse = useFirstUse({'), home.indexOf('const firstUseActive'));
        expect(call).toContain('pilotHold: firstUsePilotHold');
        expect(call).toContain('pilotMember: scanAccess.pilotMember');
        // useAccess() is read before the hook that needs it.
        expect(home.indexOf('const access = useAccess();')).toBeLessThan(home.indexOf('const firstUse = useFirstUse({'));
    });

    it('holds the plan Pro section (PlanHomeSection) on the same flag', () => {
        expect(home).toMatch(/\{user && !holdUpsells && \(!focusedHome \|\| \(proBannerMeasured && !proBannerShown\)\) \? <PlanHomeSection/);
    });
});
