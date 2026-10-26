/**
 * The dormant swipe variant of the plan onboarding, inside PlanOnboardingFlow
 * (one flow, not two): welcome → money → date → swipe → extras → reveal → save.
 *
 * Covers: the live flow is untouched with the flag off and no dev link; the
 * variant's screen order (the spend step is skipped); the five cards by their
 * ✕ / ✓ buttons, Undo, kill/resume on both new screens; "Anything else?" (rows,
 * the empty state, amounts a non-GBP student must type, a bank statement
 * replacing our rent estimate); the reveal number; and that the variant
 * counts no first transaction when it logged none.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { PlanOnboardingFlow, __resetPlanScreenTracking } from '../components/onboarding/plan/PlanOnboardingFlow';
import type { PlanDraft } from '../components/onboarding/plan/types';
import { emptyDraft } from '../lib/plan/planDraft';
import { addDaysIso, todayIso, formatWeekdayDayMonth } from '../lib/plan/planMath';
import { HABIT_CARDS } from '../lib/plan/swipeV3';
import { syncSwipePayments } from '../lib/plan/swipeCards';

const mockRead = jest.fn();
const mockWrite = jest.fn(async (_draft: unknown) => {});
jest.mock('../lib/plan/planDraft', () => ({
    ...jest.requireActual('../lib/plan/planDraft'),
    readPlanDraft: () => mockRead(),
    writePlanDraft: (draft: unknown) => mockWrite(draft),
    clearPlanDraft: async () => {},
}));
jest.mock('../lib/plan/spendScan', () => ({
    prepareSpendScan: jest.fn(async () => true),
    pickSpendScreenshots: jest.fn(),
    scanSpendScreenshots: jest.fn(),
}));
jest.mock('../lib/scanTransactions', () => ({ deletePickerCacheCopies: jest.fn(async () => {}) }));
const mockPickStatements = jest.fn();
const mockScanStatements = jest.fn();
jest.mock('../lib/plan/statementScan', () => ({
    ensureScanSession: jest.fn(async () => {}),
    pickStatementFiles: (...args: unknown[]) => mockPickStatements(...args),
    scanStatements: (...args: unknown[]) => mockScanStatements(...args),
}));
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
    Analytics: new Proxy({}, { get: (_target, key: string) => (mockAnalytics[key] ??= jest.fn()) }),
    markActivatedOnce: (...args: unknown[]) => mockMarkActivated(...args),
}));
const mockMarkActivated = jest.fn(async (..._args: unknown[]) => {});
const mockBumpStreak = jest.fn(async (..._args: unknown[]) => {});
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: (...args: unknown[]) => mockBumpStreak(...args) }));
jest.mock('../lib/timezoneSync', () => ({ getDeviceTimezone: () => 'Europe/London' }));
jest.mock('../lib/regionDetector', () => ({ detectDefaultCurrency: () => ({ code: 'GBP', symbol: '£' }) }));
let mockProfileCurrency: string | null = null;
jest.mock('../lib/supabase', () => ({
    supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { currency_code: mockProfileCurrency } }) }) }) }), auth: { signOut: jest.fn(async () => ({ error: null })), resend: jest.fn(async () => ({ error: null })) } },
}));
jest.mock('../lib/referral', () => ({ getPendingReferralCode: async () => null, capturePendingReferralCode: jest.fn() }));
jest.mock('../components/CreatorPromoCard', () => ({ CreatorPromoCard: () => null }));
// The Welcome (imported by the flow) paints a gradient; expo-linear-gradient cannot load in this harness.
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({
    AppleAuthenticationButton: () => null,
    AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' },
    AppleAuthenticationButtonStyle: { WHITE: 'WHITE' },
}));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
// Gestures only run natively; the ✕ / ✓ buttons are the same commit.
jest.mock('react-native-gesture-handler', () => {
    const builder: object = new Proxy({}, { get: () => () => builder });
    return { Gesture: { Pan: () => builder }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
// Reduce Motion: no fling, the answer is recorded at once.
let mockReduceMotion = true;
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({
    __esModule: true,
    useReducedMotion: () => mockReduceMotion,
    default: () => mockReduceMotion,
}));
let mockSwipeFlag = false;
jest.mock('../lib/featureFlags', () => ({ isSwipeOnboardingEnabled: () => mockSwipeFlag }));

const TODAY = todayIso();
const END = addDaysIso(TODAY, 28);

function storedDraft(over: Partial<PlanDraft> = {}): PlanDraft {
    return {
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
        screen: 'date',
        balanceText: '1000',
        endDate: END,
        dateMode: 'date',
        variant: 'swipe',
        ...over,
    };
}

/** The draft the flow last handed to storage. */
function lastWritten(): PlanDraft {
    const calls = mockWrite.mock.calls;
    return calls[calls.length - 1][0] as PlanDraft;
}

/** The draft after the flow's debounced write has landed. */
async function lastDraft(): Promise<PlanDraft> {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 450)); });
    return lastWritten();
}

async function renderFlow(draft: PlanDraft | null, onComplete = jest.fn()) {
    mockRead.mockResolvedValue(draft);
    const ui = render(React.createElement(PlanOnboardingFlow, { onComplete }));
    await waitFor(() => expect(ui.toJSON()).not.toBeNull());
    return ui;
}

/** Answers the cards in order: true = ✓, false = ✕. */
async function swipeThrough(ui: ReturnType<typeof render>, answers: boolean[]) {
    for (const yes of answers) {
        fireEvent.press(ui.getByLabelText(yes ? 'Yes' : 'No'));
        // A payment card's YES waits for its first due date.
        if (ui.queryByText('When is it next due?')) fireEvent.press(ui.getByLabelText('Use this date'));
    }
}

beforeEach(() => {
    jest.clearAllMocks();
    __resetPlanScreenTracking();
    mockSwipeFlag = false;
    mockReduceMotion = true;
    mockSession = null;
    mockProfileCurrency = null;
    mockPickStatements.mockResolvedValue(null);
});

describe('flag off, no dev link: the live flow is untouched', () => {
    it('the date step still goes to the spend step, never to a swipe card', async () => {
        const ui = await renderFlow(storedDraft({ variant: undefined }));
        fireEvent.press(ui.getByText('Continue'));
        await waitFor(() => ui.getByText('What did you spend today?'));
        expect(ui.queryByText('Swipe right for yes, left for no.')).toBeNull();
        await waitFor(() => expect(lastWritten()).toMatchObject({ screen: 'spend' }));
        expect((await lastDraft()).variant).toBeUndefined();
    });

    it('a fresh draft is not on the variant, and the analytics version stays the live one', async () => {
        await renderFlow(null);
        await waitFor(() => expect(mockWrite).toHaveBeenCalled());
        expect((await lastDraft()).variant).toBeUndefined();
        expect(mockAnalytics.setOnboardingFlowVariant).toHaveBeenLastCalledWith(null);
    });

    it('the dev link is there in a development build', async () => {
        const ui = await renderFlow(storedDraft({ variant: undefined, screen: 'welcome' }));
        expect(ui.getByText('Try swipe setup (dev)')).toBeTruthy();
    });

    it('the dev link is not rendered when __DEV__ is false (a release build)', async () => {
        const g = globalThis as { __DEV__?: boolean };
        const before = g.__DEV__;
        g.__DEV__ = false;
        try {
            const ui = await renderFlow(storedDraft({ variant: undefined, screen: 'welcome' }));
            expect(ui.queryByText('Try swipe setup (dev)')).toBeNull();
            expect(ui.getByText('Make my money last')).toBeTruthy();
        } finally {
            g.__DEV__ = before;
        }
    });
});

describe('turning the variant on', () => {
    it('the flag starts a fresh draft on the variant, stamped v7_swipe before onboarding_started', async () => {
        mockSwipeFlag = true;
        await renderFlow(null);
        await waitFor(() => expect(mockWrite).toHaveBeenCalled());
        expect((await lastDraft()).variant).toBe('swipe');
        expect(mockAnalytics.setOnboardingFlowVariant).toHaveBeenCalledWith('swipe');
        const setOrder = mockAnalytics.setOnboardingFlowVariant.mock.invocationCallOrder[0];
        expect(setOrder).toBeLessThan(mockAnalytics.onboardingStarted.mock.invocationCallOrder[0]);
    });

    it('the flag preserves an existing Questions draft', async () => {
        mockSwipeFlag = true;
        await renderFlow(storedDraft({ variant: undefined, screen: 'money' }));
        await waitFor(() => expect(mockWrite).toHaveBeenCalled());
        expect((await lastDraft()).variant).toBeUndefined();
    });

    it('the dev link starts the variant for this run', async () => {
        const ui = await renderFlow(storedDraft({ variant: undefined, screen: 'welcome' }));
        fireEvent.press(ui.getByText('Try swipe setup (dev)'));
        await waitFor(() => expect(lastWritten()).toMatchObject({ screen: 'welcome', variant: 'swipe', swipeVersion: 3 }));
        await waitFor(() => expect(mockAnalytics.setOnboardingFlowVariant).toHaveBeenLastCalledWith('swipe'));
    });

    it('a resumed swipe draft reports itself as v7_swipe, counts its screens after the live ones, and a live one does not', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'swipe' }));
        await waitFor(() => ui.getByText('Swipe right for yes, left for no.'));
        expect(mockAnalytics.setOnboardingFlowVariant).toHaveBeenLastCalledWith('swipe');
        expect(mockAnalytics.onboardingStepViewed).toHaveBeenCalledWith({ step: 'swipe', index: 8, pre_auth: true });
        ui.unmount();
        __resetPlanScreenTracking();
        await renderFlow(storedDraft({ variant: undefined, screen: 'money' }));
        await waitFor(() => expect(mockAnalytics.setOnboardingFlowVariant).toHaveBeenLastCalledWith(null));
    });
});

describe('the swipe step', () => {
    it('date -> swipe: the spend step is skipped and the first card asks about rent by the end date', async () => {
        const ui = await renderFlow(storedDraft());
        fireEvent.press(ui.getByText('Continue'));
        await waitFor(() => ui.getByText('Swipe right for yes, left for no.'));
        expect(ui.queryByText('What did you spend today?')).toBeNull();
        expect(ui.getByText('Rent')).toBeTruthy();
        expect(ui.getByText('1 of 5')).toBeTruthy();
        expect(ui.getByText(/^Due by .+\?$/)).toBeTruthy();
        expect(ui.getByText(/Students pay about .*529.* a month/)).toBeTruthy();
        await waitFor(() => expect(lastWritten().screen).toBe('swipe'));
    });

    it('Not sure also lands on the first card', async () => {
        const ui = await renderFlow(storedDraft({ dateMode: 'target' }));
        fireEvent.press(ui.getByText('Not sure? Plan for the next 4 weeks'));
        await waitFor(() => ui.getByText('1 of 5'));
        expect((await lastDraft()).dateMode).toBe('target');
    });

    it('five answers by the buttons record every answer (the two payment cards ask when they are next due) and land on "Anything else?"', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'swipe' }));
        const titles = ['Rent', 'Bills & phone', 'Food shopping', 'Getting around', 'Eating out & nights out'];
        for (let i = 0; i < 5; i++) {
            await waitFor(() => ui.getByText(titles[i]));
            expect(ui.getByText(`${String(i + 1)} of 5`)).toBeTruthy();
            fireEvent.press(ui.getByLabelText(i === 3 ? 'No' : 'Yes'));
            if (i < 2) {
                // A payment's YES is not recorded until its first due date is confirmed.
                await waitFor(() => ui.getByText('When is it next due?'));
                expect(ui.getByText(titles[i])).toBeTruthy();
                fireEvent.press(ui.getByLabelText('Use this date'));
                await waitFor(() => expect(ui.queryByText('When is it next due?')).toBeNull());
            }
        }
        await waitFor(() => ui.getByText('Anything else?'));
        const draft = await lastDraft();
        expect(draft.screen).toBe('extras');
        expect(draft.swipeAnswers).toEqual({
            rent: { yes: true, amount: 529, first: END },
            bills: { yes: true, amount: 84, first: END },
            groceries: { yes: true, amount: 136 },
            transport: { yes: false },
            going_out: { yes: true, amount: 103 },
        });
        expect(draft.payments.map((p) => [p.id, p.amount, p.kind, p.source, p.due])).toEqual([
            ['swipe-rent-0', 529, 'rent', 'manual', END],
            ['swipe-bills-0', 84, 'bill', 'manual', END],
        ]);
    });

    it('a YES on Rent opens "When is it next due?"; closing it records nothing and the same card stays', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'swipe' }));
        fireEvent.press(ui.getByLabelText('Yes'));
        await waitFor(() => ui.getByText('When is it next due?'));
        expect(ui.getByText('Rent')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Close'));
        await waitFor(() => expect(ui.queryByText('When is it next due?')).toBeNull());
        expect(ui.getByText('1 of 5')).toBeTruthy();
        expect(ui.getByText('Rent')).toBeTruthy();
        expect(ui.queryByLabelText('Undo')).toBeNull();
        expect((await lastDraft()).swipeAnswers).toBeUndefined();
        expect((await lastDraft()).payments).toEqual([]);
        // The same card can still be answered: a NO needs no date.
        fireEvent.press(ui.getByLabelText('No'));
        await waitFor(() => ui.getByText('2 of 5'));
    });

    it('the date picked becomes the first payment', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'swipe' }));
        fireEvent.press(ui.getByLabelText('Yes'));
        await waitFor(() => ui.getByText('When is it next due?'));
        const pick = addDaysIso(TODAY, 3);
        // The grid opens on the end date's month; the day may be in the one before.
        if (ui.queryAllByTestId(`plan-day-${pick}`).length === 0) fireEvent.press(ui.getByLabelText('Previous month'));
        fireEvent.press(ui.getAllByTestId(`plan-day-${pick}`)[0]);
        fireEvent.press(ui.getByLabelText('Use this date'));
        await waitFor(() => ui.getByText('2 of 5'));
        const draft = await lastDraft();
        expect(draft.swipeAnswers?.rent).toEqual({ yes: true, amount: 529, first: pick });
        // A month after the 3rd day from now is past the 28-day end date: one payment.
        expect(draft.payments.map((p) => [p.id, p.due])).toEqual([['swipe-rent-0', pick]]);
    });

    it('outside pounds a payment YES asks nothing at the swipe: amount and date are typed together on the extras step', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'swipe', currencyCode: 'EUR', currencySymbol: '€' }));
        fireEvent.press(ui.getByLabelText('Yes'));
        await waitFor(() => ui.getByText('2 of 5'));
        expect(ui.queryByText('When is it next due?')).toBeNull();
        expect((await lastDraft()).swipeAnswers?.rent).toEqual({ yes: true });
    });

    it('Undo takes the last answer back and shows that card again', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'swipe' }));
        expect(ui.queryByLabelText('Undo')).toBeNull();
        await swipeThrough(ui, [true, true]);
        await waitFor(() => ui.getByText('3 of 5'));
        fireEvent.press(ui.getByLabelText('Undo'));
        await waitFor(() => ui.getByText('2 of 5'));
        expect(ui.getByText('Bills & phone')).toBeTruthy();
        await waitFor(() => expect(lastWritten().payments.map((p) => p.id)).toEqual(['swipe-rent-0']));
        fireEvent.press(ui.getByLabelText('Undo'));
        await waitFor(() => ui.getByText('1 of 5'));
        expect(ui.queryByLabelText('Undo')).toBeNull();
        await waitFor(() => expect(lastWritten().payments).toEqual([]));
        expect((await lastDraft()).swipeAnswers).toBeUndefined();
    });

    it('without Reduce Motion the card flies off first and the next one shows after', async () => {
        mockReduceMotion = false;
        const ui = await renderFlow(storedDraft({ screen: 'swipe' }));
        fireEvent.press(ui.getByLabelText('No'));
        expect(ui.getByText('1 of 5')).toBeTruthy();
        await waitFor(() => ui.getByText('2 of 5'));
        expect(ui.getByText('Bills & phone')).toBeTruthy();
    });

    it('Back goes to the date step', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'swipe' }));
        fireEvent.press(ui.getByLabelText('Back'));
        await waitFor(() => ui.getByText('When does your money land?'));
    });

    it('resumes on the next unanswered card after a kill', async () => {
        const draft = storedDraft({
            screen: 'swipe',
            swipeAnswers: { rent: { yes: true, amount: 529, first: END }, bills: { yes: false } },
            swipeFor: { endDate: END, currencyCode: 'GBP' },
            payments: [{ id: 'swipe-rent-0', name: 'Rent', amount: 529, due: END, kind: 'rent', source: 'manual' }],
        });
        const ui = await renderFlow(draft);
        await waitFor(() => ui.getByText('3 of 5'));
        expect(ui.getByText('Food shopping')).toBeTruthy();
        expect(ui.getByText(/^Will you spend on this by .+\?$/)).toBeTruthy();
    });

    it('a draft left on the cards with all five answered goes on to "Anything else?"', async () => {
        const answers = Object.fromEntries(['rent', 'bills', 'groceries', 'transport', 'going_out'].map((id) => [id, { yes: false }]));
        const ui = await renderFlow(storedDraft({ screen: 'swipe', swipeAnswers: answers, swipeFor: { endDate: END, currencyCode: 'GBP' } }));
        await waitFor(() => ui.getByText('Anything else?'));
    });

    it('shows no typical amounts outside pounds', async () => {
        const ui = await renderFlow(storedDraft({ screen: 'swipe', currencyCode: 'EUR', currencySymbol: '€' }));
        await waitFor(() => ui.getByText('1 of 5'));
        expect(ui.queryByText(/Students pay about/)).toBeNull();
    });

    it('forgets answers made for another end date when the student comes back through the date step', async () => {
        const stale = storedDraft({
            swipeAnswers: { rent: { yes: true, amount: 529, first: END } },
            swipeFor: { endDate: addDaysIso(TODAY, 14), currencyCode: 'GBP' },
            payments: [{ id: 'swipe-rent-0', name: 'Rent', amount: 529, due: addDaysIso(TODAY, 14), kind: 'rent', source: 'manual' }],
        });
        const ui = await renderFlow(stale);
        fireEvent.press(ui.getByText('Continue'));
        await waitFor(() => ui.getByText('1 of 5'));
        await waitFor(() => expect(lastWritten().payments).toEqual([]));
        expect((await lastDraft()).swipeAnswers).toBeUndefined();
    });

    it('keeps fully answered cards when nothing changed: the date step goes straight to "Anything else?"', async () => {
        const answers = { rent: { yes: false }, bills: { yes: false }, groceries: { yes: false }, transport: { yes: false }, going_out: { yes: false } };
        const ui = await renderFlow(storedDraft({ swipeAnswers: answers, swipeFor: { endDate: END, currencyCode: 'GBP' } }));
        fireEvent.press(ui.getByText('Continue'));
        await waitFor(() => ui.getByText('Anything else?'));
    });
});

describe('Anything else?', () => {
    const answered = (over: Partial<PlanDraft> = {}) => storedDraft({
        screen: 'extras',
        swipeAnswers: {
            rent: { yes: true, amount: 529, first: END },
            bills: { yes: true, amount: 84, first: END },
            groceries: { yes: true, amount: 136 },
            transport: { yes: false },
            going_out: { yes: false },
        },
        swipeFor: { endDate: END, currencyCode: 'GBP' },
        payments: [
            { id: 'swipe-rent-0', name: 'Rent', amount: 529, due: END, kind: 'rent', source: 'manual' },
            { id: 'swipe-bills-0', name: 'Bills & phone', amount: 84, due: END, kind: 'bill', source: 'manual' },
        ],
        ...over,
    });

    it('lists what the cards made and offers a statement, one more thing, and one primary button', async () => {
        const ui = await renderFlow(answered());
        expect(ui.getByText('Anything else?')).toBeTruthy();
        expect(ui.getByLabelText('Rent')).toBeTruthy();
        expect(ui.getByLabelText('Bills & phone')).toBeTruthy();
        expect(ui.getByLabelText('Food shopping')).toBeTruthy();
        expect(ui.getByText(/£.*529/)).toBeTruthy();
        expect(ui.getByText(/£.*136/)).toBeTruthy();
        expect(ui.queryByText('Getting around')).toBeNull();
        expect(ui.getByLabelText('Upload a bank statement')).toBeTruthy();
        expect(ui.getByText('Finds subscriptions and checks your numbers')).toBeTruthy();
        expect(ui.getByLabelText('Add something else')).toBeTruthy();
        expect(ui.getAllByLabelText('See my number')).toHaveLength(1);
    });

    it('See my number goes to the reveal with the payments added and the number the app computes', async () => {
        const ui = await renderFlow(answered());
        fireEvent.press(ui.getByLabelText('See my number'));
        await waitFor(() => ui.getByText("Here's your number."));
        expect((await lastDraft())).toMatchObject({ screen: 'reveal', paymentsMode: 'added' });
        // 1000 - 529 - 84 = 387 over 28 days = £13.82 a day: spending lines never move it.
        expect(ui.getByText(/13\.82/)).toBeTruthy();
        expect(ui.queryByText('What did you spend today?')).toBeNull();
        // The reveal's Back returns to "Anything else?", not to the spend step.
        fireEvent.press(ui.getByLabelText('Back'));
        await waitFor(() => ui.getByText('Anything else?'));
    });

    it('with a no to everything: one line, then paymentsMode none and the whole balance', async () => {
        const none = { rent: { yes: false }, bills: { yes: false }, groceries: { yes: false }, transport: { yes: false }, going_out: { yes: false } };
        const ui = await renderFlow(answered({ swipeAnswers: none, payments: [] }));
        expect(ui.getByText(/^Nothing yet\. Add anything you pay or spend before .+\.$/)).toBeTruthy();
        fireEvent.press(ui.getByLabelText('See my number'));
        await waitFor(() => ui.getByText("Here's your number."));
        expect((await lastDraft()).paymentsMode).toBe('none');
        expect(ui.getByText(/35\.71/)).toBeTruthy(); // 1000 / 28
    });

    it('a row can be taken out', async () => {
        const ui = await renderFlow(answered());
        fireEvent.press(ui.getByLabelText('Remove Rent'));
        await waitFor(() => expect(ui.queryByLabelText('Rent')).toBeNull());
        expect((await lastDraft()).payments.map((p) => p.id)).toEqual(['swipe-bills-0']);
        expect((await lastDraft()).swipeAnswers?.rent).toEqual({ yes: false });
        fireEvent.press(ui.getByLabelText('Remove Food shopping'));
        await waitFor(() => expect(ui.queryByLabelText('Food shopping')).toBeNull());
        expect((await lastDraft()).swipeAnswers?.groceries).toEqual({ yes: false });
    });

    it('shows each estimate with its due date and an "estimate" marker, and a real row without one', async () => {
        const ui = await renderFlow(answered());
        expect(ui.getAllByText(/Due .* · estimate$/)).toHaveLength(2); // rent and bills
        expect(ui.queryByText(/First due|first due/)).toBeNull();
    });

    it('a multi-month estimate is one line: how many payments, the first due date, estimate', async () => {
        const end = addDaysIso(TODAY, 75);
        const first = addDaysIso(TODAY, 10); // three payments: +10 days, +1 month, +2 months
        const base = answered({
            endDate: end,
            swipeFor: { endDate: end, currencyCode: 'GBP' },
            swipeAnswers: { rent: { yes: true, amount: 529, first }, bills: { yes: true, amount: 84, first }, groceries: { yes: true, amount: 136 }, transport: { yes: false }, going_out: { yes: false } },
        });
        const ui = await renderFlow({ ...base, payments: syncSwipePayments({ ...base, payments: [] }, TODAY) });
        expect(ui.getAllByLabelText('Rent')).toHaveLength(1);
        expect(ui.getAllByText(/^3 payments · first due .* · estimate$/)).toHaveLength(2);
    });

    it('tapping an estimate opens the payment sheet; a new amount reaches every payment of the series', async () => {
        const end = addDaysIso(TODAY, 75);
        const first = addDaysIso(TODAY, 10); // three payments: +10 days, +1 month, +2 months
        const base = answered({
            endDate: end,
            swipeFor: { endDate: end, currencyCode: 'GBP' },
            swipeAnswers: { rent: { yes: true, amount: 529, first }, bills: { yes: true, amount: 84, first }, groceries: { yes: true, amount: 136 }, transport: { yes: false }, going_out: { yes: false } },
        });
        const ui = await renderFlow({ ...base, payments: syncSwipePayments({ ...base, payments: [] }, TODAY) });
        fireEvent.press(ui.getByLabelText('Rent'));
        await waitFor(() => ui.getByText('Edit payment'));
        expect(ui.getByLabelText('Amount').props.value).toBe('529');
        fireEvent.changeText(ui.getByLabelText('Amount'), '600');
        fireEvent.press(ui.getByText('Save'));
        await waitFor(() => expect(ui.queryByText('Edit payment')).toBeNull());
        const draft = await lastDraft();
        const rent = draft.payments.filter((p) => p.id.startsWith('swipe-rent-'));
        expect(rent).toHaveLength(3);
        expect(rent.every((p) => p.amount === 600)).toBe(true);
        expect(new Set(rent.map((p) => p.due)).size).toBe(3);
        expect(draft.swipeAnswers?.rent).toMatchObject({ yes: true, amount: 600 });
        expect(draft.paymentsMode).toBe('added');
    });

    it('a payment row opens the payment sheet to fix its name, amount and date', async () => {
        const ui = await renderFlow(answered());
        fireEvent.press(ui.getByLabelText('Rent'));
        await waitFor(() => ui.getByText('Edit payment'));
    });

    it('a spending row changes its amount with a simple sheet', async () => {
        const ui = await renderFlow(answered());
        fireEvent.press(ui.getByLabelText('Food shopping'));
        const field = await waitFor(() => ui.getByLabelText('Amount'));
        fireEvent.changeText(field, '90.50');
        fireEvent.press(ui.getByText('Save'));
        await waitFor(() => expect(lastWritten().swipeAnswers?.groceries).toEqual({ yes: true, amount: 90.5 }));
        expect(ui.getByText(/90\.50/)).toBeTruthy();
    });

    it('Add something else opens the payment sheet empty', async () => {
        const ui = await renderFlow(answered());
        fireEvent.press(ui.getByLabelText('Add something else'));
        await waitFor(() => ui.getByText('Add a payment'));
    });

    it('Back takes the last answer back and shows that card', async () => {
        const ui = await renderFlow(answered());
        fireEvent.press(ui.getByLabelText('Back'));
        await waitFor(() => ui.getByText('5 of 5'));
        expect(ui.getByText('Eating out & nights out')).toBeTruthy();
    });

    it('outside pounds a yes has no amount: "Add amount", and See my number says why instead of moving on', async () => {
        const eur = answered({
            currencyCode: 'EUR', currencySymbol: '€',
            swipeAnswers: { rent: { yes: true }, bills: { yes: false }, groceries: { yes: true }, transport: { yes: false }, going_out: { yes: false } },
            swipeFor: { endDate: END, currencyCode: 'EUR' },
            payments: [],
        });
        const ui = await renderFlow(eur);
        expect(ui.getAllByText('Add amount')).toHaveLength(2);
        fireEvent.press(ui.getByLabelText('See my number'));
        await waitFor(() => ui.getByText('Add an amount to each line first.'));
        expect(ui.queryByText("Here's your number.")).toBeNull();

        // Type the spending line's amount...
        fireEvent.press(ui.getByLabelText('Food shopping'));
        fireEvent.changeText(await waitFor(() => ui.getByLabelText('Amount')), '120');
        fireEvent.press(ui.getByText('Save'));
        await waitFor(() => expect(lastWritten().swipeAnswers?.groceries).toEqual({ yes: true, amount: 120 }));
        expect(ui.getAllByText('Add amount')).toHaveLength(1);
        // ...and the rent row opens the payment sheet with no amount filled in.
        fireEvent.press(ui.getByLabelText('Rent'));
        await waitFor(() => ui.getByText('Edit payment'));
        expect(ui.getByLabelText('Amount').props.value).toBe('');
    });
});

describe('Anything else? outside pounds: one sheet carries the amount and the date', () => {
    it('typing the amount for a rent YES, with the date it opens on, makes the series from that date', async () => {
        const eur = storedDraft({
            screen: 'extras', currencyCode: 'EUR', currencySymbol: '€',
            swipeAnswers: { rent: { yes: true }, bills: { yes: false }, groceries: { yes: false }, transport: { yes: false }, going_out: { yes: false } },
            swipeFor: { endDate: END, currencyCode: 'EUR' },
        });
        const ui = await renderFlow(eur);
        fireEvent.press(ui.getByLabelText('Rent'));
        await waitFor(() => ui.getByText('Edit payment'));
        fireEvent.changeText(ui.getByLabelText('Amount'), '450');
        fireEvent.press(ui.getByText('Save'));
        await waitFor(() => expect(ui.queryByText('Edit payment')).toBeNull());
        const draft = await lastDraft();
        expect(draft.swipeAnswers?.rent).toEqual({ yes: true, amount: 450, first: END });
        expect(draft.payments.map((p) => [p.id, p.amount, p.due])).toEqual([['swipe-rent-0', 450, END]]);
        expect(ui.queryByText('Add amount')).toBeNull();
    });
});

describe('a bank statement on the extras step', () => {
    const FILES = [{ name: 'statement.csv', uri: 'file:///s.csv' }];
    const stmtResult = (found: Record<string, unknown>[]) => ({
        fileName: 'statement.csv', bankName: null, closingBalance: null, found,
    });
    const found = (id: string, name: string, kind: string, amount: number, due: string) => (
        { id, name, merchant: name, amount, due, kind, selected: true }
    );
    const extras = () => storedDraft({
        screen: 'extras',
        swipeAnswers: { rent: { yes: true, amount: 529, first: END }, bills: { yes: true, amount: 84, first: END }, groceries: { yes: false }, transport: { yes: false }, going_out: { yes: false } },
        swipeFor: { endDate: END, currencyCode: 'GBP' },
        payments: [
            { id: 'swipe-rent-0', name: 'Rent', amount: 529, due: END, kind: 'rent', source: 'manual' },
            { id: 'swipe-bills-0', name: 'Bills & phone', amount: 84, due: END, kind: 'bill', source: 'manual' },
            { id: 'manual-1', name: 'Gym', amount: 20, due: END, kind: 'other', source: 'manual' },
        ],
    });

    async function upload(ui: ReturnType<typeof render>, rows: Record<string, unknown>[]) {
        mockPickStatements.mockResolvedValue(FILES);
        mockScanStatements.mockResolvedValue(stmtResult(rows));
        fireEvent.press(ui.getByLabelText('Upload a bank statement'));
        await waitFor(() => ui.getByText(/We found \d+ regular payments/));
        fireEvent.press(ui.getByText(/^Add \d+ payments?$/));
    }

    it('a real rent row that covers the month drops that month\'s rent estimate, adds the subscription, and says so in one line', async () => {
        const ui = await renderFlow(extras());
        await upload(ui, [
            found('a', 'Unite Students', 'rent', 560, END),
            found('b', 'Netflix', 'other', 11, END),
        ]);
        await waitFor(() => ui.getByText(/Your statement found .*560.* of rent due .*, so we dropped our rent estimate for that month\.$/));
        const ids = (await lastDraft()).payments.map((p) => p.id).sort();
        expect(ids).toEqual(['manual-1', 'stmt-a', 'stmt-b', 'swipe-bills-0']);
        expect(ui.queryByText(/£.*529/)).toBeNull();
        expect(ui.getByLabelText('Unite Students')).toBeTruthy();
        expect(ui.getByLabelText('Bills & phone')).toBeTruthy();
    });

    it('a phone-only statement lowers the bills estimate (it does not remove it) and the line says by how much', async () => {
        const ui = await renderFlow(extras());
        await upload(ui, [found('a', 'O2', 'bill', 30, END)]);
        await waitFor(() => ui.getByText(/Your statement found .*30.* of bills due .*, so our estimate for that month is now .*54.*\.$/));
        const rows = (await lastDraft()).payments;
        expect(rows.map((p) => [p.id, p.name, p.amount]).sort()).toEqual([
            ['manual-1', 'Gym', 20], ['stmt-a', 'O2', 30], ['swipe-bills-0', 'Other bills (estimate)', 54], ['swipe-rent-0', 'Rent', 529],
        ]);
        expect(ui.getByLabelText('Other bills (estimate)')).toBeTruthy();
    });

    it('over a longer plan a statement rent row lowers only its own month, is not projected, and a rescan without rent restores the estimate', async () => {
        const end = addDaysIso(TODAY, 75); // three payments from the first
        const first = addDaysIso(TODAY, 10);
        const due = addDaysIso(TODAY, 8); // inside the first payment's window
        const ui = await renderFlow({
            ...extras(),
            endDate: end,
            swipeFor: { endDate: end, currencyCode: 'GBP' },
            swipeAnswers: { rent: { yes: true, amount: 529, first }, bills: { yes: true, amount: 84, first }, groceries: { yes: false }, transport: { yes: false }, going_out: { yes: false } },
        });
        await upload(ui, [found('a', 'Weekly room', 'rent', 130, due)]);
        await waitFor(() => ui.getByText(/Your statement found .*130.* of rent due .*, so our estimate for that month is now .*399.*\.$/));
        let rent = (await lastDraft()).payments.filter((p) => p.kind === 'rent');
        expect(rent.map((p) => [p.id, p.amount, p.source])).toEqual([
            ['stmt-a', 130, 'statement'], ['swipe-rent-0', 399, 'manual'], ['swipe-rent-1', 529, 'manual'], ['swipe-rent-2', 529, 'manual'],
        ]);

        // Rescan: nothing but a subscription this time.
        await upload(ui, [found('b', 'Netflix', 'other', 11, due)]);
        await waitFor(() => expect(ui.queryByText(/Your statement found/)).toBeNull());
        rent = (await lastDraft()).payments.filter((p) => p.kind === 'rent');
        expect(rent.map((p) => p.id)).toEqual(['swipe-rent-0', 'swipe-rent-1', 'swipe-rent-2']);
        expect(rent.every((p) => p.amount === 529 && p.source === 'manual')).toBe(true);
    });

    it('subscriptions alone replace nothing and no line is shown', async () => {
        const ui = await renderFlow(extras());
        await upload(ui, [found('b', 'Spotify', 'other', 11, END)]);
        await waitFor(() => expect(lastWritten().payments.map((p) => p.id)).toContain('stmt-b'));
        expect((await lastDraft()).payments.map((p) => p.id)).toEqual(expect.arrayContaining(['swipe-rent-0', 'swipe-bills-0', 'manual-1']));
        expect(ui.queryByText(/Your statement replaced/)).toBeNull();
    });

    it('a second statement replaces the first one\'s rows and still leaves the swipe and hand-typed rows alone', async () => {
        const ui = await renderFlow(extras());
        await upload(ui, [found('b', 'Spotify', 'other', 11, END)]);
        await waitFor(() => ui.getByLabelText('Spotify'));
        await upload(ui, [found('c', 'Disney+', 'other', 8, END)]);
        await waitFor(() => ui.getByLabelText('Disney+'));
        expect(ui.queryByLabelText('Spotify')).toBeNull();
        expect((await lastDraft()).payments.map((p) => p.id).sort()).toEqual(['manual-1', 'stmt-c', 'swipe-bills-0', 'swipe-rent-0']);
    });

    it('a statement with nothing regular says so without touching anything', async () => {
        const ui = await renderFlow(extras());
        mockPickStatements.mockResolvedValue(FILES);
        mockScanStatements.mockResolvedValue(stmtResult([]));
        fireEvent.press(ui.getByLabelText('Upload a bank statement'));
        await waitFor(() => ui.getByText(/Nothing regular showed up in your statement/));
        expect(ui.getByLabelText('Rent')).toBeTruthy();
    });
});

describe('saving the variant', () => {
    const REAL = { user: { id: 'user-1', is_anonymous: false, email: 'student@example.com' } };

    it('counts no first transaction when the swipe variant logged none', async () => {
        mockSession = REAL;
        mockSavePlan.mockResolvedValue(true);
        const onComplete = jest.fn();
        await renderFlow(storedDraft({
            screen: 'save', autoSaveOnSignIn: true, paymentsMode: 'added', spends: [],
            swipeAnswers: { rent: { yes: true, amount: 529, first: END } },
            swipeFor: { endDate: END, currencyCode: 'GBP' },
            payments: [{ id: 'swipe-rent-0', name: 'Rent', amount: 529, due: END, kind: 'rent', source: 'manual' }],
        }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
        expect(mockSavePlan).toHaveBeenCalledWith('user-1', expect.objectContaining({ variant: 'swipe', spends: [] }), expect.anything());
        expect(mockAnalytics.onboardingSpendsSaved?.mock.calls.length ?? 0).toBe(0);
        expect(mockMarkActivated).not.toHaveBeenCalled();
        expect(mockBumpStreak).not.toHaveBeenCalled();
        expect(mockAnalytics.onboardingCompleted).toHaveBeenCalledTimes(1);
    });
});

// Act warnings from the reveal's count-up are noise here.
afterEach(async () => { await act(async () => {}); });


describe('default six-habit flow', () => {
    const v3 = (over: Partial<PlanDraft> = {}) => storedDraft({
        swipeVersion: 3, screen: 'welcome', currencyConfirmed: true,
        swipeAnswers: Object.fromEntries(HABIT_CARDS.map(card => [card.id, { yes: false }])), ...over,
    });
    it('intro → six cards → currency → balance → tomorrow → plan → existing save', async () => {
        mockSwipeFlag = true;
        const ui = await renderFlow(null);
        fireEvent.press(ui.getByText('Start'));
        for (const card of HABIT_CARDS) {
            expect(ui.getByText(card.question)).toBeTruthy();
            expect(ui.queryByText('When is it next due?')).toBeNull();
            fireEvent.press(ui.getByLabelText('No'));
        }
        expect(ui.getByText('Which currency do you use?')).toBeTruthy();
        fireEvent.press(ui.getByText('Use this currency'));
        fireEvent.changeText(ui.getByLabelText('Money in your bank'), '0');
        fireEvent.press(ui.getByText('Choose my next payday'));
        fireEvent.press(ui.getByLabelText(formatWeekdayDayMonth(addDaysIso(TODAY, 1), 'en')));
        fireEvent.press(ui.getByText('Make my plan'));
        expect(ui.getByText('Here’s your plan.')).toBeTruthy();
        expect(ui.getByText(/£.*0/)).toBeTruthy();
        fireEvent.press(ui.getByText('Save my plan'));
        await waitFor(() => expect(lastWritten().screen).toBe('save'));
        expect(mockAnalytics.onboardingSwipeAnswered).toHaveBeenCalledTimes(6);
        expect(mockAnalytics.onboardingStepCompleted).toHaveBeenCalledWith('currency');
    });
    it('uses a half-onboarded account’s profile currency before balance entry', async () => {
        mockSession = { user: { id: 'fresh-profile', is_anonymous: false } };
        mockProfileCurrency = 'EUR';
        const ui = await renderFlow(v3({ screen: 'currency', balanceText: '', currencyConfirmed: false }));
        await waitFor(() => ui.getByLabelText('Change currency: EUR €'));
        expect(lastWritten().screen).toBe('currency');
        fireEvent.press(ui.getByText('Use this currency'));
        expect(ui.getByText('€')).toBeTruthy();
    });
    it('preserves a confirmed draft currency when a profile arrives', async () => {
        mockSession = { user: { id: 'fresh-profile', is_anonymous: false } };
        mockProfileCurrency = 'EUR';
        const ui = await renderFlow(v3({ screen: 'currency', balanceText: '', currencyConfirmed: true }));
        await waitFor(() => expect(mockWrite).toHaveBeenCalled());
        expect(ui.getByLabelText('Change currency: GBP £')).toBeTruthy();
    });
    it('back removes the last answer and immediate persisted state resumes on that card', async () => {
        const ui = await renderFlow(v3({ screen: 'currency' }));
        fireEvent.press(ui.getByLabelText('Back'));
        expect(ui.getByText('Do you pay rent?')).toBeTruthy();
        await waitFor(() => expect(lastWritten().swipeAnswers?.rent).toBeUndefined());
        const stored = lastWritten(); ui.unmount(); __resetPlanScreenTracking();
        const resumed = await renderFlow(stored);
        expect(resumed.getByText('Do you pay rent?')).toBeTruthy();
        fireEvent.press(resumed.getByLabelText('Yes'));
        expect(resumed.getByText('Which currency do you use?')).toBeTruthy();
    });
    it('later dates reaches 26 weeks and back keeps a large bank balance', async () => {
        const ui = await renderFlow(v3({ screen: 'money', balanceText: '10000000', dateMode: 'target' }));
        fireEvent.press(ui.getByText('Choose my next payday'));
        for (let i = 0; i < 4; i++) fireEvent.press(ui.getByText('Show later dates'));
        expect(ui.queryByText('Show later dates')).toBeNull();
        fireEvent.press(ui.getByLabelText(formatWeekdayDayMonth(addDaysIso(TODAY, 182), 'en')));
        fireEvent.press(ui.getByLabelText('Back'));
        expect(ui.getByLabelText('Money in your bank').props.value).toBe('10000000');
        fireEvent.press(ui.getByText('Choose my next payday'));
        fireEvent.press(ui.getByText('Make my plan'));
        expect(ui.getByText('Here’s your plan.')).toBeTruthy();
    });
    it('non-GBP requires amounts and an invalid edit cannot save the prior value', async () => {
        const ui = await renderFlow(v3({ screen: 'reveal', currencyCode: 'EUR', currencySymbol: '€',
            swipeAnswers: { ...v3().swipeAnswers, groceries: { yes: true } } }));
        expect(ui.getByLabelText('Save my plan').props.accessibilityState.disabled).toBe(true);
        fireEvent.press(ui.getByText('Food shopping'));
        for (const value of ['5', '50', '500']) fireEvent.changeText(ui.getAllByLabelText('Food shopping until payday').find(node => node.props.onChangeText)!, value);
        await waitFor(() => expect(lastWritten().swipeAnswers?.groceries.amount).toBe(500));
        expect(ui.getByLabelText('Save my plan').props.accessibilityState.disabled).toBe(false);
        fireEvent.changeText(ui.getAllByLabelText('Food shopping until payday').find(node => node.props.onChangeText)!, '');
        expect(ui.getByLabelText('Save my plan').props.accessibilityState.disabled).toBe(true);
        fireEvent.changeText(ui.getAllByLabelText('Food shopping until payday').find(node => node.props.onChangeText)!, '0');
        expect(ui.getByLabelText('Save my plan').props.accessibilityState.disabled).toBe(false);
    });
});
