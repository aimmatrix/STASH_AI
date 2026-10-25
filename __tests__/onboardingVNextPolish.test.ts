/**
 * The small pure pieces behind the vNext polish pass (25 Oct 2026):
 *  · groupMoneyInput: thousands separators for display, never for the draft;
 *  · welcomeExample: the labelled sample number on Welcome;
 *  · vnextBackScreen: the one Back map the header and Android share;
 *  · typicalEstimateLines / undatedLines: "estimate" means a typical amount only;
 *  · revealHeading / revealSupportLine: the plan's words;
 *  · existingAccountNotice: the one-shot marker Home reads.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { groupMoneyInput } from '../components/onboarding/plan/ui/format';
import { revealHeading, revealSupportLine } from '../components/onboarding/plan/screens/VNextScreens';
import {
    VNEXT_SCREENS,
    billLines,
    emptyBill,
    typicalEstimateLines,
    undatedLines,
    vnextBackScreen,
    vnextOutcome,
    type PlanBill,
} from '../lib/plan/planBills';
import {
    EXISTING_ACCOUNT_NOTICE,
    clearExistingAccountNotice,
    hasExistingAccountNotice,
    markExistingAccountNotice,
} from '../lib/plan/existingAccountNotice';
import { emptyDraft } from '../lib/plan/planDraft';
import { addDaysIso, todayIso } from '../lib/plan/planMath';
import { WELCOME_EXAMPLE_DAILY, welcomeExample } from '../lib/plan/welcomeExample';
import { parseMoneyInput } from '../lib/parseMoneyInput';

// Hoisted above the imports by babel-jest; written here so the imports stay first.
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    selectionAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const TODAY = todayIso();
const END = addDaysIso(TODAY, 10);
const money = (n: number) => `£${n}`;

describe('groupMoneyInput (display only)', () => {
    it.each([
        ['1200', '1,200'],
        ['1200.5', '1,200.5'],
        ['1234567', '1,234,567'],
        ['12345.', '12,345.'],
        // A comma-decimal keyboard groups with the other mark.
        ['1200,5', '1.200,5'],
    ])('%s → %s', (raw, shown) => {
        expect(groupMoneyInput(raw)).toBe(shown);
    });

    it.each(['', '0', '250', '999.99', '12,345.67', 'abc', '1e5', '-1200'])('leaves %p alone', (raw) => {
        expect(groupMoneyInput(raw)).toBe(raw);
    });

    it('what it shows still parses to the same amount (parseMoneyInput accepts both)', () => {
        for (const raw of ['1200', '1200.5', '1234567']) {
            expect(parseMoneyInput(groupMoneyInput(raw), 'GBP')).toBe(parseMoneyInput(raw, 'GBP'));
        }
    });
});

describe('welcomeExample', () => {
    it('is the same believable daily figure for every currency with a minor unit', () => {
        for (const code of ['GBP', 'EUR', 'USD', 'OMR', 'NGN']) {
            expect(welcomeExample(code)).toEqual({ amount: WELCOME_EXAMPLE_DAILY, zeroDecimal: false });
        }
        expect(WELCOME_EXAMPLE_DAILY).toBe(33.28);
    });

    it('is a whole-unit figure, drawn without pence, where the currency has none', () => {
        expect(welcomeExample('JPY')).toEqual({ amount: 3300, zeroDecimal: true });
    });

    it('never throws on a code it does not know', () => {
        expect(welcomeExample('???')).toEqual({ amount: WELCOME_EXAMPLE_DAILY, zeroDecimal: false });
    });
});

describe('vnextBackScreen', () => {
    it('walks the journey backwards and leaves Welcome to the system', () => {
        expect(vnextBackScreen('save')).toBe('reveal');
        expect(vnextBackScreen('reveal')).toBe('payments');
        expect(vnextBackScreen('payments')).toBe('date');
        expect(vnextBackScreen('date')).toBe('money');
        expect(vnextBackScreen('money')).toBe('welcome');
        expect(vnextBackScreen('welcome')).toBeNull();
    });

    it('is the exact reverse of the vNext screen order', () => {
        const order = [...VNEXT_SCREENS];
        for (let i = 1; i < order.length; i++) expect(vnextBackScreen(order[i])).toBe(order[i - 1]);
    });
});

const draft = (bills: PlanBill[], over: Partial<ReturnType<typeof emptyDraft>> = {}) => ({
    ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
    variant: 'vnext' as const, vnextVersion: 1 as const, balanceText: '500', reserveText: '', endDate: END,
    dateMode: 'date' as const, dateAnswered: true, bills, billsAnswer: 'listed' as const, ...over,
});
const bill = (over: Partial<PlanBill>): PlanBill => ({ ...emptyBill('rent', 'bill-rent'), amount: 200, amountBasis: 'entered', ...over });

describe('what counts as an estimate', () => {
    it('a typed amount without a date is undated, not estimated', () => {
        const lines = billLines([bill({ due: null })], TODAY, END, 'GBP');
        expect(typicalEstimateLines(lines)).toEqual([]);
        expect(undatedLines(lines).map((l) => l.bill.id)).toEqual(['bill-rent']);
    });

    it('a typical amount is the only estimate, dated or not, and is never also "undated"', () => {
        const dated = billLines([bill({ amountBasis: 'estimate', due: addDaysIso(TODAY, 3) })], TODAY, END, 'GBP');
        const undated = billLines([bill({ amountBasis: 'estimate', due: null })], TODAY, END, 'GBP');
        expect(typicalEstimateLines(dated)).toHaveLength(1);
        expect(typicalEstimateLines(undated)).toHaveLength(1);
        expect(undatedLines(undated)).toEqual([]);
    });

    it('a bill that is not counted (no amount, or after the end) is neither', () => {
        const lines = billLines([bill({ amount: null, amountBasis: null }), bill({ id: 'late', due: addDaysIso(END, 5) })], TODAY, END, 'GBP');
        expect(typicalEstimateLines(lines)).toEqual([]);
        expect(undatedLines(lines)).toEqual([]);
    });
});

describe('the plan heading and support line', () => {
    const outcomeOf = (bills: PlanBill[], over = {}) => vnextOutcome(draft(bills, over), TODAY);

    it('says "Estimated" only for a typical amount; an undated typed bill keeps the plain heading', () => {
        const dated = addDaysIso(TODAY, 3);
        expect(revealHeading(outcomeOf([bill({ due: null })]), money)).toBe('Your daily spending plan');
        expect(revealHeading(outcomeOf([bill({ due: dated })]), money)).toBe('Your daily spending plan');
        expect(revealHeading(outcomeOf([bill({ due: dated, amountBasis: 'estimate' })]), money)).toBe('Estimated daily spending');
    });

    it('the support line is one sentence in the person’s terms, rounding the daily figure down from 10', () => {
        // 500 − 200 over 10 days = 30 a day, 200 set aside.
        const outcome = outcomeOf([bill({ due: addDaysIso(TODAY, 3) })]);
        expect(revealSupportLine(outcome, money)).toBe('About £30 a day for 10 days, with £200 set aside for bills.');
        // 17.85 a day over 28 days, nothing set aside → rounds down to £17.
        const noBills = vnextOutcome(draft([], { billsAnswer: 'none', endDate: addDaysIso(TODAY, 28) }), TODAY);
        expect(revealSupportLine(noBills, money)).toBe('About £17 a day for 28 days.');
    });

    it('keeps the pence under £10 a day and says "1 day" for a single day', () => {
        const small = vnextOutcome(draft([], { billsAnswer: 'none', balanceText: '47.5', endDate: addDaysIso(TODAY, 5) }), TODAY);
        expect(revealSupportLine(small, money)).toBe('About £9.5 a day for 5 days.');
        const one = vnextOutcome(draft([], { billsAnswer: 'none', balanceText: '20', endDate: addDaysIso(TODAY, 1) }), TODAY);
        expect(revealSupportLine(one, money)).toBe('About £20 a day for 1 day.');
    });

    it('has no sentence when there is no daily number to explain', () => {
        expect(revealSupportLine(outcomeOf([bill({ amount: 900, due: addDaysIso(TODAY, 3) })]), money)).toBeNull();
        expect(revealSupportLine(outcomeOf([], { billsAnswer: null }), money)).toBeNull();
    });
});

describe('existingAccountNotice', () => {
    beforeEach(async () => { await AsyncStorage.clear(); });

    it('is the one sentence Home says, once', () => {
        expect(EXISTING_ACCOUNT_NOTICE).toBe('You already have a Stash account, so we kept your existing plan.');
    });

    it('is recorded per account, read as pending, and gone once cleared', async () => {
        expect(await hasExistingAccountNotice('u1')).toBe(false);
        await markExistingAccountNotice('u1', new Date('2026-10-25T10:00:00.000Z'));
        expect(JSON.parse((await AsyncStorage.getItem('existing_account_notice_v1:u1')) ?? '{}')).toEqual({ pending: true, at: '2026-10-25T10:00:00.000Z' });
        expect(await hasExistingAccountNotice('u1')).toBe(true);
        // A second account on the same phone never inherits it.
        expect(await hasExistingAccountNotice('u2')).toBe(false);
        await clearExistingAccountNotice('u1');
        expect(await hasExistingAccountNotice('u1')).toBe(false);
    });

    it('treats unreadable storage as "nothing to say" and never throws', async () => {
        await AsyncStorage.setItem('existing_account_notice_v1:u1', '{not json');
        expect(await hasExistingAccountNotice('u1')).toBe(false);
        await expect(markExistingAccountNotice('')).resolves.toBeUndefined();
        expect(await hasExistingAccountNotice('')).toBe(false);
    });
});
