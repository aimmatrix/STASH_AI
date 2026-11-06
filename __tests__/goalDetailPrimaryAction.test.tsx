/**
 * __tests__/goalDetailPrimaryAction.test.tsx
 *
 * Personal goal detail (docs/plans/goals-saving-plan-2026-11-05.md, section 3):
 *   - lib/goalCoach/detailActions.pickDetailActions chooses the ONE filled action
 *     per coach state (and which actions stay quiet links);
 *   - GoalCoachSection renders exactly that (one filled button, or none for an
 *     acknowledgement);
 *   - a tapped reminder (?record=1) re-reads the goal and plan, opens the review
 *     prefilled when something is due, never when complete or nothing is due, and
 *     always clears the param (hooks/useReminderRecord);
 *   - "More goal options" is collapsed by default and holds every moved control;
 *   - Activity and Saved entries are one list that keeps contribution details,
 *     withdrawals and per-row undo.
 * The screen (app/(tabs)/goals/[id].tsx) does not render in isolation, so its
 * wiring is pinned by position the way goalContributionGate pins its entry point.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()), fetch: jest.fn() } }));
jest.mock('../lib/analytics', () => ({ Analytics: { goalReminderOpened: jest.fn() } }));
// lib/goalSaving's own collaborators (only its pure suggestSavingAmount is used here).
jest.mock('../lib/sessionUser', () => ({ getSessionUser: jest.fn() }));
jest.mock('../lib/notificationService', () => ({ scheduleGoalReachedNotification: jest.fn(async () => {}) }));
jest.mock('../lib/exchangeRates', () => ({ convertAmount: jest.fn(), getExchangeRate: jest.fn() }));
jest.mock('../lib/goalPlans', () => ({ newRequestId: () => 'req', fetchGoalPlan: jest.fn(async () => ({ status: 'ok', plan: null })) }));
// The priority selector reads the language context; the English source strings are enough here.
jest.mock('../context/LanguageContext', () => {
    const { EN_STRINGS } = jest.requireActual('../constants/i18n/strings');
    return { useTranslation: () => ({ t: (key: string) => (EN_STRINGS as Record<string, string>)[key] ?? key }) };
});
// DeleteButton animates with reanimated; the disclosure test only needs it to be a pressable button.
jest.mock('../components/ui/ActionButtons', () => {
    const { Pressable } = require('react-native');
    const ReactModule = require('react');
    return {
        DeleteButton: ({ onPress, accessibilityLabel }: { onPress: () => void; accessibilityLabel?: string }) =>
            ReactModule.createElement(Pressable, { onPress, accessibilityRole: 'button', accessibilityLabel }),
    };
});

import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { GoalActivityList } from '../components/goalCoach/GoalActivityList';
import { GoalCoachSection } from '../components/goalCoach/GoalCoachSection';
import { GoalMoreOptions, type GoalMoreOptionsProps } from '../components/goalCoach/GoalMoreOptions';
import { useReminderRecord, type UseReminderRecordArgs } from '../hooks/useReminderRecord';
import { estimateCapacity, type Capacity, type CapacityInputs } from '../lib/goalCoach/capacity';
import { deriveCoachView, type CoachState, type CoachView } from '../lib/goalCoach/coach';
import {
    checkpointSummaryLine,
    nextStepLine,
    pickDetailActions,
    recordDueLabel,
} from '../lib/goalCoach/detailActions';
import type { GoalPlan } from '../lib/goalCoach/types';
import { suggestSavingAmount } from '../lib/goalSaving';
import { mergeGoalActivity, moreOptionsSummary, reminderRecordDecision, sharedReminderRecordDecision } from '../lib/goalDetailModel';

// ── Scenarios: one real coach view per state ────────────────────────────────

const capInputs: CapacityInputs = {
    homeCurrency: 'GBP', goalCurrency: 'GBP', dataAvailable: true, isStretchMode: false,
    payCadence: 'monthly', monthlyIncome: 2000, monthlyBudget: null, cycleDaysTotal: 30,
    daysRemaining: 16, billsThisCycle: 800, upcomingBillsReserve: 200, cycleSpent: 1020,
    todaySpending: 0, pacingMode: 'normal', startOfDayLiquid: 1500, otherGoalHoldsThisCycle: 0,
};
const KNOWN = estimateCapacity(capInputs);
const NO_ROOM = estimateCapacity({ ...capInputs, billsThisCycle: 1900, cycleSpent: 1900 });
const UNKNOWN: Capacity = { status: 'unknown', reason: 'no_income_or_budget' };

const keyOf = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const todayKey = keyOf(0);
const baseGoal = { id: 'g1', target_amount: 300, current_amount: 20, target_date: null as string | null, currency: 'GBP', completed_at: null as string | null, archived_at: null as string | null };
const plan = (over: Partial<GoalPlan> = {}): GoalPlan => ({
    id: 'p1', goalId: 'g1', userId: 'u1', amount: 20, currency: 'GBP', cadence: 'weekly', firstDueDate: todayKey,
    checkpointAmount: null, reason: null, constraintNote: null, reminders: 'in_app', snoozedUntil: null,
    revision: 1, acceptedAt: new Date(Date.now() - 20 * 86400000).toISOString(), updatedAt: '', ...over,
});

type Scenario = { goal?: Partial<typeof baseGoal>; plan?: GoalPlan | null; capacity?: Capacity; activity?: { amount: number; created_at: string }[]; justRecorded?: { amount: number; previousTotal: number } };
const SCENARIOS: Record<CoachState, Scenario> = {
    no_plan_ready: { plan: null, capacity: KNOWN },
    no_plan_unknown: { plan: null, capacity: UNKNOWN },
    no_plan_no_room: { plan: null, capacity: NO_ROOM },
    plan_due: { plan: plan(), capacity: KNOWN },
    plan_not_recorded: { plan: plan({ firstDueDate: keyOf(-10) }), capacity: KNOWN },
    plan_on_track: { plan: plan({ firstDueDate: keyOf(3), acceptedAt: new Date().toISOString() }), capacity: KNOWN },
    plan_when_paid: { plan: plan({ cadence: 'when_paid', firstDueDate: null }), capacity: KNOWN },
    plan_tight: { plan: plan({ amount: 900 }), capacity: KNOWN },
    deadline_passed: { goal: { target_date: keyOf(-3) }, plan: null, capacity: KNOWN },
    just_recorded: { goal: { current_amount: 40 }, plan: plan({ firstDueDate: keyOf(3) }), capacity: KNOWN, justRecorded: { amount: 20, previousTotal: 20 } },
    completed: { goal: { current_amount: 300 }, plan: null, capacity: KNOWN },
    archived: { goal: { archived_at: new Date().toISOString() }, plan: null, capacity: KNOWN },
};

function viewFor(state: CoachState): CoachView {
    const s = SCENARIOS[state];
    const view = deriveCoachView({
        goal: { ...baseGoal, ...(s.goal ?? {}) },
        plan: s.plan ?? null,
        capacity: s.capacity ?? KNOWN,
        todayKey,
        activity: s.activity ?? [],
        justRecorded: s.justRecorded ?? null,
    });
    return view;
}

const ALL_STATES = Object.keys(SCENARIOS) as CoachState[];

describe('the scenarios really are the states they claim to be', () => {
    it.each(ALL_STATES)('%s', (state) => {
        expect(viewFor(state).state).toBe(state);
    });
});

// ── 1. The dominant action per state ────────────────────────────────────────

describe('pickDetailActions: one filled action per situation', () => {
    it('no plan, room available: Set up a saving plan', () => {
        const a = pickDetailActions(viewFor('no_plan_ready'));
        expect(a.primary).toEqual({ id: 'review_plan', label: 'Set up a saving plan' });
    });

    it('no plan, affordability unknown: Choose an amount', () => {
        const a = pickDetailActions(viewFor('no_plan_unknown'));
        expect(a.primary).toEqual({ id: 'set_amount', label: 'Choose an amount' });
    });

    it('a contribution due (today or missed): Record {amount} saved, the plan amount, opening the review', () => {
        for (const state of ['plan_due', 'plan_not_recorded'] as const) {
            const a = pickDetailActions(viewFor(state));
            expect(a.primary).toEqual({ id: 'review_contribution', label: 'Record £20.00 saved' });
        }
    });

    it('the due amount is capped at what the goal still needs', () => {
        const view = deriveCoachView({
            goal: { ...baseGoal, current_amount: 290 }, plan: plan(), capacity: KNOWN, todayKey, activity: [],
        });
        expect(recordDueLabel(view)).toBe('Record £10.00 saved');
    });

    it('budget too tight: Adjust plan', () => {
        expect(pickDetailActions(viewFor('plan_tight')).primary).toEqual({ id: 'adjust_plan', label: 'Adjust plan' });
    });

    it('date passed: Review plan and date, which opens the date sheet (id review_goal)', () => {
        expect(pickDetailActions(viewFor('deadline_passed')).primary).toEqual({ id: 'review_goal', label: 'Review plan and date' });
    });

    it('on track or "when money comes in": Record savings', () => {
        for (const state of ['plan_on_track', 'plan_when_paid'] as const) {
            expect(pickDetailActions(viewFor(state)).primary).toEqual({ id: 'add_savings', label: 'Record savings' });
        }
    });

    it('just recorded and complete are acknowledgements: no button and no ask for more', () => {
        const done = pickDetailActions(viewFor('just_recorded'));
        expect(done.primary).toBeNull();
        expect(done.ack).toBe('recorded');
        // Still reachable: nothing else on the screen can record a second saving.
        expect(done.links.map((l) => l.id)).toEqual(['add_savings']);
        const complete = pickDetailActions(viewFor('completed'));
        expect(complete).toEqual({ primary: null, links: [], ack: 'complete' });
        expect(pickDetailActions(viewFor('archived'))).toEqual({ primary: null, links: [], ack: null });
    });

    it('hardship (no room) asks for nothing: both ways forward are quiet links', () => {
        const a = pickDetailActions(viewFor('no_plan_no_room'));
        expect(a.primary).toBeNull();
        expect(a.links.map((l) => l.label)).toEqual(['Choose an amount', 'Record savings']);
    });
});

describe('each state yields exactly one primary, or none by design', () => {
    const ACK_OR_HARDSHIP: CoachState[] = ['just_recorded', 'completed', 'archived', 'no_plan_no_room'];

    it.each(ALL_STATES)('%s', (state) => {
        const a = pickDetailActions(viewFor(state));
        if (ACK_OR_HARDSHIP.includes(state)) {
            expect(a.primary).toBeNull();
        } else {
            expect(a.primary).not.toBeNull();
        }
        // A link is never also the primary, and ids never repeat.
        const ids = [a.primary?.id, ...a.links.map((l) => l.id)].filter(Boolean);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('with plans switched off, every state that asks for something falls back to the single Record savings button', () => {
        for (const state of ALL_STATES) {
            const a = pickDetailActions(viewFor(state), { plansOff: true });
            if (a.primary) {
                expect(['add_savings', 'review_goal']).toContain(a.primary.id);
                expect(a.links.every((l) => l.id === 'add_savings' || l.id === 'update_money')).toBe(true);
            }
        }
        // The date sheet is not a plan feature, so a passed date stays fixable.
        expect(pickDetailActions(viewFor('deadline_passed'), { plansOff: true }).primary).toEqual({ id: 'review_goal', label: 'Pick a new date' });
    });
});

describe('Record savings stays reachable as a quiet link', () => {
    it.each(['no_plan_ready', 'no_plan_unknown', 'plan_tight', 'deadline_passed'] as CoachState[])('%s keeps it as a link, not a second button', (state) => {
        const a = pickDetailActions(viewFor(state));
        expect(a.primary?.id).not.toBe('add_savings');
        expect(a.links.some((l) => l.id === 'add_savings' && l.label === 'Record savings')).toBe(true);
    });

    it('a completed goal does not offer it', () => {
        const a = pickDetailActions(viewFor('completed'));
        expect(a.links.some((l) => l.id === 'add_savings')).toBe(false);
    });
});

describe('GoalCoachSection renders that rule', () => {
    // The only other button in the card is the "Why this amount?" disclosure.
    const WHY: CoachState[] = ['no_plan_ready', 'no_plan_no_room', 'no_plan_unknown', 'plan_tight'];

    it.each(ALL_STATES)('%s: the card holds the primary and the links, nothing more', (state) => {
        const view = viewFor(state);
        const { primary, links } = pickDetailActions(view);
        const onAction = jest.fn();
        render(<GoalCoachSection view={view} note={null} capacity={KNOWN} currency="GBP" availability="ready" onAction={onAction} />);
        expect(screen.queryAllByRole('button')).toHaveLength((primary ? 1 : 0) + links.length + (WHY.includes(state) ? 1 : 0));
        for (const l of links) expect(screen.getAllByText(l.label).length).toBeGreaterThan(0);
        if (primary) {
            expect(screen.getAllByText(primary.label)).toHaveLength(1);
            fireEvent.press(screen.getByText(primary.label));
            expect(onAction).toHaveBeenCalledWith(primary.id);
        }
    });

    it('presses a quiet link through onAction', () => {
        const onAction = jest.fn();
        render(<GoalCoachSection view={viewFor('no_plan_ready')} note={null} capacity={KNOWN} currency="GBP" availability="ready" onAction={onAction} />);
        fireEvent.press(screen.getByText('Record savings'));
        expect(onAction).toHaveBeenCalledWith('add_savings');
    });

    it('just recorded: shows the new total and the next date, with only a quiet way to record again', () => {
        const view = viewFor('just_recorded');
        render(<GoalCoachSection view={view} note={null} capacity={KNOWN} currency="GBP" availability="ready" onAction={jest.fn()} />);
        expect(screen.getByText('£20.00 recorded. You’re at £40.00 of £300.00.')).toBeTruthy();
        expect(screen.getByText(/^Next: /)).toBeTruthy();
        expect(screen.getByText('Record savings')).toBeTruthy();
        expect(screen.queryByText(/Record £/)).toBeNull();
    });

    it('complete: acknowledges with no saving ask', () => {
        render(<GoalCoachSection view={viewFor('completed')} note={null} capacity={KNOWN} currency="GBP" availability="ready" onAction={jest.fn()} />);
        expect(screen.getByText('Goal reached')).toBeTruthy();
        expect(screen.queryByText('Record savings')).toBeNull();
    });
});

describe('the checkpoint is the plan\'s existing one', () => {
    it('shows the next checkpoint in the top summary while something is being asked, not twice', () => {
        const withCheckpoint = plan({ checkpointAmount: 60 });
        const due = deriveCoachView({ goal: baseGoal, plan: withCheckpoint, capacity: KNOWN, todayKey, activity: [] });
        expect(checkpointSummaryLine(due, withCheckpoint, 20, 'GBP')).toBe('Next checkpoint: £60.00');
        // On track the coach's own line already says it.
        const onTrack = deriveCoachView({ goal: baseGoal, plan: plan({ checkpointAmount: 60, firstDueDate: keyOf(3), acceptedAt: new Date().toISOString() }), capacity: KNOWN, todayKey, activity: [] });
        expect(onTrack.state).toBe('plan_on_track');
        expect(onTrack.detail).toContain('next checkpoint £60.00');
        expect(checkpointSummaryLine(onTrack, plan({ checkpointAmount: 60 }), 20, 'GBP')).toBeNull();
        // Reached checkpoints and no checkpoint say nothing.
        expect(checkpointSummaryLine(due, withCheckpoint, 60, 'GBP')).toBeNull();
        expect(checkpointSummaryLine(due, plan(), 20, 'GBP')).toBeNull();
    });

    it('the acknowledgement names the crossed checkpoint, or the next date and checkpoint', () => {
        const withCheckpoint = plan({ checkpointAmount: 40, firstDueDate: keyOf(3) });
        const crossed = deriveCoachView({
            goal: { ...baseGoal, current_amount: 40 }, plan: withCheckpoint, capacity: KNOWN, todayKey, activity: [],
            justRecorded: { amount: 20, previousTotal: 20 },
        });
        expect(crossed.detail).toBe('Checkpoint reached: £40.00.');
        expect(crossed.checkpointReached).toBe(40);

        const ahead = deriveCoachView({
            goal: { ...baseGoal, current_amount: 40 }, plan: plan({ checkpointAmount: 100, firstDueDate: keyOf(3) }), capacity: KNOWN, todayKey, activity: [],
            justRecorded: { amount: 20, previousTotal: 20 },
        });
        expect(nextStepLine(ahead, (k) => `on ${k}`)).toBe(`Next: on ${keyOf(3)} · next checkpoint £100.00`);
        expect(nextStepLine(viewFor('no_plan_ready'))).toBeNull();
    });
});

// ── 2. "More goal options" ──────────────────────────────────────────────────

describe('More goal options', () => {
    const baseProps = (over: Partial<GoalMoreOptionsProps> = {}): GoalMoreOptionsProps => ({
        goalName: 'Trip',
        priority: 'high',
        priorityLabel: 'High',
        onPriorityChange: jest.fn(),
        retentionDays: 30,
        completed: false,
        onRetentionPress: jest.fn(),
        onEditTarget: jest.fn(),
        subGoals: null,
        onOpenJournal: jest.fn(),
        onMakeShared: jest.fn(),
        canWithdraw: true,
        onWithdraw: jest.fn(),
        onDelete: jest.fn(),
        ...over,
    });

    it('is collapsed by default, with a one-line summary of the settings that matter', () => {
        render(<GoalMoreOptions {...baseProps()} />);
        expect(screen.getByText('More goal options')).toBeTruthy();
        expect(screen.getByText('Priority: High · Keep 30 days after')).toBeTruthy();
        expect(screen.getByRole('button', { name: /More goal options/ }).props.accessibilityState).toEqual({ expanded: false });
        for (const label of ['Edit target', 'Goal journal', 'Make shared', 'Withdraw', 'Auto-archive when complete']) {
            expect(screen.queryByText(label)).toBeNull();
        }
    });

    it('holds every moved control once expanded, and each one works', () => {
        const props = baseProps({ subGoals: null });
        render(<GoalMoreOptions {...props} subGoals={<></>} />);
        fireEvent.press(screen.getByText('More goal options'));
        // Priority (the selector), retention, edit target, journal, make shared, withdraw, delete.
        expect(screen.getByText('Auto-archive when complete')).toBeTruthy();
        fireEvent.press(screen.getByText('Auto-archive when complete'));
        expect(props.onRetentionPress).toHaveBeenCalled();
        fireEvent.press(screen.getByText('Edit target'));
        expect(props.onEditTarget).toHaveBeenCalled();
        fireEvent.press(screen.getByText('Goal journal'));
        expect(props.onOpenJournal).toHaveBeenCalled();
        fireEvent.press(screen.getByText('Make shared'));
        expect(props.onMakeShared).toHaveBeenCalled();
        fireEvent.press(screen.getByText('Withdraw'));
        expect(props.onWithdraw).toHaveBeenCalled();
        expect(screen.getByLabelText('Delete Trip')).toBeTruthy();
        fireEvent.press(screen.getByLabelText('Delete Trip'));
        expect(props.onDelete).toHaveBeenCalled();
        expect(screen.getByText('Medium')).toBeTruthy();
        fireEvent.press(screen.getByText('Medium'));
        expect(props.onPriorityChange).toHaveBeenCalledWith('medium');
    });

    it('renders the sub-goals list it is given', () => {
        const { Text } = jest.requireActual('react-native');
        render(<GoalMoreOptions {...baseProps()} subGoals={<Text>sub-goals slot</Text>} />);
        fireEvent.press(screen.getByText('More goal options'));
        expect(screen.getByText('sub-goals slot')).toBeTruthy();
    });

    it('does not show the retention row once the goal is reached (the banner owns it)', () => {
        render(<GoalMoreOptions {...baseProps({ completed: true })} />);
        expect(screen.getByText('Priority: High')).toBeTruthy();
        fireEvent.press(screen.getByText('More goal options'));
        expect(screen.queryByText('Auto-archive when complete')).toBeNull();
    });

    it('a disabled Withdraw (nothing saved) does nothing', () => {
        const props = baseProps({ canWithdraw: false });
        render(<GoalMoreOptions {...props} />);
        fireEvent.press(screen.getByText('More goal options'));
        fireEvent.press(screen.getByText('Withdraw'));
        expect(props.onWithdraw).not.toHaveBeenCalled();
    });

    it('moreOptionsSummary reads from separately translated pieces', () => {
        expect(moreOptionsSummary({ priorityLabel: 'Low', retentionDays: null, completed: false })).toBe('Priority: Low · Keep forever');
        expect(moreOptionsSummary({ priorityLabel: 'Medium', retentionDays: undefined, completed: false })).toBe('Priority: Medium · Keep 30 days after');
        expect(moreOptionsSummary({ priorityLabel: 'Medium', retentionDays: 7, completed: true })).toBe('Priority: Medium');
    });
});

// ── 3. One merged activity list ─────────────────────────────────────────────

describe('merged activity list', () => {
    const contributions = [
        { id: 'c1', amount: 50, withdrawn_amount: 0, fully_withdrawn_at: null, created_at: '2026-11-01T10:00:00Z' },
        { id: 'c2', amount: 40, withdrawn_amount: 15, fully_withdrawn_at: null, created_at: '2026-11-02T10:00:00Z' },
        { id: 'c3', amount: 30, withdrawn_amount: 30, fully_withdrawn_at: '2026-11-03T09:00:00Z', created_at: '2026-10-30T10:00:00Z' },
    ];
    const withdrawals = [
        { id: 'w1', amount: 15, created_at: '2026-11-02T12:00:00Z' },
        { id: 'w2', amount: 30, created_at: '2026-11-03T09:00:00Z' },
    ];

    it('keeps every contribution and every withdrawal, newest first', () => {
        const rows = mergeGoalActivity(contributions, withdrawals);
        expect(rows.map((r) => r.key)).toEqual(['withdrawal-w2', 'withdrawal-w1', 'saving-c2', 'saving-c1', 'saving-c3']);
    });

    it('a saving keeps undo only while some of it is still in the goal', () => {
        const byKey = Object.fromEntries(mergeGoalActivity(contributions, withdrawals).map((r) => [r.key, r]));
        expect(byKey['saving-c1']).toMatchObject({ canUndo: true, partlyWithdrawn: false, remaining: 50 });
        expect(byKey['saving-c2']).toMatchObject({ canUndo: true, partlyWithdrawn: true, remaining: 25, amount: 40 });
        expect(byKey['saving-c3']).toMatchObject({ canUndo: false, partlyWithdrawn: false, remaining: 0 });
        expect(byKey['withdrawal-w1']).toMatchObject({ canUndo: false, kind: 'withdrawal' });
    });

    const fmt = (n: number) => `£${n.toFixed(2)}`;

    it('renders one list with a per-row Undo that confirms before undoing', () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        const onUndo = jest.fn();
        render(<GoalActivityList rows={mergeGoalActivity(contributions, withdrawals)} fmt={fmt} timeAgo={() => 'today'} onUndo={onUndo} />);
        // One heading, one list: no separate "Saved entries".
        expect(screen.getAllByText('Activity')).toHaveLength(1);
        expect(screen.queryByText('Saved entries')).toBeNull();
        expect(screen.getAllByText('Recorded')).toHaveLength(3);
        expect(screen.getAllByText('Withdrawn')).toHaveLength(2);
        expect(screen.getByText('−£30.00')).toBeTruthy();
        expect(screen.getByText('£25.00 left')).toBeTruthy();
        // Two rows can still be undone; the fully withdrawn one cannot.
        const undos = screen.getAllByText('Undo');
        expect(undos).toHaveLength(2);

        fireEvent.press(undos[1]); // the older, untouched £50 saving (rows are newest first)
        expect(alertSpy).toHaveBeenCalledTimes(1);
        const [title, message, buttons] = alertSpy.mock.calls[0] as unknown as [string, string, { text: string; onPress?: () => void }[]];
        expect(title).toBe('Undo this save?');
        expect(message).toContain('£50.00');
        expect(onUndo).not.toHaveBeenCalled();
        buttons.find((b) => b.text === 'Undo')!.onPress!();
        expect(onUndo).toHaveBeenCalledWith('c1');
        alertSpy.mockRestore();
    });

    it('says what to tap when there is nothing yet', () => {
        render(<GoalActivityList rows={[]} fmt={fmt} timeAgo={() => ''} onUndo={jest.fn()} />);
        expect(screen.getByText('Nothing recorded yet. Tap Record savings to start.')).toBeTruthy();
    });
});

// ── 4. Notification route: ?record=1 ────────────────────────────────────────

describe('sharedReminderRecordDecision (the member\'s own plan view in, decision out)', () => {
    it('opens the review only for a contribution that is due', () => {
        expect(sharedReminderRecordDecision({ primary: { id: 'review_contribution' }, prefillAmount: 25 })).toEqual({ open: true, prefill: 25 });
    });
    it('leaves the normal screen alone otherwise', () => {
        expect(sharedReminderRecordDecision({ primary: { id: 'add_contribution' }, prefillAmount: null })).toEqual({ open: false, reason: 'nothing_due' });
        expect(sharedReminderRecordDecision({ primary: { id: 'choose_contribution' }, prefillAmount: null })).toEqual({ open: false, reason: 'nothing_due' });
        expect(sharedReminderRecordDecision({ primary: { id: 'review_contribution' }, prefillAmount: 0 })).toEqual({ open: false, reason: 'nothing_due' });
        expect(sharedReminderRecordDecision({ primary: null, prefillAmount: null })).toEqual({ open: false, reason: 'complete' });
    });
});

describe('reminderRecordDecision (fresh reads in, decision out)', () => {
    const goal = { target_amount: 300, current_amount: 100, completed_at: null as string | null };
    const suggestion = (over: Partial<Parameters<typeof suggestSavingAmount>[0]> = {}) => suggestSavingAmount({
        plan: plan(),
        goal: { target_amount: 300, current_amount: 100, currency: 'GBP' },
        activity: [],
        todayKey,
        ...over,
    });

    it('opens, prefilled with what the plan still asks for this period', () => {
        expect(reminderRecordDecision({ goal, context: { currentAmount: 100, suggestion: suggestion() } })).toEqual({ open: true, prefill: 20 });
        // A partial contribution already recorded this period lowers the amount.
        const partial = suggestion({ activity: [{ amount: 8, created_at: new Date().toISOString() }] });
        expect(reminderRecordDecision({ goal, context: { currentAmount: 108, suggestion: partial } })).toEqual({ open: true, prefill: 12 });
    });

    it('does not open when the goal is complete (flag, or the fresh total reached the target)', () => {
        expect(reminderRecordDecision({ goal: { ...goal, completed_at: '2026-11-01T00:00:00Z' }, context: { currentAmount: 100, suggestion: suggestion() } }))
            .toEqual({ open: false, reason: 'complete' });
        const done = suggestion({ goal: { target_amount: 300, current_amount: 300, currency: 'GBP' } });
        expect(reminderRecordDecision({ goal, context: { currentAmount: 300, suggestion: done } }))
            .toEqual({ open: false, reason: 'complete' });
    });

    it('does not open when nothing is due: already recorded, or no plan', () => {
        const paid = suggestion({ activity: [{ amount: 20, created_at: new Date().toISOString() }] });
        expect(reminderRecordDecision({ goal, context: { currentAmount: 120, suggestion: paid } })).toEqual({ open: false, reason: 'nothing_due' });
        const noPlan = suggestion({ plan: null });
        expect(reminderRecordDecision({ goal, context: { currentAmount: 100, suggestion: noPlan } })).toEqual({ open: false, reason: 'nothing_due' });
        // An unreadable context degrades to the normal screen, never a guess.
        expect(reminderRecordDecision({ goal, context: null })).toEqual({ open: false, reason: 'nothing_due' });
    });

    it('does not open for a goal that cannot be read', () => {
        expect(reminderRecordDecision({ goal: null, context: null })).toEqual({ open: false, reason: 'no_goal' });
    });
});

describe('useReminderRecord', () => {
    const setup = (initial: Partial<UseReminderRecordArgs> = {}) => {
        const decide = jest.fn(async () => ({ open: true, prefill: 18 }) as Awaited<ReturnType<UseReminderRecordArgs['decide']>>);
        const open = jest.fn();
        const clearParam = jest.fn();
        const props: UseReminderRecordArgs = { param: '1', goalId: 'g1', decide, open, clearParam, ...initial };
        const hook = renderHook((p: UseReminderRecordArgs) => useReminderRecord(p), { initialProps: props });
        return { decide, open, clearParam, hook, props };
    };
    const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

    it('opens the review prefilled with the due amount, then clears the param', async () => {
        const { decide, open, clearParam } = setup();
        await flush();
        expect(decide).toHaveBeenCalledTimes(1);
        expect(open).toHaveBeenCalledWith(18);
        expect(clearParam).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['complete', { open: false, reason: 'complete' }],
        ['nothing due', { open: false, reason: 'nothing_due' }],
        ['inaccessible', { open: false, reason: 'no_goal' }],
    ] as const)('%s: no sheet, normal screen, param still cleared', async (_name, decision) => {
        const { open, clearParam } = setup({ decide: jest.fn(async () => decision) as UseReminderRecordArgs['decide'] });
        await flush();
        expect(open).not.toHaveBeenCalled();
        expect(clearParam).toHaveBeenCalledTimes(1);
    });

    it('a failed re-read shows the normal screen too', async () => {
        const { open, clearParam } = setup({ decide: jest.fn(async () => { throw new Error('offline'); }) });
        await flush();
        expect(open).not.toHaveBeenCalled();
        expect(clearParam).toHaveBeenCalledTimes(1);
    });

    it('a re-render, or coming back with the param still set, does not reopen it', async () => {
        const { decide, open, hook, props } = setup();
        await flush();
        hook.rerender({ ...props });
        hook.rerender({ ...props, goalId: 'g1' });
        await flush();
        expect(decide).toHaveBeenCalledTimes(1);
        expect(open).toHaveBeenCalledTimes(1);
    });

    it('does nothing without the param', async () => {
        const { decide, open, clearParam } = setup({ param: undefined });
        await flush();
        expect(decide).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
        expect(clearParam).not.toHaveBeenCalled();
    });

    it('waits for the goal to be on screen', async () => {
        const { decide, open, hook, props } = setup({ goalId: null });
        await flush();
        expect(decide).not.toHaveBeenCalled();
        hook.rerender({ ...props, goalId: 'g1' });
        await flush();
        expect(open).toHaveBeenCalledWith(18);
    });

    it('a later reminder tap (param cleared, then set again) runs again', async () => {
        const { open, hook, props } = setup();
        await flush();
        hook.rerender({ ...props, param: undefined });
        await flush();
        hook.rerender({ ...props, param: '1' });
        await flush();
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('never records: it has no way to (only open and clear are given)', () => {
        const src = readFileSync(join(__dirname, '../hooks/useReminderRecord.ts'), 'utf8');
        expect(src).not.toMatch(/recordPersonalGoalSaving|rpc\(|supabase/);
    });
});

// ── The screen's wiring ─────────────────────────────────────────────────────

describe('the personal goal screen', () => {
    const source = readFileSync(join(__dirname, '../app/(tabs)/goals/[id].tsx'), 'utf8');
    const personal = source.slice(source.indexOf('function PersonalGoalDetailScreen'));

    it('handles ?record=1 by re-reading the plan state and opening the shared review', () => {
        expect(personal).toContain('record: recordParam');
        expect(personal).toContain('useReminderRecord({');
        expect(personal).toContain('loadSavingContext(user.id, goalRow');
        expect(personal).toContain('reminderRecordDecision({ goal: goalRow, context })');
        // The sheet only exists once the skeleton is gone, so the decision waits for that.
        expect(personal).toContain('goalId: loading ? null : goalRow?.id ?? null');
        expect(personal).toContain("openAddSavings(reminderPrefill, 'reminder')");
        expect(personal).toContain('router.setParams({ record: undefined }');
    });

    it('opens the plan proposal for an unplanned goal only when the person taps, and the date sheet for a passed date', () => {
        expect(personal).toContain("case 'review_plan': return openSheet(coach.plan ? 'review' : 'proposal')");
        expect(personal).toContain("case 'review_goal': setNewDateOpen(true); return;");
        // Nothing opens the plan sheet from an effect.
        const effects = personal.match(/useEffect\([\s\S]*?\n    \}, \[/g) ?? [];
        expect(effects.some((e) => e.includes('planSheetRef'))).toBe(false);
    });

    it('has one Activity list, the More disclosure, and says "Tracking only" once', () => {
        expect(personal).toContain('<GoalMoreOptions');
        expect(personal).toContain('<GoalActivityList');
        expect(personal).not.toContain('Saved entries');
        expect(personal).not.toContain('Goal journal entry point');
        expect(personal.match(/Tracking only/g)).toHaveLength(1);
        // The header icon stays, so the journal is always one tap away.
        expect(personal).toContain('accessibilityLabel="Open goal journal"');
    });

    it('moved every secondary control into the disclosure, not onto the main screen', () => {
        const more = personal.slice(personal.indexOf('<GoalMoreOptions'), personal.indexOf('<GoalActivityList'));
        for (const handler of ['handlePriorityChange', 'setRetentionPickerOpen(true)', 'setTargetSheetOpen(true)', 'SubGoalList', 'goal-journal', 'promptConvertToShared', 'withdrawModalRef.current?.open()', 'handleDeleteGoal']) {
            expect(more).toContain(handler);
        }
        const outside = personal.slice(0, personal.indexOf('<GoalMoreOptions')) + personal.slice(personal.indexOf('<GoalActivityList'));
        expect(outside).not.toContain('<GoalPrioritySelector');
        expect(outside).not.toContain('<RetentionInlineRow');
        expect(outside).not.toContain('<DeleteButton');
        expect(outside).not.toContain('<EditTargetButton');
        expect(outside).not.toContain('promptConvertToShared');
    });

    it('shows the retention banner only for a reached goal, and the row only otherwise', () => {
        expect(personal).toContain('completed={!!goalRow.completed_at}');
        expect(personal).toContain('{goalRow.completed_at && (\n                        <RetentionReminderBanner');
    });
});
