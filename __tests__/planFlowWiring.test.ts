/**
 * Source guards on components/onboarding/plan/PlanOnboardingFlow.tsx for the
 * v6 flow (UK activation, 23 Sep 2026). The flow is one large component wired
 * to AsyncStorage, Supabase, the photo picker and three auth providers, so
 * these pin the few orderings that broke, or would break, silently:
 *
 *  - Phase 0.5: onboarding_step_viewed used to fire from goTo() with index 0,
 *    so only Back was counted. It now fires from ONE effect keyed on the
 *    draft's screen.
 *  - handleBeforeAuth persists autoSaveOnSignIn, so the plan saves after
 *    Apple/Google sign-in even if the navigator remounted in between.
 *  - The spend scan mints its session BEFORE the picker opens.
 *  - A statement scan refused as pro_required never opens a paywall before
 *    there is an account.
 *  - runSave hands savePlan every spend id ever sent, so a retry can delete
 *    rows the student removed after a failed first save.
 *
 * The second half renders the real flow with its storage, scan, save and auth
 * seams mocked, and checks what the student actually gets: which scan outcomes
 * use up the free scan, that a stray backdrop tap never loses scanned rows,
 * that a scan still starting is dropped when the student moves on, that
 * Nothing yet and a typed spend reach the reveal, that "Not sure?" moves on
 * to the spend step, and that a draft saved before Apple/Google sign-in saves
 * itself when the real session lands.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { PlanOnboardingFlow, __resetPlanScreenTracking } from '../components/onboarding/plan/PlanOnboardingFlow';
import type { PlanDraft } from '../components/onboarding/plan/types';
import { emptyDraft } from '../lib/plan/planDraft';
import { addDaysIso, todayIso } from '../lib/plan/planMath';
import type { ScannedTransaction } from '../lib/scanParsing';

const mockRead = jest.fn();
const mockWrite = jest.fn(async (_draft: unknown) => {});
// The Welcome (imported by the flow) paints a gradient; expo-linear-gradient cannot load in this harness.
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('../lib/plan/planDraft', () => ({
    ...jest.requireActual('../lib/plan/planDraft'),
    readPlanDraft: () => mockRead(),
    writePlanDraft: (draft: unknown) => mockWrite(draft),
    clearPlanDraft: async () => {},
}));
const mockPrepare = jest.fn();
const mockPick = jest.fn();
const mockScanSpend = jest.fn();
jest.mock('../lib/plan/spendScan', () => ({
    prepareSpendScan: () => mockPrepare(),
    pickSpendScreenshots: () => mockPick(),
    scanSpendScreenshots: (...args: unknown[]) => mockScanSpend(...args),
}));
const mockDeleteCopies = jest.fn(async (_uris: readonly unknown[]) => {});
jest.mock('../lib/scanTransactions', () => ({
    deletePickerCacheCopies: (uris: readonly unknown[]) => mockDeleteCopies(uris),
}));
jest.mock('../lib/plan/statementScan', () => ({
    ensureScanSession: jest.fn(async () => {}),
    pickStatementFiles: jest.fn(async () => null),
    scanStatements: jest.fn(),
}));
// The swipe variant's deck: haptics and gestures only run natively.
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('react-native-gesture-handler', () => {
    const builder: object = new Proxy({}, { get: () => () => builder });
    return { Gesture: { Pan: () => builder }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
// The swipe variant's flag (lib/featureFlags needs expo-constants, which this harness cannot load).
let mockSwipeFlag = false;
jest.mock('../lib/featureFlags', () => ({ isSwipeOnboardingEnabled: () => mockSwipeFlag }));
const mockSavePlan = jest.fn();
jest.mock('../lib/plan/planPersist', () => ({ savePlan: (...args: unknown[]) => mockSavePlan(...args) }));
let mockSession: unknown = null;
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ session: mockSession, signUp: jest.fn(), signInWithApple: jest.fn(), signInWithGoogle: jest.fn() }),
}));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }));
const mockAnalytics: Record<string, jest.Mock> = {};
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, {
        get: (_target, key: string) => (mockAnalytics[key] ??= jest.fn()),
    }),
    markActivatedOnce: (...args: unknown[]) => mockMarkActivated(...args),
}));
const mockMarkActivated = jest.fn(async (..._args: unknown[]) => {});
const mockBumpStreak = jest.fn(async (..._args: unknown[]) => {});
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: (...args: unknown[]) => mockBumpStreak(...args) }));
jest.mock('../lib/timezoneSync', () => ({ getDeviceTimezone: () => 'Europe/London' }));
jest.mock('../lib/regionDetector', () => ({ detectDefaultCurrency: () => ({ code: 'GBP', symbol: '£' }) }));
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { signOut: jest.fn(async () => ({ error: null })), resend: jest.fn(async () => ({ error: null })) } },
}));
jest.mock('../lib/referral', () => ({ getPendingReferralCode: async () => null, capturePendingReferralCode: jest.fn() }));
jest.mock('../components/CreatorPromoCard', () => ({ CreatorPromoCard: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({
    AppleAuthenticationButton: () => null,
    AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' },
    AppleAuthenticationButtonStyle: { WHITE: 'WHITE' },
}));

const source = readFileSync(join(__dirname, '../components/onboarding/plan/PlanOnboardingFlow.tsx'), 'utf8');

/** The text of a `const name = useCallback(...)` block up to the next top-level const. */
function block(name: string): string {
    const start = source.indexOf(`const ${name} = useCallback`);
    expect(start).toBeGreaterThan(-1);
    const rest = source.slice(start);
    const end = rest.indexOf('\n    const ', 1);
    return end === -1 ? rest : rest.slice(0, end);
}

describe('PlanOnboardingFlow wiring', () => {
    it('counts screens from one effect keyed on the draft screen, never from goTo', () => {
        expect(block('goTo')).not.toMatch(/Analytics\./);
        expect(source).toMatch(/Analytics\.onboardingStepViewed\(\{\s*step: s,\s*index: swipeV3 \? \(HABIT_SCREEN_ORDER/);
        expect(source).toMatch(/\}, \[draft\?\.screen, swipeV3, vnext\]\);/);
        // Only the one call site: a second one would double-count.
        expect(source.match(/Analytics\.onboardingStepViewed\(/g)).toHaveLength(1);
    });

    it('persists autoSaveOnSignIn before opening sign-in, and the auto-save effect honours it', () => {
        const beforeAuth = block('handleBeforeAuth');
        expect(beforeAuth).toMatch(/writePlanDraft\(\{\s*\.\.\.draft,\s*screen: 'save',\s*autoSaveOnSignIn: true\s*\}\)/);
        expect(beforeAuth).toContain('patch({ autoSaveOnSignIn: true })');
        expect(source).toContain('!draft.autoSaveOnSignIn && !pendingAutoSave.current) return;');
    });

    it('mints the scan session before the picker opens', () => {
        const scan = block('runSpendScan');
        const prepare = scan.indexOf('prepareSpendScan()');
        const pick = scan.indexOf('pickSpendScreenshots()');
        expect(prepare).toBeGreaterThan(-1);
        expect(pick).toBeGreaterThan(prepare);
        // …and the draft is on disk before either, in case the app is killed behind the picker.
        expect(scan.indexOf('writePlanDraft(draft)')).toBeLessThan(prepare);
    });

    it('never opens a paywall for a pre-account statement scan', () => {
        const scan = block('runScan');
        const branch = scan.slice(scan.indexOf("case 'pro_required'"), scan.indexOf("case 'busy'"));
        expect(branch).toMatch(/is_anonymous === true/);
        expect(branch.indexOf('if (anon)')).toBeGreaterThan(-1);
        expect(branch.indexOf('if (anon)')).toBeLessThan(branch.indexOf('openGlobalPaywall'));
        // `isAnonymous` is declared below runScan; naming it in the deps would be a TDZ crash.
        expect(scan).not.toMatch(/isAnonymous/);
        expect(scan).toMatch(/\}, \[draft, today, session\]\);/);
    });

    it('hands savePlan every spend id ever sent', () => {
        const save = block('runSave');
        expect(save).toContain('spendIdsSent: sent');
        expect(save).toMatch(/savePlan\(userId, toSave,/);
        expect(save).not.toMatch(/savePlan\(userId, draft,/);
    });

    it('never pays a referrer from onboarding spends (D11)', () => {
        expect(source).not.toMatch(/claimReferrerRewardOnce/);
    });

    it('keeps the order other guards slice on', () => {
        expect(source.indexOf('const handleLogIn')).toBeLessThan(source.indexOf('const handleBeforeAuth'));
        expect(source).toContain('const runSave = useCallback');
    });
});

/* ------------------------------------------------------------------ behaviour */

const TODAY = todayIso();

function storedDraft(over: Partial<PlanDraft> = {}): PlanDraft {
    return {
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
        screen: 'spend',
        balanceText: '280',
        endDate: addDaysIso(TODAY, 28),
        dateMode: 'date',
        ...over,
    };
}

function scannedRow(over: Partial<ScannedTransaction> = {}): ScannedTransaction {
    return {
        id: 'r1', merchant: 'Pret', amount: 5.2, direction: 'expense', dateISO: TODAY, category: 'Food',
        confidence: 0.9, duplicate: false, duplicateReason: null, similarTo: null, isSubscription: false, suggestedCycle: null, ...over,
    };
}

/** The draft the flow last handed to storage. */
function lastWritten(): PlanDraft {
    const calls = mockWrite.mock.calls;
    return calls[calls.length - 1][0] as PlanDraft;
}

async function renderFlow(draft: PlanDraft, onComplete = jest.fn()) {
    mockRead.mockResolvedValue(draft);
    const ui = render(React.createElement(PlanOnboardingFlow, { onComplete }));
    await waitFor(() => expect(ui.toJSON()).not.toBeNull());
    return ui;
}

const PICKED = { kind: 'picked', images: [{ uri: 'file:///cache/a.jpg' }] };

beforeEach(() => {
    jest.clearAllMocks();
    __resetPlanScreenTracking();
    mockSwipeFlag = false;
    mockSession = null;
    mockPrepare.mockResolvedValue(true);
    mockPick.mockResolvedValue(PICKED);
});

describe('PlanOnboardingFlow spend step', () => {
    it.each([
        ['rows', { kind: 'rows', rows: [scannedRow()] }, true],
        ['empty, rows read', { kind: 'empty', consumed: true }, true],
        ['empty, nothing read', { kind: 'empty', consumed: false }, false],
        ['pro_required', { kind: 'error', code: 'pro_required' }, true],
        ['busy', { kind: 'error', code: 'busy' }, false],
        ['auth', { kind: 'error', code: 'auth' }, false],
        ['unreadable', { kind: 'error', code: 'unreadable' }, false],
    ] as const)('a %s scan %s the free scan', async (outcome, result, used) => {
        mockScanSpend.mockResolvedValue(result);
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        await waitFor(() => expect(mockScanSpend).toHaveBeenCalledTimes(1));
        if (result.kind === 'rows') {
            await waitFor(() => ui.getByLabelText('None of these'));
            fireEvent.press(ui.getByLabelText('None of these'));
        }
        await waitFor(() => expect(Boolean(lastWritten().spendScanUsed)).toBe(used));
        expect(ui.queryByLabelText('Choose screenshots') === null).toBe(used);
        expect(mockAnalytics.onboardingSpendScanFinished).toHaveBeenCalledWith(
            expect.objectContaining({ outcome: result.kind === 'error' ? result.code : result.kind }),
        );
    });

    it('keeps the scanned rows through a stray backdrop tap', async () => {
        mockScanSpend.mockResolvedValue({ kind: 'rows', rows: [scannedRow()] });
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        await waitFor(() => ui.getByText('Pret'));
        // The free scan is already spent: the backdrop must not throw the rows away.
        fireEvent.press(ui.getByLabelText('Close'));
        expect(ui.getByText('Pret')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Add this one'));
        await waitFor(() => ui.getByLabelText('See my daily number'));
        expect(ui.getByText('Pret')).toBeTruthy();
        await waitFor(() => expect(lastWritten().spends?.map((s) => s.merchant)).toEqual(['Pret']));
    });

    it('writes the scanned rows to the draft at once, so a kill on the review keeps them', async () => {
        mockScanSpend.mockResolvedValue({ kind: 'rows', rows: [scannedRow()] });
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        await waitFor(() => ui.getByText('Pret'));
        // Written without the debounce: the scan is already spent.
        await waitFor(() => expect(lastWritten().pendingSpendRows?.map((r) => r.merchant)).toEqual(['Pret']));
        expect(lastWritten().spendScanUsed).toBe(true);
    });

    it('a draft resumed with rows under review reopens the review, and Add clears them', async () => {
        const ui = await renderFlow(storedDraft({ spendScanUsed: true, pendingSpendRows: [scannedRow()] }));
        await waitFor(() => ui.getByText('Pret'));
        fireEvent.press(ui.getByLabelText('Add this one'));
        await waitFor(() => ui.getByLabelText('See my daily number'));
        await waitFor(() => expect(lastWritten().spends?.map((s) => s.merchant)).toEqual(['Pret']));
        expect(lastWritten().pendingSpendRows).toBeUndefined();
    });

    it('None of these clears the rows under review', async () => {
        const ui = await renderFlow(storedDraft({ spendScanUsed: true, pendingSpendRows: [scannedRow()] }));
        await waitFor(() => ui.getByLabelText('None of these'));
        fireEvent.press(ui.getByLabelText('None of these'));
        await waitFor(() => expect(mockWrite).toHaveBeenCalled());
        await waitFor(() => expect(lastWritten().pendingSpendRows).toBeUndefined());
        expect(lastWritten().spends ?? []).toEqual([]);
        // The scan stays spent: no button to try again.
        expect(ui.queryByLabelText('Choose screenshots')).toBeNull();
    });

    it('never blames screenshots when the scan cannot even start', async () => {
        mockPrepare.mockResolvedValue(false);
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        await waitFor(() => ui.getByText(/couldn't start the scan/));
        expect(ui.queryByText(/couldn't read those screenshots/)).toBeNull();
        expect(mockPick).not.toHaveBeenCalled();
        // Nothing was used, so the button is still there to try again.
        expect(ui.getByLabelText('Choose screenshots')).toBeTruthy();
    });

    it('drops a scan that is still starting when the student types instead', async () => {
        let finishPrepare: (ok: boolean) => void = () => {};
        mockPrepare.mockImplementationOnce(() => new Promise<boolean>((resolve) => { finishPrepare = resolve; }));
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        await waitFor(() => expect(mockPrepare).toHaveBeenCalledTimes(1));
        // The quiet way out works while the sign-in is still pending…
        fireEvent.press(ui.getByLabelText('Type it instead'));
        expect(ui.getByLabelText('How much?')).toBeTruthy();
        // …and the picker never opens over it when the sign-in lands late.
        await act(async () => { finishPrepare(true); });
        expect(mockPick).not.toHaveBeenCalled();
        expect(ui.getByLabelText('How much?')).toBeTruthy();
        expect(mockAnalytics.onboardingSpendScanFinished).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'cancelled' }));
    });

    it('drops a scan that is still starting when the student goes back', async () => {
        let finishPrepare: (ok: boolean) => void = () => {};
        mockPrepare.mockImplementationOnce(() => new Promise<boolean>((resolve) => { finishPrepare = resolve; }));
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        await waitFor(() => expect(mockPrepare).toHaveBeenCalledTimes(1));
        fireEvent.press(ui.getByLabelText('Back'));
        await waitFor(() => ui.getByText('When does your money land?'));
        await act(async () => { finishPrepare(true); });
        expect(mockPick).not.toHaveBeenCalled();
        expect(ui.getByText('When does your money land?')).toBeTruthy();
    });

    it('Nothing yet lands on the reveal with no spent line, payments later', async () => {
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Nothing yet'));
        await waitFor(() => ui.getByText("Here's your number."));
        expect(ui.queryByText(/You spent/)).toBeNull();
        expect(mockAnalytics.onboardingSpendSkipped).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(lastWritten()).toMatchObject({ screen: 'reveal', paymentsMode: 'later', spends: [] }));
    });

    it('a typed £4.50 reaches the reveal as what was spent today', async () => {
        const ui = await renderFlow(storedDraft({ spendScanUsed: true }));
        fireEvent.press(ui.getByLabelText('Type it instead'));
        fireEvent.changeText(ui.getByLabelText('How much?'), '4.50');
        fireEvent.press(ui.getByLabelText('Add spending'));
        await waitFor(() => ui.getByLabelText('See my daily number'));
        fireEvent.press(ui.getByLabelText('See my daily number'));
        await waitFor(() => ui.getByText("Here's your number."));
        // The amount is bidi-isolated (⁦£‎4.50⁩), so match around the marks.
        expect(ui.getByText(/^You spent .*4\.50\W* today$/)).toBeTruthy();
        await waitFor(() => expect(lastWritten()).toMatchObject({ screen: 'reveal', paymentsMode: 'later' }));
    });
});

describe('PlanOnboardingFlow spend step, leaving it', () => {
    it('never keeps screenshots picked for a scan the student has left', async () => {
        let finishPick: (value: unknown) => void = () => {};
        mockPick.mockImplementationOnce(() => new Promise((resolve) => { finishPick = resolve; }));
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        await waitFor(() => expect(mockPick).toHaveBeenCalledTimes(1));
        fireEvent.press(ui.getByLabelText('Back'));
        await waitFor(() => ui.getByText('When does your money land?'));
        await act(async () => { finishPick(PICKED); });
        expect(mockScanSpend).not.toHaveBeenCalled();
        expect(mockDeleteCopies).toHaveBeenCalledWith(['file:///cache/a.jpg']);
        expect(ui.getByText('When does your money land?')).toBeTruthy();
    });

    it('drops a scan problem once the student has moved on', async () => {
        mockScanSpend.mockResolvedValue({ kind: 'empty', consumed: false });
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        await waitFor(() => ui.getByText(/couldn't find spending/));
        fireEvent.press(ui.getByLabelText('Nothing yet'));
        await waitFor(() => ui.getByText("Here's your number."));
        fireEvent.press(ui.getByLabelText('Back'));
        await waitFor(() => ui.getByText('What did you spend today?'));
        expect(ui.queryByText(/couldn't find spending/)).toBeNull();
    });
});

describe('PlanOnboardingFlow step tracking', () => {
    it('counts the move from spend to the reveal once, with what the reveal shows', async () => {
        const ui = await renderFlow(storedDraft({ spendScanUsed: true }));
        await waitFor(() => expect(mockAnalytics.onboardingStepViewed).toHaveBeenCalledTimes(1));
        expect(mockAnalytics.onboardingStepViewed).toHaveBeenLastCalledWith({ step: 'spend', index: 3, pre_auth: true });

        fireEvent.press(ui.getByLabelText('Type it instead'));
        fireEvent.changeText(ui.getByLabelText('How much?'), '4.50');
        fireEvent.press(ui.getByLabelText('Add spending'));
        await waitFor(() => ui.getByLabelText('See my daily number'));
        // Adding a spend re-renders the step; it is not a new screen.
        expect(mockAnalytics.onboardingStepViewed).toHaveBeenCalledTimes(1);

        fireEvent.press(ui.getByLabelText('See my daily number'));
        await waitFor(() => ui.getByText("Here's your number."));
        expect(mockAnalytics.onboardingStepViewed).toHaveBeenCalledTimes(2);
        expect(mockAnalytics.onboardingStepViewed).toHaveBeenLastCalledWith({ step: 'reveal', index: 4, pre_auth: true });
        expect(mockAnalytics.onboardingRevealViewed).toHaveBeenCalledTimes(1);
        expect(mockAnalytics.onboardingRevealViewed).toHaveBeenCalledWith(
            expect.objectContaining({ framing: 'estimate', has_spends: true }),
        );
    });
});

describe('PlanOnboardingFlow step tracking across a remount', () => {
    it('a sign-in that remounts the flow on the save screen does not count the save screen twice', async () => {
        const first = await renderFlow(storedDraft({ screen: 'save', paymentsMode: 'later' }));
        await waitFor(() => expect(mockAnalytics.signupPromptViewed).toHaveBeenCalledTimes(1));
        expect(mockAnalytics.onboardingStepViewed).toHaveBeenCalledTimes(1);
        // The real session lands and the app root flips into the Face ID
        // vault: the navigator remounts and the draft resumes on 'save'.
        first.unmount();
        await renderFlow(storedDraft({ screen: 'save', paymentsMode: 'later' }));
        await act(async () => { await Promise.resolve(); });
        expect(mockAnalytics.signupPromptViewed).toHaveBeenCalledTimes(1);
        expect(mockAnalytics.onboardingStepViewed).toHaveBeenCalledTimes(1);
    });
});

describe('PlanOnboardingFlow date step', () => {
    it('Not sure moves on to the spend step with a four-week target', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'date', dateMode: 'target' }));
        fireEvent.press(ui.getByText('Not sure? Plan for the next 4 weeks'));
        await waitFor(() => ui.getByText('What did you spend today?'));
        await waitFor(() => expect(lastWritten()).toMatchObject({ screen: 'spend', dateMode: 'target' }));
    });
});

describe('PlanOnboardingFlow save after sign-in', () => {
    const REAL = { user: { id: 'user-1', is_anonymous: false, email: 'student@example.com' } };

    it('saves with no extra tap when Apple/Google sign-in lands after a remount', async () => {
        mockSession = REAL;
        mockSavePlan.mockResolvedValue(true);
        const onComplete = jest.fn();
        await renderFlow(storedDraft({ screen: 'save', autoSaveOnSignIn: true, paymentsMode: 'later' }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
        // The reminder step reads this: true = the plan was written to this account.
        expect(onComplete).toHaveBeenCalledWith(true);
        expect(mockSavePlan).toHaveBeenCalledTimes(1);
        expect(mockSavePlan).toHaveBeenCalledWith('user-1', expect.objectContaining({ spendIdsSent: [] }), expect.anything());
    });

    it('tells the reminder step when the account was already onboarded (savePlan false)', async () => {
        mockSession = REAL;
        mockSavePlan.mockResolvedValue(false);
        const onComplete = jest.fn();
        await renderFlow(storedDraft({ screen: 'save', autoSaveOnSignIn: true, paymentsMode: 'later' }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
        expect(onComplete).toHaveBeenCalledWith(false);
    });

    it('counts only the spends savePlan keeps', async () => {
        mockSession = REAL;
        mockSavePlan.mockResolvedValue(true);
        const onComplete = jest.fn();
        const typed = { merchant: 'Food & groceries', category: 'Food', dateISO: TODAY, source: 'typed' as const };
        await renderFlow(storedDraft({
            screen: 'save', autoSaveOnSignIn: true, paymentsMode: 'later',
            // A 0 row (isValidPlanSpend refuses it, so the save drops it) next to a real one.
            spends: [{ ...typed, id: 'local:zero', amount: 0 }, { ...typed, id: 'local:real', amount: 4.5 }],
        }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
        expect(mockAnalytics.onboardingSpendsSaved).toHaveBeenCalledWith({ count: 1, scanned: 0, typed: 1 });
        expect(mockMarkActivated).toHaveBeenCalledWith('transaction_logged');
        expect(mockBumpStreak).toHaveBeenCalledWith('user-1');
    });

    it('logs nothing when every spend is one savePlan drops', async () => {
        mockSession = REAL;
        mockSavePlan.mockResolvedValue(true);
        const onComplete = jest.fn();
        await renderFlow(storedDraft({
            screen: 'save', autoSaveOnSignIn: true, paymentsMode: 'later',
            spends: [{ id: 'local:zero', merchant: 'Food & groceries', amount: 0, category: 'Food', dateISO: TODAY, source: 'typed' }],
        }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
        expect(mockAnalytics.onboardingSpendsSaved?.mock.calls.length ?? 0).toBe(0);
        expect(mockMarkActivated).not.toHaveBeenCalled();
        expect(mockBumpStreak).not.toHaveBeenCalled();
    });

    it('waits for the button when the student is simply signed in', async () => {
        mockSession = REAL;
        mockSavePlan.mockResolvedValue(true);
        const ui = await renderFlow(storedDraft({ screen: 'save', paymentsMode: 'later' }));
        await waitFor(() => ui.getByText('Save my plan'));
        expect(mockSavePlan).not.toHaveBeenCalled();
    });
});
