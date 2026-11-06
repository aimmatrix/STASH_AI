/**
 * Goal coach UI: one filled action, honest fallbacks, consequences visible
 * before "Use this plan", and a request id that survives a retry.
 */
jest.mock('expo-calendar', () => ({ requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../lib/analytics', () => ({
    Analytics: { goalPlanAccepted: jest.fn(), goalPlanRevised: jest.fn(), goalPlanCleared: jest.fn(), goalPlanSnoozed: jest.fn() },
}));
jest.mock('../lib/goalPlanReminders', () => ({
    ...jest.requireActual('../lib/goalPlanReminders'),
    getReminderPermission: jest.fn(async () => 'full'),
    ensureReminderPermission: jest.fn(async () => 'ready'),
}));
// The sheet reaches lib/goalPlans (the phone-reminder RPC), which loads the real client.
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(async () => ({ data: null, error: { code: 'PGRST202' } })), from: jest.fn() } }));
jest.mock('@gorhom/bottom-sheet', () => {
    const ReactModule = require('react');
    const Sheet = ReactModule.forwardRef((props: { children?: unknown }, ref: unknown) => {
        ReactModule.useImperativeHandle(ref, () => ({ expand: jest.fn(), close: jest.fn() }));
        return ReactModule.createElement(ReactModule.Fragment, null, props.children);
    });
    const Pass = (props: { children?: unknown }) => ReactModule.createElement(ReactModule.Fragment, null, props.children);
    return { __esModule: true, default: Sheet, BottomSheetScrollView: Pass };
});
jest.mock('../components/BottomSheetTextInput', () => {
    const ReactModule = require('react');
    return {
        BottomSheetTextInput: ReactModule.forwardRef((props: Record<string, unknown>, ref: unknown) =>
            ReactModule.createElement('TextInput', { ...props, ref })),
    };
});

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { GoalCoachSection } from '../components/goalCoach/GoalCoachSection';
import { GoalPlanSheet, type GoalPlanSheetRef } from '../components/goalCoach/GoalPlanSheet';
import { estimateCapacity, type CapacityInputs } from '../lib/goalCoach/capacity';
import { deriveCoachView } from '../lib/goalCoach/coach';
import type { GoalPlan } from '../lib/goalCoach/types';

const capInputs: CapacityInputs = {
    homeCurrency: 'GBP', goalCurrency: 'GBP', dataAvailable: true, isStretchMode: false,
    payCadence: 'monthly', monthlyIncome: 2000, monthlyBudget: null, cycleDaysTotal: 30,
    daysRemaining: 16, billsThisCycle: 800, upcomingBillsReserve: 200, cycleSpent: 1020,
    todaySpending: 0, pacingMode: 'normal', startOfDayLiquid: 1500, otherGoalHoldsThisCycle: 0,
};
const KNOWN = estimateCapacity(capInputs); // £20/week fits
const goal = { id: 'g1', name: 'Trip', target_amount: 300, current_amount: 20, target_date: null, currency: 'GBP' };
const today = new Date();
const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const plan = (over: Partial<GoalPlan> = {}): GoalPlan => ({
    id: 'p1', goalId: 'g1', userId: 'u1', amount: 20, currency: 'GBP', cadence: 'weekly', firstDueDate: todayKey,
    checkpointAmount: null, reason: null, constraintNote: null, reminders: 'in_app', snoozedUntil: null,
    revision: 1, acceptedAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: '', ...over,
});

describe('GoalCoachSection', () => {
    it('renders one filled action and the reasoning on request', () => {
        const view = deriveCoachView({ goal, plan: null, capacity: KNOWN, todayKey, activity: [] });
        const onAction = jest.fn();
        render(<GoalCoachSection view={view} note={null} capacity={KNOWN} currency="GBP" availability="ready" onAction={onAction} />);
        expect(screen.getByText('£20.00 a week fits your money')).toBeTruthy();
        // The filled label follows the goal's situation (lib/goalCoach/detailActions): no plan yet = set one up.
        fireEvent.press(screen.getByText('Set up a saving plan'));
        expect(onAction).toHaveBeenCalledWith('review_plan');
        expect(screen.queryByText(/leaves £100\.00/)).toBeNull();
        fireEvent.press(screen.getByText('Why this amount?'));
        expect(screen.getByText(/leaves £100\.00/)).toBeTruthy();
    });

    it('keeps progress usable and says why when plans are not available', () => {
        const view = deriveCoachView({ goal, plan: null, capacity: KNOWN, todayKey, activity: [] });
        const onAction = jest.fn();
        render(<GoalCoachSection view={view} note={null} capacity={KNOWN} currency="GBP" availability="unavailable" onAction={onAction} />);
        expect(screen.getByText(/Saving plans aren’t switched on yet/)).toBeTruthy();
        expect(screen.queryByText('Set up a saving plan')).toBeNull();
        fireEvent.press(screen.getByText('Record savings'));
        expect(onAction).toHaveBeenCalledWith('add_savings');
    });

    it('shows the Atlas note only as an extra line', () => {
        const view = deriveCoachView({ goal, plan: plan({ reason: 'Trip' }), capacity: KNOWN, todayKey, activity: [{ amount: 20, created_at: new Date().toISOString() }] });
        render(<GoalCoachSection view={view} note="That trip is getting closer." capacity={KNOWN} currency="GBP" availability="ready" onAction={jest.fn()} />);
        expect(screen.getByText('That trip is getting closer.')).toBeTruthy();
        expect(screen.getByText('Your plan: £20.00 a week')).toBeTruthy();
    });
});

describe('GoalPlanSheet', () => {
    const impact = { dailyBefore: 30, dailyAfter: 27.14, heldPerDayBefore: 0, heldPerDayAfter: 2.86, capped: false, reservesOff: false, homeCurrency: 'GBP', weekLeftBefore: null, weekLeftAfter: null };

    function setup(over: Partial<React.ComponentProps<typeof GoalPlanSheet>> = {}) {
        const ref = createRef<GoalPlanSheetRef>();
        const savePlan = jest.fn();
        let n = 0;
        const newRequestId = jest.fn(() => `req-${++n}`);
        const view = deriveCoachView({ goal, plan: over.plan ?? null, capacity: KNOWN, todayKey, activity: [] });
        render(
            <GoalPlanSheet
                ref={ref}
                goal={goal}
                plan={null}
                view={view}
                capacity={KNOWN}
                nextPaydayKey={null}
                impactFor={() => impact}
                savePlan={savePlan}
                clearPlan={jest.fn()}
                snooze={jest.fn()}
                newRequestId={newRequestId}
                {...over}
            />,
        );
        return { ref, savePlan, newRequestId };
    }

    it('prefills the checked amount and shows every consequence before saving', () => {
        const { ref } = setup();
        act(() => ref.current!.open('review'));
        expect(screen.getByDisplayValue('20')).toBeTruthy();
        expect(screen.getByText('Fits your money this pay cycle.')).toBeTruthy();
        expect(screen.getByText(/14 contributions · finish by/)).toBeTruthy();
        expect(screen.getByText('Daily spending today: £30.00 → £27.14')).toBeTruthy();
        expect(screen.getByText('Stash tracks your savings. No money moves.')).toBeTruthy();
        // Optional fields stay out of the first read.
        expect(screen.queryByText('What are you looking forward to about this?')).toBeNull();
    });

    it('shows the weekly figure, as Home does, when there is a week', () => {
        const { ref } = setup({ impactFor: () => ({ ...impact, weekLeftBefore: 210, weekLeftAfter: 190 }) });
        act(() => ref.current!.open('review'));
        expect(screen.getByText('Left this week: £210.00 → £190.00')).toBeTruthy();
        expect(screen.queryByText(/Daily spending today/)).toBeNull();
    });

    it('reuses the same request id when a save is retried, and mints a new one after a conflict', async () => {
        const { ref, savePlan } = setup();
        act(() => ref.current!.open('review'));
        savePlan.mockResolvedValueOnce({ status: 'error', code: 'network' });
        await act(async () => { fireEvent.press(screen.getByText('Use this plan')); });
        expect(screen.getByText(/Couldn’t save your plan/)).toBeTruthy();
        savePlan.mockResolvedValueOnce({ status: 'conflict', plan: null });
        await act(async () => { fireEvent.press(screen.getByText('Use this plan')); });
        expect(savePlan.mock.calls[0][1]).toBe(savePlan.mock.calls[1][1]);
        expect(screen.getByText(/changed on another device/)).toBeTruthy();
        savePlan.mockResolvedValueOnce({ status: 'saved', plan: plan(), duplicate: false });
        await act(async () => { fireEvent.press(screen.getByText('Use this plan')); });
        expect(savePlan.mock.calls[2][1]).not.toBe(savePlan.mock.calls[1][1]);
        expect(savePlan.mock.calls[2][0]).toMatchObject({ amount: 20, cadence: 'weekly', firstDueDate: todayKey, reminders: 'in_app' });
    });

    it('adjusting a plan keeps its weekday: it starts from the plan\'s next date, not today', async () => {
        // A weekly plan that started 3 days ago: its next date is 4 days from today.
        const dayKey = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
        const existing = plan({ firstDueDate: dayKey(-3) });
        const { ref, savePlan } = setup({ plan: existing });
        act(() => ref.current!.open('tight'));
        savePlan.mockResolvedValueOnce({ status: 'saved', plan: existing, duplicate: false });
        await act(async () => { fireEvent.press(screen.getByText('Use this plan')); });
        expect(savePlan.mock.calls[0][0]).toMatchObject({ amount: 10, cadence: 'weekly', firstDueDate: dayKey(4) });
    });

    it('labels an unchecked plan and a capped hold honestly', () => {
        const { ref } = setup({
            capacity: { status: 'unknown', reason: 'not_enough_history' },
            impactFor: () => ({ ...impact, capped: true }),
        });
        act(() => ref.current!.open('set'));
        fireEvent.changeText(screen.getByLabelText('Amount each time'), '50');
        expect(screen.getByText("Affordability hasn't been checked. This amount is your choice.")).toBeTruthy();
        expect(screen.getByText(/part of this plan isn’t protected/)).toBeTruthy();
    });

    it('offers a smaller step and a skip when the week is tight', () => {
        const { ref } = setup({ plan: plan({ amount: 40 }) });
        act(() => ref.current!.open('tight'));
        expect(screen.getByText('Make the next step smaller')).toBeTruthy();
        expect(screen.getByDisplayValue('20')).toBeTruthy();
        expect(screen.getByText('Skip this reminder')).toBeTruthy();
        expect(screen.getByText('Change my plan')).toBeTruthy();
        expect(screen.getByText(/Your plan, balance and daily number don’t change/)).toBeTruthy();
    });

    it('a when-paid plan has no dates and no daily-number hold', () => {
        const { ref } = setup();
        act(() => ref.current!.open('review'));
        fireEvent.press(screen.getByText('When money comes in'));
        expect(screen.queryByText('First one')).toBeNull();
        expect(screen.getByText(/No set dates, so no finish date/)).toBeTruthy();
        expect(screen.getByText(/won’t hold money back for this goal/)).toBeTruthy();
    });
});
