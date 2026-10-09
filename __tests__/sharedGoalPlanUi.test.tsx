/**
 * Shared goal plan UI: one primary action, consent before sharing, sharing
 * records no money, retries reuse one request id, private help publishes
 * nothing, and an unreadable plan never reads as "nobody committed".
 */
jest.mock('expo-calendar', () => ({ requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        sharedPlanReviewed: jest.fn(), sharedCommitmentShared: jest.fn(), sharedCommitmentEnded: jest.fn(),
        sharedCommitmentSnoozed: jest.fn(), sharedPlanFallback: jest.fn(),
    },
}));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
jest.mock('../lib/safeToSpendInputs', () => ({ loadSafeToSpendInputs: jest.fn(() => Promise.reject(new Error('offline'))) }));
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
import { SharedPlanSummary } from '../components/sharedGoalPlan/SharedPlanSummary';
import { SharedPlanSheet, type SharedPlanSheetRef } from '../components/sharedGoalPlan/SharedPlanSheet';
import { buildGroupPlan, dedupeRoster, type GroupPlanInput, type SharedCommitment } from '../lib/sharedGoalPlan/planning';
import { deriveSharedPlanView } from '../lib/sharedGoalPlan/view';

const today = new Date();
const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const weekly = (userId: string, amount: number): SharedCommitment => ({
    userId, amount, currency: 'GBP', cadence: 'weekly', firstDueDate: todayKey, revision: 1, acceptedAt: new Date(Date.now() - 86400000).toISOString(),
});
const input = (commitments: SharedCommitment[]): GroupPlanInput => ({
    goal: { target_amount: 600, current_amount: 360, target_date: null, currency: 'GBP' },
    roster: dedupeRoster([{ user_id: 'me', is_creator: true }, { user_id: 'b' }, { user_id: 'c' }]),
    commitments,
    activity: [],
    todayKey,
});

describe('SharedPlanSummary', () => {
    it('has no filled button of its own and opens the group plan by a named row', () => {
        const plan = buildGroupPlan(input([weekly('b', 10)]));
        const view = deriveSharedPlanView({ plan, viewerId: 'me', availability: 'ready', todayKey });
        const onOpenPlan = jest.fn();
        const onAction = jest.fn();
        render(<SharedPlanSummary view={view} loading={false} isOwner={false} hasOwnCommitment={false} onOpenPlan={onOpenPlan} onAction={onAction} />);
        expect(screen.getByText('1 of 3 members have chosen a contribution so far. Together: £10.00 a week')).toBeTruthy();
        expect(screen.queryByText('Choose my contribution')).toBeNull(); // the primary lives in the footer
        fireEvent.press(screen.getByText('View group plan'));
        expect(onOpenPlan).toHaveBeenCalled();
        fireEvent.press(screen.getByText('Add a contribution without a plan'));
        expect(onAction).toHaveBeenCalledWith('add_contribution');
    });

    it('a failed read says so and never claims nobody has committed', () => {
        const view = deriveSharedPlanView({ plan: null, viewerId: 'me', availability: 'error', todayKey });
        render(<SharedPlanSummary view={view} loading={false} isOwner onOpenPlan={jest.fn()} onAction={jest.fn()} hasOwnCommitment={false} />);
        expect(screen.getByText('Couldn’t load the group plan. You can still add contributions.')).toBeTruthy();
        expect(screen.queryByText(/No one has chosen/)).toBeNull();
        expect(screen.queryByText('View group plan')).toBeNull();
    });
});

function renderSheet(commitments: SharedCommitment[], over: Partial<React.ComponentProps<typeof SharedPlanSheet>> = {}) {
    const ref = createRef<SharedPlanSheetRef>();
    const pi = input(commitments);
    const props: React.ComponentProps<typeof SharedPlanSheet> = {
        goal: { id: 'g', name: 'Trip', currency: 'GBP' },
        viewerId: 'me',
        plan: buildGroupPlan(pi),
        planInput: pi,
        names: { me: 'Ammad', b: 'Bea', c: 'Cal' },
        todayKey,
        share: jest.fn(async () => ({ status: 'saved', commitment: weekly('me', 12), duplicate: false }) as const),
        end: jest.fn(async () => 'ended' as const),
        snooze: jest.fn(async () => true),
        newRequestId: jest.fn(() => `req-${Math.random()}`),
        onPrivateHelp: jest.fn(),
        onAskGroup: jest.fn(),
        ...over,
    };
    render(<SharedPlanSheet ref={ref} {...props} />);
    return { ref, props };
}

describe('SharedPlanSheet', () => {
    it('lists every member in roster order without ranking, with uncommitted members neutral', () => {
        const { ref } = renderSheet([weekly('c', 25), weekly('b', 5)]);
        act(() => ref.current?.open('view'));
        const names = screen.getAllByText(/^(You|Bea|Cal)$/).map((n) => n.props.children);
        expect(names).toEqual(['You', 'Bea', 'Cal']);
        expect(screen.getByText('No contribution chosen yet')).toBeTruthy();
        expect(screen.getByText('Choose my contribution')).toBeTruthy();
        expect(screen.getByText(/doesn’t move money or prove a contribution happened/)).toBeTruthy();
    });

    it('reviews before sharing: amount, timing, what the group sees, and that no money moves', async () => {
        const { ref, props } = renderSheet([weekly('b', 10)]);
        act(() => ref.current?.open('edit'));
        fireEvent.changeText(screen.getByLabelText('Amount each time (GBP)'), '12');
        fireEvent.press(screen.getByText('Review'));
        expect(props.share).not.toHaveBeenCalled(); // reviewing never saves
        expect(screen.getByText('What the group will see')).toBeTruthy();
        expect(screen.getByText(/^Ammad: £12\.00 a week · from /)).toBeTruthy();
        expect(screen.getByText('Only the amount and timing. Never your balance, income, bills or other goals.')).toBeTruthy();
        expect(screen.getByText('This shares your commitment. It doesn’t record a contribution or move any money.')).toBeTruthy();
        // Money data failed to load: affordability is unknown, never claimed.
        await act(async () => { await Promise.resolve(); });
        expect(screen.getByText('Not checked against your bills and income.')).toBeTruthy();
        await act(async () => { fireEvent.press(screen.getByText('Share my commitment')); });
        expect(props.share).toHaveBeenCalledWith({ amount: 12, cadence: 'weekly', firstDueDate: todayKey }, expect.any(String));
    });

    it('a failed share keeps the draft and retries with the SAME request id', async () => {
        const share = jest.fn()
            .mockResolvedValueOnce({ status: 'error', code: 'network' })
            .mockResolvedValueOnce({ status: 'saved', commitment: weekly('me', 12), duplicate: true });
        const { ref } = renderSheet([], { share });
        act(() => ref.current?.open('edit'));
        fireEvent.changeText(screen.getByLabelText('Amount each time (GBP)'), '12');
        fireEvent.press(screen.getByText('Review'));
        await act(async () => { fireEvent.press(screen.getByText('Share my commitment')); });
        expect(screen.getByText('Couldn’t share your commitment. Check your connection and tap again.')).toBeTruthy();
        await act(async () => { fireEvent.press(screen.getByText('Share my commitment')); });
        expect(share).toHaveBeenCalledTimes(2);
        expect(share.mock.calls[0][1]).toBe(share.mock.calls[1][1]);
    });

    it('the equal split is offered as a labelled example the member chooses to start from', () => {
        const pi = { ...input([]), goal: { target_amount: 600, current_amount: 360, target_date: (() => { const d = new Date(); d.setDate(d.getDate() + 35); return d.toISOString(); })(), currency: 'GBP' } };
        const ref = createRef<SharedPlanSheetRef>();
        render(<SharedPlanSheet ref={ref} goal={{ id: 'g', name: 'Trip', currency: 'GBP' }} viewerId="me" plan={buildGroupPlan(pi)} planInput={pi}
            names={{}} todayKey={todayKey} share={jest.fn()} end={jest.fn()} snooze={jest.fn()} newRequestId={() => 'r'} onPrivateHelp={jest.fn()} onAskGroup={jest.fn()} />);
        act(() => ref.current?.open('edit'));
        expect(screen.getByText(/^Example only: split equally/)).toBeTruthy();
        fireEvent.press(screen.getByText('Start from this example'));
        expect(screen.getByText('Suggested from the example. It isn’t agreed until you share it.')).toBeTruthy();
    });

    it('private help and asking the group are separate, explicit choices that publish nothing here', () => {
        const { ref, props } = renderSheet([weekly('b', 10)]);
        act(() => ref.current?.open('edit'));
        fireEvent.press(screen.getByText('Help me choose privately'));
        expect(props.onPrivateHelp).toHaveBeenCalled();
        expect(props.share).not.toHaveBeenCalled();
        act(() => ref.current?.open('view'));
        expect(screen.getByText('Opens the chat with a draft. You review it before anyone sees it.')).toBeTruthy();
        fireEvent.press(screen.getByText('Ask Atlas in group'));
        expect(props.onAskGroup).toHaveBeenCalled();
    });

    it('"Not this time" (reminder) and "End my commitment" are different actions', () => {
        const { ref, props } = renderSheet([weekly('me', 10), weekly('b', 10)]);
        act(() => ref.current?.open('view'));
        expect(screen.getByText('Change my contribution')).toBeTruthy();
        fireEvent.press(screen.getByText('Not this time'));
        expect(props.snooze).toHaveBeenCalled();
        expect(props.end).not.toHaveBeenCalled();
        act(() => ref.current?.open('edit'));
        expect(screen.getByText('End my commitment')).toBeTruthy();
    });
});
