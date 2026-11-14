/**
 * Phone reminders on the goal plan sheet (docs/plans/goals-saving-reminders-contract.md):
 * on by default, shown with the next date before accepting, an off control that
 * calls set_goal_plan_push_reminders only AFTER the plan is saved, silent
 * degrade while the migration is not live, the notifications-off line, the
 * proposal-mode "Set up later", and where a tapped push goes.
 */
jest.mock('expo-calendar', () => ({ requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../lib/analytics', () => ({
    Analytics: { goalPlanAccepted: jest.fn(), goalPlanRevised: jest.fn(), goalPlanCleared: jest.fn(), goalPlanSnoozed: jest.fn(), goalPlanProposal: jest.fn(), goalReminderToggled: jest.fn() },
}));

const mockClose = jest.fn();
let mockSheetProps: { onChange?: (i: number) => void; onClose?: () => void } = {};
const mockGetPermission = jest.fn();
const mockEnsurePermission = jest.fn();
jest.mock('../lib/goalPlanReminders', () => ({
    ...jest.requireActual('../lib/goalPlanReminders'),
    getReminderPermission: (...a: unknown[]) => mockGetPermission(...a),
    ensureReminderPermission: (...a: unknown[]) => mockEnsurePermission(...a),
}));

const mockRpc = jest.fn();
let mockRows: unknown[] = [];
let mockReadErrors: ({ code: string } | null)[] = [];
const mockSelects: string[] = [];
jest.mock('../lib/supabase', () => {
    const chain: Record<string, unknown> = {};
    const next = () => {
        const error = mockReadErrors.length ? mockReadErrors.shift()! : null;
        return { data: error ? null : mockRows, error };
    };
    chain.select = (cols: string) => { mockSelects.push(cols); return chain; };
    for (const k of ['eq', 'in']) chain[k] = () => chain;
    chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(next()).then(res, rej);
    chain.maybeSingle = async () => {
        const r = next();
        return { data: r.error ? null : ((mockRows as unknown[])[0] ?? null), error: r.error };
    };
    return { supabase: { from: () => chain, rpc: (...a: unknown[]) => mockRpc(...a) } };
});

jest.mock('@gorhom/bottom-sheet', () => {
    const ReactModule = require('react');
    const Sheet = ReactModule.forwardRef((props: { children?: unknown; onChange?: (i: number) => void; onClose?: () => void }, ref: unknown) => {
        mockSheetProps = props;
        ReactModule.useImperativeHandle(ref, () => ({ expand: jest.fn(), close: mockClose }));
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

import fs from 'fs';
import path from 'path';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { GoalPlanSheet, type GoalPlanSheetRef } from '../components/goalCoach/GoalPlanSheet';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { GOAL_PLAN_REMINDER_TRANSLATIONS, GOAL_PLAN_REMINDER_UI_STRINGS } from '../constants/i18n/goalPlanReminderStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { estimateCapacity, type CapacityInputs } from '../lib/goalCoach/capacity';
import { deriveCoachView } from '../lib/goalCoach/coach';
import type { GoalPlan } from '../lib/goalCoach/types';
import { goalSavingReminderPath, goalSavingReminderRoute } from '../lib/goalPlanReminders';
import {
    fetchGoalPlan,
    mapPlanRow,
    phoneRemindersOn,
    resetPushColumnProbe,
    setGoalPlanPushReminders,
} from '../lib/goalPlans';

const capInputs: CapacityInputs = {
    homeCurrency: 'GBP', goalCurrency: 'GBP', dataAvailable: true, isStretchMode: false,
    payCadence: 'monthly', monthlyIncome: 2000, monthlyBudget: null, cycleDaysTotal: 30,
    daysRemaining: 16, billsThisCycle: 800, upcomingBillsReserve: 200, cycleSpent: 1020,
    todaySpending: 0, pacingMode: 'normal', startOfDayLiquid: 1500, otherGoalHoldsThisCycle: 0,
};
const KNOWN = estimateCapacity(capInputs);
const goal = { id: 'g1', name: 'Trip', target_amount: 300, current_amount: 20, target_date: null as string | null, currency: 'GBP' };
const dayKey = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const todayKey = dayKey(0);
const plan = (over: Partial<GoalPlan> = {}): GoalPlan => ({
    id: 'p1', goalId: 'g1', userId: 'u1', amount: 20, currency: 'GBP', cadence: 'weekly', firstDueDate: todayKey,
    checkpointAmount: null, reason: null, constraintNote: null, reminders: 'in_app', snoozedUntil: null,
    revision: 1, acceptedAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: '', ...over,
});
const impact = { dailyBefore: 30, dailyAfter: 27.14, heldPerDayBefore: 0, heldPerDayAfter: 2.86, capped: false, reservesOff: false, homeCurrency: 'GBP', weekLeftBefore: null, weekLeftAfter: null };

function setup(over: Partial<React.ComponentProps<typeof GoalPlanSheet>> = {}, goalOver: Partial<typeof goal> = {}) {
    const ref = createRef<GoalPlanSheetRef>();
    const savePlan = jest.fn();
    const setPushReminders = jest.fn(async () => ({ status: 'saved', plan: null }) as never);
    let n = 0;
    const g = { ...goal, ...goalOver };
    const view = deriveCoachView({ goal: g, plan: over.plan ?? null, capacity: KNOWN, todayKey, activity: [] });
    render(
        <GoalPlanSheet
            ref={ref}
            goal={g}
            plan={null}
            view={view}
            capacity={KNOWN}
            nextPaydayKey={null}
            impactFor={() => impact}
            savePlan={savePlan}
            clearPlan={jest.fn()}
            snooze={jest.fn()}
            newRequestId={() => `req-${++n}`}
            setPushReminders={setPushReminders}
            {...over}
        />,
    );
    return { ref, savePlan, setPushReminders };
}

const switchOf = () => screen.getByRole('switch');
const open = (ref: React.RefObject<GoalPlanSheetRef | null>, mode: Parameters<GoalPlanSheetRef['open']>[0]) => act(async () => { ref.current!.open(mode); });
const press = (label: string | RegExp) => act(async () => { fireEvent.press(screen.getByText(label)); });

beforeEach(() => {
    mockClose.mockReset();
    mockGetPermission.mockReset().mockResolvedValue('full');
    mockEnsurePermission.mockReset().mockResolvedValue('ready');
    mockRpc.mockReset();
    mockRows = [];
    mockReadErrors = [];
    mockSelects.length = 0;
    resetPushColumnProbe();
});

describe('phone reminder control on the plan sheet', () => {
    it('is ON by default for a new plan and shows the next date before accepting', async () => {
        const { ref } = setup();
        await open(ref, 'proposal');
        expect(switchOf().props.accessibilityState).toMatchObject({ checked: true });
        expect(screen.getByText(/^Reminders on · next /)).toBeTruthy();
        // The old in-app-only copy is gone.
        expect(screen.queryByText(/No notifications/)).toBeNull();
        expect(screen.getByText('Stash tracks your savings. No money moves.')).toBeTruthy();
    });

    it('a when-paid plan never invents a date', async () => {
        const { ref } = setup();
        await open(ref, 'proposal');
        await press('When money comes in');
        expect(screen.getByText('Reminders on')).toBeTruthy();
        expect(screen.queryByText(/next /)).toBeNull();
        expect(screen.getByText(/only if it knows your payday/)).toBeTruthy();
    });

    it('leaving it on states the choice after the save, so a re-created plan cannot keep an old off, and asks for permission in context', async () => {
        const { ref, savePlan, setPushReminders } = setup();
        await open(ref, 'proposal');
        savePlan.mockResolvedValueOnce({ status: 'saved', plan: plan(), duplicate: false });
        await press('Use this plan');
        expect(savePlan.mock.calls[0][0]).toMatchObject({ reminders: 'in_app' });
        expect(setPushReminders).toHaveBeenCalledWith('g1', true);
        expect(mockEnsurePermission).toHaveBeenCalledTimes(1);
        expect(mockClose).toHaveBeenCalled();
    });

    it('turning it off on a NEW plan calls the RPC only after the save succeeded, and skips the permission ask', async () => {
        const { ref, savePlan, setPushReminders } = setup();
        await open(ref, 'proposal');
        await act(async () => { fireEvent.press(switchOf()); });
        expect(screen.getByText('Reminders off')).toBeTruthy();
        let rpcSeenBeforeSave = true;
        savePlan.mockImplementationOnce(async () => {
            rpcSeenBeforeSave = setPushReminders.mock.calls.length > 0;
            return { status: 'saved', plan: plan(), duplicate: false };
        });
        await press('Use this plan');
        expect(rpcSeenBeforeSave).toBe(false);
        expect(setPushReminders).toHaveBeenCalledWith('g1', false);
        expect(mockEnsurePermission).not.toHaveBeenCalled();
        // The in-app due state is untouched by the phone switch.
        expect(savePlan.mock.calls[0][0]).toMatchObject({ reminders: 'in_app' });
    });

    it('never suggests a smaller amount without saying what the plan is now', async () => {
        const { ref } = setup({ plan: plan({ amount: 15 }) });
        await open(ref, 'tight');
        expect(screen.getByText(/Your plan is £15\.00 now/)).toBeTruthy();
    });

    it('a failed plan save never calls the RPC', async () => {
        const { ref, savePlan, setPushReminders } = setup();
        await open(ref, 'proposal');
        await act(async () => { fireEvent.press(switchOf()); });
        savePlan.mockResolvedValueOnce({ status: 'error', code: 'network' });
        await press('Use this plan');
        expect(setPushReminders).not.toHaveBeenCalled();
        expect(screen.getByText(/Couldn’t save your plan/)).toBeTruthy();
        expect(mockClose).not.toHaveBeenCalled();
    });

    it('an existing plan: only a real change calls the RPC', async () => {
        const existing = plan({ pushReminders: true });
        const { ref, savePlan, setPushReminders } = setup({ plan: existing });
        await open(ref, 'set');
        savePlan.mockResolvedValue({ status: 'saved', plan: existing, duplicate: false });
        await press('Use this plan');
        expect(setPushReminders).not.toHaveBeenCalled();
        await open(ref, 'set');
        await act(async () => { fireEvent.press(switchOf()); });
        await press('Use this plan');
        expect(setPushReminders).toHaveBeenCalledWith('g1', false);
    });

    it('a plan an older app set to reminders=off shows off, and stays off when left alone', async () => {
        const old = plan({ reminders: 'off' });
        expect(phoneRemindersOn(old)).toBe(false);
        const { ref, savePlan, setPushReminders } = setup({ plan: old });
        await open(ref, 'set');
        expect(screen.getByText('Reminders off')).toBeTruthy();
        savePlan.mockResolvedValueOnce({ status: 'saved', plan: old, duplicate: false });
        await press('Use this plan');
        expect(savePlan.mock.calls[0][0]).toMatchObject({ reminders: 'off' });
        expect(setPushReminders).not.toHaveBeenCalled();
    });

    it('degrades silently while the RPC is missing: plan saved, no error, in-app behaviour kept', async () => {
        const { ref, savePlan, setPushReminders } = setup();
        setPushReminders.mockResolvedValue({ status: 'unavailable' } as never);
        await open(ref, 'proposal');
        await act(async () => { fireEvent.press(switchOf()); });
        savePlan.mockResolvedValueOnce({ status: 'saved', plan: plan(), duplicate: false });
        await press('Use this plan');
        expect(setPushReminders).toHaveBeenCalledTimes(1); // final, not retried
        expect(screen.queryByText(/Couldn’t|isn’t switched on|went wrong/)).toBeNull();
        expect(mockClose).toHaveBeenCalled();
    });

    it('a thrown RPC cannot lose the saved plan either', async () => {
        const onPlanSaved = jest.fn();
        const { ref, savePlan, setPushReminders } = setup({ onPlanSaved });
        setPushReminders.mockRejectedValue(new Error('boom') as never);
        await open(ref, 'proposal');
        await act(async () => { fireEvent.press(switchOf()); });
        savePlan.mockResolvedValueOnce({ status: 'saved', plan: plan(), duplicate: false });
        await press('Use this plan');
        expect(onPlanSaved).toHaveBeenCalledTimes(1);
        expect(mockClose).toHaveBeenCalled();
    });
});

describe('notifications turned off at the OS', () => {
    it('already denied: the one line shows before accepting and saving is not blocked', async () => {
        mockGetPermission.mockResolvedValue('denied');
        mockEnsurePermission.mockResolvedValue('off');
        const { ref, savePlan } = setup();
        await open(ref, 'proposal');
        expect(screen.getByText("Phone notifications are off for Stash. You'll still see this on the goal.")).toBeTruthy();
        savePlan.mockResolvedValueOnce({ status: 'saved', plan: plan(), duplicate: false });
        await press('Use this plan');
        expect(savePlan).toHaveBeenCalledTimes(1);
        expect(mockClose).toHaveBeenCalled(); // already read: nothing new to wait for
    });

    it('declined at the OS prompt on accept: plan saved, line shown, sheet waits for Continue', async () => {
        mockGetPermission.mockResolvedValue('none');
        mockEnsurePermission.mockResolvedValue('off');
        const onPlanSaved = jest.fn();
        const { ref, savePlan } = setup({ onPlanSaved });
        await open(ref, 'proposal');
        expect(screen.queryByText(/Phone notifications are off/)).toBeNull();
        savePlan.mockResolvedValueOnce({ status: 'saved', plan: plan(), duplicate: false });
        await press('Use this plan');
        expect(onPlanSaved).toHaveBeenCalledTimes(1);
        expect(screen.getByText("Phone notifications are off for Stash. You'll still see this on the goal.")).toBeTruthy();
        expect(mockClose).not.toHaveBeenCalled();
        expect(screen.queryByText('Use this plan')).toBeNull();
        await press('Continue');
        expect(mockClose).toHaveBeenCalledTimes(1);
        expect(savePlan).toHaveBeenCalledTimes(1);
    });

    it('with reminders switched off nothing is said about notifications', async () => {
        mockGetPermission.mockResolvedValue('denied');
        const { ref } = setup();
        await open(ref, 'proposal');
        await act(async () => { fireEvent.press(switchOf()); });
        expect(screen.queryByText(/Phone notifications are off/)).toBeNull();
    });
});

describe('proposal mode', () => {
    it('"Set up later" reports it once, closes, and never saves', async () => {
        const onDismissLater = jest.fn();
        const { ref, savePlan, setPushReminders } = setup({ onDismissLater });
        await open(ref, 'proposal');
        expect(screen.queryByText('Cancel')).toBeNull();
        await press('Set up later');
        expect(onDismissLater).toHaveBeenCalledTimes(1);
        expect(mockClose).toHaveBeenCalledTimes(1);
        expect(savePlan).not.toHaveBeenCalled();
        expect(setPushReminders).not.toHaveBeenCalled();
    });

    it('a "closed" report while the sheet is still opening is ignored, and a real close after it counts', async () => {
        const onDismissLater = jest.fn();
        const onClose = jest.fn();
        const { ref } = setup({ onDismissLater, onClose });
        await open(ref, 'proposal');
        act(() => { mockSheetProps.onClose?.(); });
        expect(onClose).not.toHaveBeenCalled();
        expect(onDismissLater).not.toHaveBeenCalled();
        act(() => { mockSheetProps.onChange?.(0); mockSheetProps.onClose?.(); });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onDismissLater).toHaveBeenCalledTimes(1);
    });

    it('a close it asked for always counts, even if the sheet never reported coming up', async () => {
        const onClose = jest.fn();
        const { ref } = setup({ onClose });
        await open(ref, 'proposal');
        await press('Set up later');
        act(() => { mockSheetProps.onClose?.(); });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('a swipe once it has settled counts, even if the sheet never reported coming up', async () => {
        const onClose = jest.fn();
        const onDismissLater = jest.fn();
        const { ref } = setup({ onClose, onDismissLater });
        await open(ref, 'proposal');
        const now = Date.now();
        const clock = jest.spyOn(Date, 'now').mockReturnValue(now + 1500);
        act(() => { mockSheetProps.onClose?.(); });
        clock.mockRestore();
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onDismissLater).toHaveBeenCalledTimes(1);
    });

    it('is not offered when adjusting an existing plan', async () => {
        const { ref } = setup({ plan: plan() });
        await open(ref, 'review');
        expect(screen.queryByText('Set up later')).toBeNull();
        expect(screen.getByText('Cancel')).toBeTruthy();
    });

    it('keeps the budget-aware suggestion, spending effect and checkpoint visible before accepting', async () => {
        const { ref } = setup({}, { target_date: dayKey(70) });
        await open(ref, 'proposal');
        expect(screen.getByDisplayValue('20')).toBeTruthy();
        expect(screen.getByText('Fits your money this pay cycle.')).toBeTruthy();
        expect(screen.getByText('Daily spending today: £30.00 → £27.14')).toBeTruthy();
        expect(screen.getByText(/contributions · finish by/)).toBeTruthy();
        expect(screen.getByText(/^Needed to reach .*: about .* a week$/)).toBeTruthy();
        expect(screen.getByText(/^Room in your budget: about .* a week$/)).toBeTruthy();
        await act(async () => { fireEvent.press(screen.getByText('More plan options')); });
        expect(screen.getByText('Next checkpoint (total saved)')).toBeTruthy();
    });

    it('says affordability has not been checked when capacity is unknown, and drops the room line', async () => {
        const { ref } = setup({ capacity: { status: 'unknown', reason: 'not_enough_history' } }, { target_date: dayKey(70) });
        await open(ref, 'proposal');
        await act(async () => { fireEvent.changeText(screen.getByLabelText('Amount each time'), '15'); });
        expect(screen.getByText("Affordability hasn't been checked. This amount is your choice.")).toBeTruthy();
        expect(screen.queryByText(/Room in your budget/)).toBeNull();
    });
});

describe('skip vs change', () => {
    it('keeps "Skip this reminder" apart from "Change my plan" and never calls a skip a pause', async () => {
        const { ref } = setup({ plan: plan({ amount: 40 }) });
        await open(ref, 'tight');
        expect(screen.getByText('Change my plan')).toBeTruthy();
        expect(screen.getByText('Skip this reminder')).toBeTruthy();
        const everything = JSON.stringify(screen.toJSON());
        expect(everything).not.toMatch(/pause/i);
    });
});

describe('lib/goalPlans: push_reminders column and RPC', () => {
    const row = (over: Record<string, unknown> = {}) => ({
        id: 'p1', goal_id: 'g1', user_id: 'u1', amount: '20.000', currency_code: 'GBP', cadence: 'weekly',
        first_due_date: '2026-10-08', checkpoint_amount: null, reason: null, constraint_note: null,
        reminders: 'in_app', snoozed_until: null, status: 'active', revision: 2,
        accepted_at: '2026-10-08T09:00:00Z', updated_at: '2026-10-08T09:00:00Z', ...over,
    });

    it('maps push_reminders, and treats an absent column as on', () => {
        expect(mapPlanRow(row({ push_reminders: false }))?.pushReminders).toBe(false);
        expect(mapPlanRow(row({ push_reminders: true }))?.pushReminders).toBe(true);
        const noColumn = mapPlanRow(row());
        expect(noColumn?.pushReminders).toBeNull();
        expect(phoneRemindersOn(noColumn!)).toBe(true);
        expect(phoneRemindersOn(mapPlanRow(row({ push_reminders: false }))!)).toBe(false);
        expect(phoneRemindersOn(mapPlanRow(row({ reminders: 'off', push_reminders: true }))!)).toBe(false);
    });

    it('reads still work before the migration: a 42703 retries without the column and remembers', async () => {
        mockRows = [row()];
        mockReadErrors = [{ code: '42703' }];
        expect(await fetchGoalPlan('u1', 'g1')).toMatchObject({ status: 'ok', plan: { amount: 20 } });
        expect(mockSelects[0]).toContain('push_reminders');
        expect(mockSelects[1]).not.toContain('push_reminders');
        // The next read does not pay for a second failed round trip.
        await fetchGoalPlan('u1', 'g1');
        expect(mockSelects[2]).not.toContain('push_reminders');
    });

    it('the RPC: success returns the plan; a missing function or column is "unavailable", never an error', async () => {
        mockRpc.mockResolvedValueOnce({ data: { success: true, plan: row({ push_reminders: false }) }, error: null });
        const ok = await setGoalPlanPushReminders('g1', false);
        expect(mockRpc).toHaveBeenCalledWith('set_goal_plan_push_reminders', { p_goal_id: 'g1', p_on: false });
        expect(ok).toMatchObject({ status: 'saved', plan: { pushReminders: false } });
        for (const code of ['PGRST202', '42883', '42703', 'PGRST204']) {
            mockRpc.mockResolvedValueOnce({ data: null, error: { code } });
            expect(await setGoalPlanPushReminders('g1', true)).toEqual({ status: 'unavailable' });
        }
        mockRpc.mockResolvedValueOnce({ data: { success: false, error: 'plan_not_found' }, error: null });
        expect(await setGoalPlanPushReminders('g1', true)).toEqual({ status: 'error', code: 'plan_not_found' });
        mockRpc.mockRejectedValueOnce(new Error('offline'));
        expect(await setGoalPlanPushReminders('g1', true)).toEqual({ status: 'error', code: 'network' });
    });
});

describe('tapping a goal_saving_reminder push', () => {
    it('one goal opens that goal with record=1', () => {
        const route = goalSavingReminderRoute({ type: 'goal_saving_reminder', goalIds: ['abc'], periodKey: '2026-11-05' });
        expect(route).toEqual({ pathname: '/goals/[id]', params: { id: 'abc', record: '1' } });
        expect(goalSavingReminderPath(route)).toBe('/goals/abc?record=1');
    });

    it('several goals open the goals list', () => {
        const route = goalSavingReminderRoute({ type: 'goal_saving_reminder', goalIds: ['a', 'b', 'c'] });
        expect(route).toEqual({ pathname: '/goals' });
        expect(goalSavingReminderPath(route)).toBe('/goals');
    });

    it('a duplicated id is still one goal; empty, missing or malformed ids fall back to the list', () => {
        expect(goalSavingReminderRoute({ goalIds: ['a', 'a'] })).toEqual({ pathname: '/goals/[id]', params: { id: 'a', record: '1' } });
        for (const bad of [{ goalIds: [] }, {}, null, undefined, 'x', { goalIds: 'a' }, { goalIds: [1, null, ''] }]) {
            expect(goalSavingReminderRoute(bad)).toEqual({ pathname: '/goals' });
        }
    });

    it('app/_layout routes the type through the pure decision', () => {
        const layout = fs.readFileSync(path.join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');
        expect(layout).toMatch(/type: 'goal_saving_reminder'/);
        expect(layout).toMatch(/data\.type === GOAL_SAVING_REMINDER_TYPE[\s\S]{0,400}goalSavingReminderRoute\(data\)/);
    });
});

describe('copy (i18n)', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
    const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();

    it('declares each source once', () => {
        expect(new Set(GOAL_PLAN_REMINDER_UI_STRINGS).size).toBe(GOAL_PLAN_REMINDER_UI_STRINGS.length);
    });

    it.each(NON_ENGLISH)('is translated in %s, keeps its {tokens}, and reaches the rendered table', (lang) => {
        const dict = GOAL_PLAN_REMINDER_TRANSLATIONS[lang] ?? {};
        const rendered = getAutoTranslations(lang);
        for (const source of GOAL_PLAN_REMINDER_UI_STRINGS) {
            const translated = dict[source];
            expect(typeof translated).toBe('string');
            expect(translated).not.toBe(source);
            expect(rendered[source]).toBe(translated);
            expect(tokens(translated)).toBe(tokens(source));
        }
        expect(Object.keys(dict).filter((k) => !(GOAL_PLAN_REMINDER_UI_STRINGS as readonly string[]).includes(k))).toEqual([]);
    });

    it('every new string the sheet shows is registered', () => {
        const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
        // The master switch for every plan lives with the other notification settings.
        const sheet = read('components', 'goalCoach', 'GoalPlanSheet.tsx') + read('app', 'profile', 'notifications.tsx');
        for (const source of GOAL_PLAN_REMINDER_UI_STRINGS) {
            expect(sheet).toContain(source);
        }
    });

    it('never says money moves', () => {
        for (const s of GOAL_PLAN_REMINDER_UI_STRINGS) expect(s).not.toMatch(/\b(transfer|move £|moves? to)\b/i);
    });
});

describe('reminder switch on the White theme', () => {
    const { StyleSheet } = require('react-native');
    const { setActiveTheme } = require('../lib/theme/applyTheme');
    const { WHITE_ON_FILL, contrastOnWhite, parseColor } = require('../lib/theme/themeColors');
    const trackColor = () => {
        const [track] = switchOf().findAll((n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style)?.width === 46);
        return StyleSheet.flatten(track.props.style).backgroundColor as string;
    };

    afterEach(() => setActiveTheme('stash'));

    it('keeps the off track clearly visible against its white thumb', async () => {
        setActiveTheme('white');
        const { ref } = setup();
        await open(ref, 'proposal');
        await act(async () => { fireEvent.press(switchOf()); });
        expect(switchOf().props.accessibilityState).toMatchObject({ checked: false });
        // The thumb is near-white, so the track needs 3:1 against white to be seen.
        expect(contrastOnWhite(parseColor(WHITE_ON_FILL))).toBeLessThan(1.05);
        expect(contrastOnWhite(parseColor(trackColor()))).toBeGreaterThanOrEqual(3);
    });

    it('leaves the off track as it was on Stash', async () => {
        const { ref } = setup();
        await open(ref, 'proposal');
        await act(async () => { fireEvent.press(switchOf()); });
        expect(trackColor()).toBe('#374151');
    });
});
