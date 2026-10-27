/**
 * The vNext onboarding candidate end to end inside the real PlanOnboardingFlow
 * (docs/verification/onboarding-vnext). Everything below the screens is real —
 * the draft store, planBills, computePlan — except the server save, auth and
 * the native modules this harness cannot load.
 *
 *  (a) selection: vNext is the default (flag on); the rollback flag, an explicit
 *      choice and a resumed draft each keep their own flow.
 *  (b) the journey: Welcome → Money → Date → Bills → Your plan, with errors that
 *      wait for an attempt and a number that is the shared calculation's.
 *  (c) every plan state leads with its own words and its own primary action.
 *  (d) save: a new account goes straight to Home ('home'), a returning account
 *      is never seeded (and is told once, on Home, that its plan was kept), and a
 *      failure keeps the draft and says so truthfully.
 *  (e) Android's hardware Back steps back exactly like the header's Back.
 */

import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({ AppleAuthenticationButton: () => null, AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' }, AppleAuthenticationButtonStyle: { WHITE: 'WHITE' } }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ EncodingType: { Base64: 'base64' }, readAsStringAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('react-native-gesture-handler', () => {
    const builder: object = new Proxy({}, { get: () => () => builder });
    return { Gesture: { Pan: () => builder }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));
let mockVNextFlag = false;
let mockBotFlag = false;
jest.mock('../lib/featureFlags', () => ({ isSwipeOnboardingEnabled: () => true, isOnboardingVNextEnabled: () => mockVNextFlag, isAccessPilotEnabled: () => false, isBotOnboardingEnabled: () => mockBotFlag }));
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(),
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { currency_code: null } }) }) }) }),
        auth: { getSession: jest.fn(), signOut: jest.fn(async () => ({ error: null })), signInAnonymously: jest.fn(), resend: jest.fn(async () => ({ error: null })) },
    },
}));
const mockAnalytics: Record<string, jest.Mock> = {};
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalytics[key] ??= jest.fn()) }),
    markActivatedOnce: jest.fn(async () => undefined),
    track: jest.fn(),
}));
let mockSession: unknown = null;
const mockSignInWithApple = jest.fn(async (): Promise<{ error: Error | null }> => ({ error: null }));
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ session: mockSession, signUp: jest.fn(), signInWithApple: () => mockSignInWithApple(), signInWithGoogle: jest.fn(), refreshProfile: jest.fn() }),
}));
// The save screen's offline line reads the network context lazily; this harness is online.
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: jest.fn() }));
jest.mock('../components/CreatorPromoCard', () => ({ CreatorPromoCard: () => null }));
// The bot's 3D scene needs a navigator (useIsFocused) and a WebView; the flow only drives its handle.
jest.mock('../components/stashPet/StashScene', () => {
    const React = jest.requireActual<typeof import('react')>('react');
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    const StashScene = React.forwardRef((_props: unknown, ref: React.Ref<unknown>) => {
        React.useImperativeHandle(ref, () => ({ fx: jest.fn(), widget: jest.fn(), react: jest.fn(), pause: jest.fn(), focus: jest.fn() }));
        return React.createElement(View, { testID: 'stash-scene' });
    });
    return { StashScene, canShowStash3D: () => false };
});
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => undefined) }));
const mockSavePlan = jest.fn(async (..._args: unknown[]) => true);
jest.mock('../lib/plan/planPersist', () => ({ savePlan: (...args: unknown[]) => mockSavePlan(...args) }));
jest.mock('../lib/referral', () => ({ getPendingReferralCode: async () => null, capturePendingReferralCode: jest.fn(async () => undefined) }));
jest.mock('../lib/plan/spendScan', () => ({ pickSpendScreenshots: jest.fn(), prepareSpendScan: jest.fn(), scanSpendScreenshots: jest.fn() }));
jest.mock('../lib/scanTransactions', () => ({ deletePickerCacheCopies: jest.fn() }));
const mockPickStatements = jest.fn();
const mockScanStatements = jest.fn();
jest.mock('../lib/plan/statementScan', () => ({
    ensureScanSession: jest.fn(async () => {}),
    pickStatementFiles: (...args: unknown[]) => mockPickStatements(...args),
    scanStatements: (...args: unknown[]) => mockScanStatements(...args),
}));
jest.mock('../lib/regionDetector', () => ({ detectDefaultCurrency: () => ({ code: 'GBP', symbol: '£' }) }));
jest.mock('../lib/webAudit', () => ({ ...jest.requireActual('../lib/webAudit'), loadWebAuditForPrefill: async () => null }));

import * as AppleAuthentication from 'expo-apple-authentication';
import { PlanOnboardingFlow, __resetPlanScreenTracking } from '../components/onboarding/plan/PlanOnboardingFlow';
import type { PlanDraft, PlanScreen } from '../components/onboarding/plan/types';
import { formatMoney } from '../components/onboarding/plan/ui/format';
import { DEV_FLOW_OVERRIDE_KEY } from '../lib/plan/onboardingFlow';
import { emptyBill, syncBillPayments, type PlanBill } from '../lib/plan/planBills';
import { emptyDraft, readPlanDraft, writePlanDraft } from '../lib/plan/planDraft';
import { addDaysIso, formatDayMonth, todayIso } from '../lib/plan/planMath';
import { HABIT_CARDS } from '../lib/plan/swipeV3';
import { PLAN_DRAFT_KEY } from '../components/onboarding/plan/types';

const TODAY = todayIso();
const END = addDaysIso(TODAY, 10);
const money = (n: number) => formatMoney(n, '£', 'en');
const rent = (over: Partial<PlanBill> = {}): PlanBill => ({
    ...emptyBill('rent', 'bill-rent'), amount: 200, amountBasis: 'entered', due: addDaysIso(TODAY, 3), dueBasis: 'entered', ...over,
});

/** A vNext draft as the flow stores it: its payment rows synced from its bills. */
async function seedVNext(screen: PlanScreen, over: Partial<PlanDraft> = {}) {
    const draft: PlanDraft = {
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
        variant: 'vnext', vnextVersion: 1, screen,
        balanceText: '500', reserveText: '', endDate: END, dateMode: 'date', dateAnswered: true,
        bills: [rent()], billsAnswer: 'listed',
        ...over,
    };
    await writePlanDraft({ ...draft, ...syncBillPayments(draft, TODAY) });
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const stored = async () => JSON.parse((await AsyncStorage.getItem(PLAN_DRAFT_KEY)) ?? 'null') as PlanDraft;

beforeEach(async () => {
    jest.clearAllMocks();
    __resetPlanScreenTracking();
    await AsyncStorage.clear();
    mockSession = null;
    mockVNextFlag = false;
    mockBotFlag = false;
    mockSavePlan.mockImplementation(async () => true);
});

/* ---------------------------------------------------------------------- (a) */

describe('(a) selection', () => {
    it('with the rollback flag off (STASH_ONBOARDING_VNEXT=0), a fresh draft is the swipe flow', async () => {
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Let’s learn how you spend.')).toBeTruthy());
        expect(ui.queryByText('Know what you can spend.')).toBeNull();
    });

    it('with the production default (flag on), a fresh draft starts the vNext Welcome', async () => {
        mockVNextFlag = true;
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Know what you can spend.')).toBeTruthy());
        await flush();
        expect(await stored()).toMatchObject({ variant: 'vnext', vnextVersion: 1, screen: 'welcome' });
    });

    it('the development flow picker starts a fresh vNext draft, recorded once', async () => {
        await AsyncStorage.setItem(DEV_FLOW_OVERRIDE_KEY, 'vnext');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Know what you can spend.')).toBeTruthy());
        expect(ui.getByText('A simple plan for your pay, loan or allowance.')).toBeTruthy();
        expect(ui.getByText('No bank connection needed.')).toBeTruthy();
        // The Welcome shows a labelled example number, not an unlabelled bar.
        expect(ui.getByText('An example')).toBeTruthy();
        // The daily average is said once, under the example week; the lead does not repeat it.
        expect(ui.getAllByText(/a day$/)).toHaveLength(1);
        expect(ui.getByTestId('vnext-welcome-example').props.accessibilityLabel).toBe(`${money(232.96)} a week`);
        // The 14-day tick only shows when the server says the offer is open here.
        expect(ui.queryByTestId('vnext-welcome-offer')).toBeNull();
        await flush();
        expect(await stored()).toMatchObject({ variant: 'vnext', vnextVersion: 1, dateAnswered: false, billsAnswer: null, bills: [] });
        expect(mockAnalytics.setOnboardingFlowVariant).toHaveBeenCalledWith('vnext');
        expect(mockAnalytics.onboardingStarted).toHaveBeenCalledTimes(1);
    });

    it('the flag turns vNext on for fresh drafts only; a resumed swipe draft keeps its flow', async () => {
        mockVNextFlag = true;
        await writePlanDraft({
            ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
            variant: 'swipe', swipeVersion: 3, screen: 'welcome',
            swipeAnswers: Object.fromEntries(HABIT_CARDS.slice(0, 0).map((c) => [c.id, { yes: false }])),
        });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Let’s learn how you spend.')).toBeTruthy());
        expect(ui.queryByText('Know what you can spend.')).toBeNull();
    });
});

/* ------------------------------------------------- Stash Bot leads sign-up */

describe('Stash Bot leads sign-up (botOnboarding)', () => {
    it('meets the bot first, keeps its colour and name, hosts each step and folds the statement into Bills', async () => {
        mockBotFlag = true;
        await AsyncStorage.setItem(DEV_FLOW_OVERRIDE_KEY, 'vnext');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Meet your Stash Bot')).toBeTruthy());
        expect(ui.queryByText('Know what you can spend.')).toBeNull();
        expect(ui.getByText('Build my plan with Bix')).toBeTruthy();
        // Two choices, both already made; each one gets a reaction line.
        fireEvent.press(ui.getByTestId('vnext-meet-colour-sky'));
        expect(ui.getByTestId('vnext-meet-line').props.children).toBe('Sky? Ooh, very me.');
        fireEvent.press(ui.getByTestId('vnext-meet-shuffle'));
        expect(ui.getByTestId('vnext-meet-line').props.children).toBe('Pip. Yes. That’s my name now.');
        await flush();
        expect(await stored()).toMatchObject({ botName: 'Pip', botColour: 'sky' });
        expect(JSON.parse((await AsyncStorage.getItem('stash_bot_pending_identity_v1')) ?? 'null')).toEqual({ name: 'Pip', colour: 'sky' });
        fireEvent.press(ui.getByText('Build my plan with Pip'));

        // Money: the line answers the kind of number, not each keystroke.
        await waitFor(() => expect(ui.getByText('How much do you have available now?')).toBeTruthy());
        expect(ui.getByTestId('vnext-money-bot-line').props.children).toBe('Right, let’s do this. A rough number’s fine. I won’t judge.');
        fireEvent.changeText(ui.getByTestId('vnext-balance'), '500');
        await flush();
        expect(ui.getByTestId('vnext-money-bot-line').props.children).toBe(`${money(500)}. I’ll guard it with my life.`);
        fireEvent.press(ui.getByText('Choose my date'));

        // Date, then straight to Bills: no separate statement step.
        await waitFor(() => expect(ui.getByText('When do you next get money?')).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-date-unknown'));
        await flush();
        expect(ui.getByTestId('vnext-date-bot-line').props.children).toBe('28 days. A marathon. I’ve stretched.');
        fireEvent.press(ui.getByText('Add upcoming bills'));
        const end = formatDayMonth(addDaysIso(TODAY, 28), 'en');
        await waitFor(() => expect(ui.getByText(`What needs paying before ${end}?`)).toBeTruthy());
        expect(ui.queryByText('Got a bank statement?')).toBeNull();
        expect(ui.getByTestId('vnext-statement-card')).toBeTruthy();
        expect(ui.getByText('Let Pip find them from a bank statement')).toBeTruthy();
        // One way to the statement while the list is empty: the card, not the row as well.
        expect(ui.queryByLabelText('Find bills from a statement')).toBeNull();
        // Back from Bills goes to the date, not the step that is no longer there.
        fireEvent.press(ui.getByLabelText('Back'));
        await waitFor(() => expect(ui.getByText('When do you next get money?')).toBeTruthy());
        fireEvent.press(ui.getByText('Add upcoming bills'));
        await waitFor(() => expect(ui.getByTestId('vnext-nothing-due')).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-nothing-due'));
        await flush();
        expect(ui.getByTestId('vnext-bills-bot-line').props.children).toBe('Nothing due? Lucky us.');
        expect(ui.queryByTestId('vnext-statement-card')).toBeNull();
        fireEvent.press(ui.getByText('See my plan'));

        await waitFor(() => expect(ui.getByText('You can spend')).toBeTruthy());
        expect(ui.getByTestId('vnext-reveal-bot-line').props.children).toMatch(/ a day! We can work with that\.$/);
    });

    it('with the flag off, nothing about the bot shows', async () => {
        await AsyncStorage.setItem(DEV_FLOW_OVERRIDE_KEY, 'vnext');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Know what you can spend.')).toBeTruthy());
        expect(ui.queryByText('Meet your Stash Bot')).toBeNull();
        await flush();
        expect(await AsyncStorage.getItem('stash_bot_pending_identity_v1')).toBeNull();
    });
});

/* ---------------------------------------------------------------------- (b) */

describe('(b) the journey', () => {
    it('Welcome → Money → Date → Bills → plan, with the shared number', async () => {
        await AsyncStorage.setItem(DEV_FLOW_OVERRIDE_KEY, 'vnext');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Build my plan')).toBeTruthy());
        fireEvent.press(ui.getByText('Build my plan'));

        // Money: an untouched empty field is not scolded; an attempt is.
        await waitFor(() => expect(ui.getByText('How much do you have available now?')).toBeTruthy());
        expect(ui.queryByText('Enter how much you have. 0 is fine.')).toBeNull();
        fireEvent.press(ui.getByText('Choose my date'));
        expect(ui.getByText('Enter how much you have. 0 is fine.')).toBeTruthy();
        fireEvent.changeText(ui.getByTestId('vnext-balance'), '500');
        await flush();
        expect(ui.queryByText('Enter how much you have. 0 is fine.')).toBeNull();
        // The less common cases wait behind one row until asked for.
        expect(ui.getByText('More options')).toBeTruthy();
        expect(ui.queryByTestId('vnext-overdrawn')).toBeNull();
        fireEvent.press(ui.getByText('Choose my date'));

        // Date: nothing is pre-chosen; "I don't know yet" names a chosen period.
        await waitFor(() => expect(ui.getByText('When do you next get money?')).toBeTruthy());
        expect(ui.getByText('Pick the day it arrives.')).toBeTruthy();
        fireEvent.press(ui.getByTestId('vnext-date-unknown'));
        await flush();
        expect(ui.getByText('A period you chose, not a payday.')).toBeTruthy();
        // One number, once: no "before bills" preview before the plan.
        expect(ui.queryByText(/Before bills: about/)).toBeNull();
        fireEvent.press(ui.getByText('Add upcoming bills'));
        // The optional statement step: "Later" goes straight to the bills list.
        await waitFor(() => expect(ui.getByText('Got a bank statement?')).toBeTruthy());
        fireEvent.press(ui.getByText('Later, I’ll add bills myself'));

        // Bills: "Nothing due" is a choice in the list, and "See my plan" is always live.
        const end = formatDayMonth(addDaysIso(TODAY, 28), 'en');
        await waitFor(() => expect(ui.getByText(`What needs paying before ${end}?`)).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-nothing-due'));
        await flush();
        fireEvent.press(ui.getByText('See my plan'));

        await waitFor(() => expect(ui.getByText('You can spend')).toBeTruthy());
        // £500 over 28 days: £125 a week.
        expect(ui.getByTestId('vnext-hero-amount').props.accessibilityLabel).toBe(`${money(125)} a week`);
        // "Nothing is due": no bills are set aside, so the bar has no Bills legend (the number and until-line say it all).
        expect(ui.queryByText(/set aside for bills/i)).toBeNull();
        // ... and no "Bills £0" row (an amber dot and a zero are noise): the note carries it.
        expect(ui.queryByText(/^Bills /, { includeHiddenElements: true })).toBeNull();
        expect(ui.queryByTestId('plan-shape-bills')).toBeNull();
        expect(ui.getByText('You said nothing is due')).toBeTruthy();
        expect(ui.getByText('Save my plan')).toBeTruthy();
        const draft = await stored();
        expect(draft).toMatchObject({ variant: 'vnext', dateMode: 'target', dateAnswered: true, billsAnswer: 'none', paymentsMode: 'none' });
        expect(mockAnalytics.onboardingRevealViewed).toHaveBeenCalledWith(expect.objectContaining({ result: 'positive', bills_state: 'none_due', has_reserve: false }));
    });

    it('"See my plan" is always live: with nothing entered it shows the plan before bills', async () => {
        await seedVNext('payments', { bills: [], billsAnswer: null });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('See my plan')).toBeTruthy());
        // One list: four kinds and the other honest answer; no separate "later" link.
        expect(ui.getByTestId('vnext-kind-rent')).toBeTruthy();
        expect(ui.getByTestId('vnext-nothing-due')).toBeTruthy();
        expect(ui.queryByText("I'll add bills later")).toBeNull();
        fireEvent.press(ui.getByText('See my plan'));
        await waitFor(() => expect(ui.getByText('Before remaining bills')).toBeTruthy());
        expect(await stored()).toMatchObject({ billsAnswer: 'later', screen: 'reveal' });
    });

    it('a bill the person typed without a date is counted conservatively, never called an estimate', async () => {
        await seedVNext('payments', { bills: [], billsAnswer: null });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByTestId('vnext-kind-rent')).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-kind-rent'));
        await flush();
        const bill = (await stored()).bills?.[0];
        expect(bill).toMatchObject({ kind: 'rent', amount: null });
        fireEvent.changeText(ui.getByTestId(`vnext-bill-amount-${bill!.id}`), '200');
        await flush();
        // The total row names itself; the amount sits on the right.
        expect(ui.getByText('Set aside for bills')).toBeTruthy();
        expect(ui.getByTestId('vnext-bills-set-aside').props.children).toBe(money(200));
        fireEvent.press(ui.getByText('See my plan'));
        await waitFor(() => expect(ui.getByText('You can spend')).toBeTruthy());
        // 500 − 200 over 10 days is £30 a day, £210 a week.
        expect(ui.getByTestId('vnext-hero-amount').props.accessibilityLabel).toBe(`${money(210)} a week`);
        expect(ui.getByText(`Counts Rent once, before ${formatDayMonth(END, 'en')} (no date set)`)).toBeTruthy();
        expect(ui.queryByText(/estimated/i)).toBeNull();
    });

    it('only a typical amount is called an estimate', async () => {
        await seedVNext('reveal', { bills: [rent({ amountBasis: 'estimate' })] });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Estimated weekly spending')).toBeTruthy());
        expect(ui.getByText('Includes estimated amounts: Rent')).toBeTruthy();
        expect(ui.queryByTestId('vnext-undated-note')).toBeNull();
    });

    it('a bad bill amount is the one thing that holds "See my plan" back, and it says what to fix', async () => {
        await seedVNext('payments', { bills: [], billsAnswer: null });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByTestId('vnext-kind-rent')).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-kind-rent'));
        await flush();
        const bill = (await stored()).bills?.[0];
        fireEvent.changeText(ui.getByTestId(`vnext-bill-amount-${bill!.id}`), 'abc');
        await flush();
        fireEvent.press(ui.getByText('See my plan'));
        expect(ui.getByText('Check the amounts you entered.')).toBeTruthy();
        expect((await stored()).screen).toBe('payments');
    });

    it('Back from the plan keeps every answer', async () => {
        await seedVNext('reveal');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('You can spend')).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-back'));
        // Rent is listed as its bill now, so its Add row is gone.
        await waitFor(() => expect(ui.getByTestId('vnext-bill-bill-rent')).toBeTruthy());
        expect(ui.queryByTestId('vnext-kind-rent')).toBeNull();
        expect(await stored()).toMatchObject({ balanceText: '500', billsAnswer: 'listed', bills: [rent()] });
    });

    it('records when the balance was stated, which the first-use scan anchors on', async () => {
        await seedVNext('money');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByTestId('vnext-balance')).toBeTruthy());
        const before = Date.now();
        fireEvent.changeText(ui.getByTestId('vnext-balance'), '640');
        await flush();
        const draft = await stored();
        expect(draft.balanceText).toBe('640');
        expect(Date.parse(draft.balanceAt ?? '')).toBeGreaterThanOrEqual(before - 1000);
    });
});

/* ---------------------------------------------------------------------- (c) */

describe('(c) plan states', () => {
    const cases: [string, Partial<PlanDraft>, string, string, string | null][] = [
        ['positive, entered bills', {}, 'You can spend', 'Save my plan', null],
        ['shortfall from bills', { balanceText: '100', bills: [rent({ amount: 150 })] }, `${money(50)} short for the bills included`, 'Review bills', 'Save current picture'],
        ['exactly zero', { balanceText: '200' }, 'Nothing left after the bills included', 'Review my plan', 'Save current picture'],
        ['partly unknown bills', { bills: [rent(), emptyBill('bills', 'bill-x')] }, 'Before remaining bills', 'Save my estimate', 'Add bills'],
        ['bills added later', { bills: [], billsAnswer: 'later' }, 'Before remaining bills', 'Save my estimate', 'Add bills'],
        ['shortfall from the reserve', { balanceText: '500', reserveText: '400' }, `${money(100)} short after the money you’re keeping aside`, 'Change money kept aside', 'Save current picture'],
        ['missing bills answer', { bills: [], billsAnswer: null }, 'Add upcoming bills to see your plan', 'Add upcoming bills', null],
    ];
    it.each(cases)('%s', async (_name, over, heading, primary, secondary) => {
        await seedVNext('reveal', over);
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText(heading)).toBeTruthy());
        expect(ui.getAllByText(primary).length).toBeGreaterThan(0);
        if (secondary) expect(ui.getByText(secondary)).toBeTruthy();
        // A shortfall or zero never shows a celebratory per-day hero.
        if (/short|Nothing left/.test(heading)) expect(ui.queryByTestId('vnext-hero-amount')).toBeNull();
    });
});

/* ---------------------------------------------------------------------- (d) */

describe('(d) save', () => {
    const user = { user: { id: 'u1', is_anonymous: false, email: 'a@b.co' } };

    it('a new account saves the vNext draft and goes straight to Home', async () => {
        mockSession = user;
        await seedVNext('save', { reserveText: '100' });
        const onComplete = jest.fn();
        const ui = render(<PlanOnboardingFlow onComplete={onComplete} />);
        await waitFor(() => expect(ui.getByText('Keep your plan.')).toBeTruthy());
        expect(ui.getByText('Not saved yet')).toBeTruthy();
        expect(ui.getByTestId('vnext-save-summary')).toBeTruthy();
        fireEvent.press(ui.getByText('Save my plan'));
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true, 'home'));
        expect(mockSavePlan).toHaveBeenCalledTimes(1);
        expect(mockSavePlan.mock.calls[0][1]).toMatchObject({ variant: 'vnext', reserveText: '100', billsAnswer: 'listed' });
        expect(mockAnalytics.onboardingCompleted).toHaveBeenCalledWith({ outcome: 'plan_saved' });
        expect(JSON.parse((await AsyncStorage.getItem('first_use_v1:u1')) ?? '{}')).toMatchObject({ savedNoticePending: true });
    });

    it('an already-onboarded account writes nothing and is not told its plan was saved', async () => {
        mockSession = user;
        mockSavePlan.mockImplementation(async () => false);
        await seedVNext('save');
        const onComplete = jest.fn();
        const ui = render(<PlanOnboardingFlow onComplete={onComplete} />);
        await waitFor(() => expect(ui.getByText('Save my plan')).toBeTruthy());
        fireEvent.press(ui.getByText('Save my plan'));
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(false, 'home'));
        expect(mockAnalytics.onboardingCompleted).toHaveBeenCalledWith({ outcome: 'already_onboarded' });
        expect(await AsyncStorage.getItem('first_use_v1:u1')).toBeNull();
        // Nothing was written, so the answers were not used: Home says so once.
        expect(JSON.parse((await AsyncStorage.getItem('existing_account_notice_v1:u1')) ?? '{}')).toMatchObject({ pending: true });
    });

    it('a new account is not told "you already have an account"', async () => {
        mockSession = user;
        await seedVNext('save');
        const onComplete = jest.fn();
        const ui = render(<PlanOnboardingFlow onComplete={onComplete} />);
        await waitFor(() => expect(ui.getByText('Save my plan')).toBeTruthy());
        fireEvent.press(ui.getByText('Save my plan'));
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true, 'home'));
        expect(await AsyncStorage.getItem('existing_account_notice_v1:u1')).toBeNull();
    });

    it('a failed Apple sign-in keeps every answer and shows one translated line, not the system error', async () => {
        mockSignInWithApple.mockImplementationOnce(async () => ({ error: new Error('The authorization attempt failed for an unknown reason') }));
        await seedVNext('save', { reserveText: '100' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Keep your plan.')).toBeTruthy());
        // The native Apple button carries no label in tests; press it by type.
        fireEvent.press(ui.UNSAFE_getByType(AppleAuthentication.AppleAuthenticationButton));
        await waitFor(() => expect(ui.getByText(/Sign-in didn.t complete/)).toBeTruthy());
        expect(ui.queryByText(/unknown reason/)).toBeNull();
        expect(ui.getByText('Try Apple again')).toBeTruthy();
        expect(await stored()).toMatchObject({ variant: 'vnext', screen: 'save', reserveText: '100', billsAnswer: 'listed' });
    });

    it('a failed save keeps the draft, says so only once storage confirms it, and can be retried', async () => {
        mockSession = user;
        mockSavePlan.mockImplementationOnce(async () => { throw new Error('plan_save_failed'); });
        await seedVNext('save');
        const onComplete = jest.fn();
        const ui = render(<PlanOnboardingFlow onComplete={onComplete} />);
        await waitFor(() => expect(ui.getByText('Save my plan')).toBeTruthy());
        fireEvent.press(ui.getByText('Save my plan'));
        await waitFor(() => expect(ui.getByText(/Your plan is still on this device/)).toBeTruthy());
        expect(onComplete).not.toHaveBeenCalled();
        expect(await stored()).toMatchObject({ variant: 'vnext', screen: 'save' });
        fireEvent.press(ui.getByText('Save my plan'));
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true, 'home'));
        expect(mockSavePlan).toHaveBeenCalledTimes(2);
    });
});

/* ---------------------------------------------------------------------- (e) */

describe('(e) Android hardware Back', () => {
    let spy: jest.SpyInstance;
    let press: () => boolean | null | undefined;
    beforeEach(() => {
        press = () => false;
        spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_type: string, listener: () => boolean) => {
            press = listener;
            return { remove: jest.fn() };
        }) as never);
    });
    afterEach(() => spy.mockRestore());

    it('steps back one screen at a time, exactly where the header Back goes, and leaves Welcome to the system', async () => {
        await seedVNext('reveal');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('You can spend')).toBeTruthy());
        for (const expected of ['payments', 'statement', 'date', 'money', 'welcome'] as const) {
            let handled: boolean | null | undefined;
            await act(async () => { handled = press(); await new Promise((r) => setTimeout(r, 30)); });
            expect(handled).toBe(true);
            expect((await stored()).screen).toBe(expected);
        }
        expect(ui.getByText('Know what you can spend.')).toBeTruthy();
        // Welcome has nowhere to go: Back is not swallowed, so the app closes as it normally would.
        expect(press()).toBe(false);
    });

    it('is the same step as the header Back', async () => {
        await seedVNext('date');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('When do you next get money?')).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-back'));
        await flush();
        const viaHeader = (await stored()).screen;
        await seedVNext('date');
        ui.unmount();
        const again = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(again.getByText('When do you next get money?')).toBeTruthy());
        await act(async () => { press(); await new Promise((r) => setTimeout(r, 30)); });
        expect((await stored()).screen).toBe(viaHeader);
    });

    it('does not swallow Back for the swipe flow, which keeps its own behaviour', async () => {
        await writePlanDraft({
            ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
            variant: 'swipe', swipeVersion: 3, screen: 'welcome',
        });
        render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await flush();
        expect(press()).toBe(false);
    });
});

describe('time to plan', () => {
    it('is reported once, on the plan-viewed event, when the person started at Welcome', async () => {
        await AsyncStorage.setItem(DEV_FLOW_OVERRIDE_KEY, 'vnext');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Build my plan')).toBeTruthy());
        fireEvent.press(ui.getByText('Build my plan'));
        await waitFor(() => expect(ui.getByTestId('vnext-balance')).toBeTruthy());
        fireEvent.changeText(ui.getByTestId('vnext-balance'), '500');
        await flush();
        fireEvent.press(ui.getByText('Choose my date'));
        await waitFor(() => expect(ui.getByTestId('vnext-date-unknown')).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-date-unknown'));
        await flush();
        fireEvent.press(ui.getByText('Add upcoming bills'));
        // The optional statement step: "Later" goes straight to the bills list.
        await waitFor(() => expect(ui.getByText('Got a bank statement?')).toBeTruthy());
        fireEvent.press(ui.getByText('Later, I’ll add bills myself'));
        await waitFor(() => expect(ui.getByTestId('vnext-nothing-due')).toBeTruthy());
        fireEvent.press(ui.getByTestId('vnext-nothing-due'));
        await flush();
        fireEvent.press(ui.getByText('See my plan'));
        await waitFor(() => expect(mockAnalytics.onboardingRevealViewed).toHaveBeenCalledTimes(1));
        const props = mockAnalytics.onboardingRevealViewed.mock.calls[0][0] as Record<string, unknown>;
        expect(typeof props.time_to_plan_seconds).toBe('number');
        expect(props.time_to_plan_seconds as number).toBeGreaterThanOrEqual(0);
    });

    it('is left out for a draft resumed past Welcome rather than made up', async () => {
        await seedVNext('reveal');
        render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAnalytics.onboardingRevealViewed).toHaveBeenCalledTimes(1));
        expect(mockAnalytics.onboardingRevealViewed.mock.calls[0][0]).not.toHaveProperty('time_to_plan_seconds');
    });
});

describe('statement bills', () => {
    const due = addDaysIso(TODAY, 4);
    const row = (id: string, name: string, amount: number) => ({ id, name, merchant: name, amount, due, kind: 'other', selected: true });

    it('the statement step uploads one and lands on the bills it found, or skips to the bills list', async () => {
        await seedVNext('statement', { bills: [], billsAnswer: null });
        mockPickStatements.mockResolvedValue([{ name: 'statement.csv', uri: 'file:///s.csv' }]);
        mockScanStatements.mockResolvedValue({ fileName: 'statement.csv', bankName: null, closingBalance: null, found: [row('scan-0-netflix', 'Netflix', 11)] });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Got a bank statement?')).toBeTruthy());
        fireEvent.press(ui.getByText('Upload a statement'));
        fireEvent.press(await waitFor(() => ui.getByText(/^Add \d+ (payments?|bills?)$/)));
        await waitFor(() => expect(ui.getByText('1 regular payments added · statement.csv')).toBeTruthy());
        expect(await stored()).toMatchObject({ screen: 'payments', billsAnswer: 'listed' });
        expect((await stored()).bills).toEqual([expect.objectContaining({ id: 'bill-stmt-scan-0-netflix', amountBasis: 'statement' })]);

        // "Later" skips straight to the bills list, where the same option stays.
        ui.unmount();
        await seedVNext('statement', { bills: [], billsAnswer: null });
        const later = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(later.getByText('Got a bank statement?')).toBeTruthy());
        fireEvent.press(later.getByText('Later, I’ll add bills myself'));
        await waitFor(() => expect(later.getByLabelText('Find bills from a statement')).toBeTruthy());
        expect(await stored()).toMatchObject({ screen: 'payments', bills: [] });
    });

    it('a rescan never adds a second copy of a bill the person edited, and long names keep a valid id', async () => {
        const longName = 'A very long merchant name that goes on and on past any sensible limit Ltd';
        const longId = `scan-1-${longName.toLowerCase().replace(/[^a-z]+/g, '-')}`;
        await seedVNext('payments', { bills: [
            { ...emptyBill('other', 'bill-stmt-scan-0-netflix'), name: 'Netflix', amount: 12, amountBasis: 'entered', due, dueBasis: 'statement' },
        ], billsAnswer: 'listed' });
        mockPickStatements.mockResolvedValue([{ name: 'statement.csv', uri: 'file:///s.csv' }]);
        mockScanStatements.mockResolvedValue({ fileName: 'statement.csv', bankName: null, closingBalance: null,
            found: [row('scan-0-netflix', 'Netflix', 11), row(longId, longName, 30)] });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByLabelText('Find bills from a statement')).toBeTruthy());
        fireEvent.press(ui.getByLabelText('Find bills from a statement'));
        const add = await waitFor(() => ui.getByText(/^Add \d+ (payments?|bills?)$/));
        fireEvent.press(add);
        await flush();
        const bills = (await stored()).bills ?? [];
        expect(bills.filter((b) => b.id === 'bill-stmt-scan-0-netflix')).toEqual([expect.objectContaining({ amount: 12, amountBasis: 'entered' })]);
        expect(bills).toHaveLength(2);
        expect(bills.every((b) => b.id.length <= 80)).toBe(true);
        // The stored draft reads back with both bills (sanitizeBills keeps them).
        expect((await readPlanDraft())?.bills).toHaveLength(2);
    });
});

/* ------------------------------------------------------------- compatibility */

describe('draft compatibility', () => {
    it('an older bundle that does not know vNext resumes the same answers in the Questions flow', async () => {
        await seedVNext('payments');
        const raw = JSON.parse((await AsyncStorage.getItem(PLAN_DRAFT_KEY)) as string) as PlanDraft;
        // What an older reader keeps: it maps an unknown variant to Questions.
        await AsyncStorage.setItem(PLAN_DRAFT_KEY, JSON.stringify({ ...raw, variant: 'something-new' }));
        const asOld = await readPlanDraft();
        expect(asOld).toMatchObject({ variant: undefined, screen: 'payments', balanceText: '500', paymentsMode: 'added' });
        expect(asOld?.payments).toHaveLength(1);
        expect(asOld?.payments[0]).toMatchObject({ amount: 200, kind: 'rent' });
    });

    it('a vNext draft reads back with its own fields, dropping malformed bills alone', async () => {
        await seedVNext('reveal', { bills: [rent(), { id: 7 } as unknown as PlanBill], reserveText: '50' });
        const back = await readPlanDraft();
        expect(back).toMatchObject({ variant: 'vnext', vnextVersion: 1, reserveText: '50', billsAnswer: 'listed', dateAnswered: true });
        expect(back?.bills).toEqual([rent()]);
    });

    it('a vNext draft on a screen it does not have resumes at the date step', async () => {
        await seedVNext('spend' as PlanScreen);
        expect((await readPlanDraft())?.screen).toBe('date');
    });
});
