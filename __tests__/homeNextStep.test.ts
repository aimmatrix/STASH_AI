import {
    NEXT_STEP_PRIORITY,
    isQuietDayCandidate,
    pickNextStep,
    type NextStepCandidate,
    type NextStepId,
} from '../lib/homeNextStep';

const all = (eligible: boolean): NextStepCandidate[] =>
    NEXT_STEP_PRIORITY.map((id) => ({ id, eligible }));

const only = (...ids: NextStepId[]): NextStepCandidate[] =>
    NEXT_STEP_PRIORITY.map((id) => ({ id, eligible: ids.includes(id) }));

describe('pickNextStep', () => {
    it('keeps the spec priority order', () => {
        expect([...NEXT_STEP_PRIORITY]).toEqual([
            'first_money_action',
            'scan_first',
            'income_question',
            'plan_check',
            'runway_setup',
            'friend_request',
            'reminders_off',
            'widget_tip',
            'student_verification',
            'habit_change',
            'budget_rebalance',
            'layout_offer',
        ]);
    });

    it('returns null when nothing is eligible', () => {
        expect(pickNextStep(all(false))).toBeNull();
        expect(pickNextStep([])).toBeNull();
    });

    it('picks the highest-priority eligible candidate', () => {
        expect(pickNextStep(all(true))).toBe('first_money_action');
        expect(pickNextStep(only('income_question', 'plan_check'))).toBe('income_question');
        expect(pickNextStep(only('budget_rebalance', 'habit_change'))).toBe('habit_change');
        expect(pickNextStep(only('layout_offer'))).toBe('layout_offer');
        expect(pickNextStep(only('friend_request', 'reminders_off', 'widget_tip'))).toBe('friend_request');
    });

    it('ignores the order the candidates are passed in', () => {
        const shuffled = [...only('widget_tip', 'plan_check', 'layout_offer')].reverse();
        expect(pickNextStep(shuffled)).toBe('plan_check');
    });

    it('ignores unknown ids', () => {
        const candidates = [
            { id: 'mystery' as unknown as NextStepId, eligible: true },
            { id: 'reminders_off' as NextStepId, eligible: true },
        ];
        expect(pickNextStep(candidates)).toBe('reminders_off');
    });

    describe('quiet days', () => {
        it('only candidates 1-6 may show (the first-use task, the scan-first card, then the original four)', () => {
            expect(isQuietDayCandidate('first_money_action')).toBe(true);
            expect(isQuietDayCandidate('scan_first')).toBe(true);
            expect(isQuietDayCandidate('income_question')).toBe(true);
            expect(isQuietDayCandidate('plan_check')).toBe(true);
            expect(isQuietDayCandidate('runway_setup')).toBe(true);
            expect(isQuietDayCandidate('friend_request')).toBe(true);
            expect(isQuietDayCandidate('reminders_off')).toBe(false);
            expect(isQuietDayCandidate('layout_offer')).toBe(false);
        });

        it('lets the scan-first card through: it is for the first days', () => {
            expect(pickNextStep(only('scan_first', 'income_question'), { quietDays: true })).toBe('scan_first');
            expect(pickNextStep(only('first_money_action', 'scan_first'), { quietDays: true })).toBe('first_money_action');
        });

        it('lets a top-four candidate through', () => {
            expect(pickNextStep(only('friend_request'), { quietDays: true })).toBe('friend_request');
            expect(pickNextStep(all(true), { quietDays: true })).toBe('first_money_action');
            expect(pickNextStep(only('income_question', 'friend_request'), { quietDays: true })).toBe('income_question');
        });

        it('empties the slot when only candidates 7-12 are eligible', () => {
            expect(pickNextStep(only('reminders_off', 'widget_tip', 'habit_change', 'layout_offer'), { quietDays: true })).toBeNull();
        });

        it('does not block candidates 7-12 outside quiet days', () => {
            expect(pickNextStep(only('reminders_off'), { quietDays: false })).toBe('reminders_off');
        });
    });

    describe('unknown (not reported yet)', () => {
        const withUnknown = (unknownId: NextStepId, ...eligibleIds: NextStepId[]): NextStepCandidate[] =>
            NEXT_STEP_PRIORITY.map((id) => ({
                id,
                eligible: id === unknownId ? 'unknown' : eligibleIds.includes(id),
            }));

        it('gives no winner while a higher candidate is unknown', () => {
            expect(pickNextStep(withUnknown('income_question', 'widget_tip'))).toBeNull();
        });

        it('lets a lower candidate win once the unknown one is known ineligible', () => {
            expect(pickNextStep(only('widget_tip'))).toBe('widget_tip');
        });

        it('an unknown candidate below the winner does not matter', () => {
            expect(pickNextStep(withUnknown('habit_change', 'friend_request'))).toBe('friend_request');
        });

        it('ignores unknown candidates that quiet days exclude', () => {
            expect(pickNextStep(withUnknown('habit_change', 'friend_request'), { quietDays: true })).toBe('friend_request');
            expect(pickNextStep(withUnknown('widget_tip'), { quietDays: true })).toBeNull();
        });
    });

    describe('dismissed', () => {
        it('leaves the slot empty for this visit, whatever is eligible', () => {
            expect(pickNextStep(all(true), { dismissed: true })).toBeNull();
            expect(pickNextStep(only('income_question', 'widget_tip'), { dismissed: true })).toBeNull();
        });

        it('does not promote the next candidate', () => {
            const before = pickNextStep(only('runway_setup', 'friend_request'));
            expect(before).toBe('runway_setup');
            // The runway card is dismissed; the friend request is still eligible.
            expect(pickNextStep(only('friend_request'), { dismissed: true })).toBeNull();
        });
    });
});
