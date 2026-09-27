/**
 * Retention plan S4: while a plan student's balance check-in is due, Home has
 * one primary action ("Update balance"), so PlanHomeSection tells the
 * dashboard to hold its "Add expense" button. Once they check in, or the
 * section goes away (sign-out, account switch), the button comes back.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

const mockPlan: { status: string; checkedInToday: boolean } = { status: 'ready', checkedInToday: false };
jest.mock('../hooks/usePlanWeek', () => ({ usePlanWeek: () => mockPlan }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: false }) }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn() }));
jest.mock('../components/plan/PlanWeekCard', () => ({ PlanWeekCard: () => null }));
jest.mock('../components/plan/PlanProCard', () => ({ PlanProCard: () => null }));

// eslint-disable-next-line import/first
import { PlanHomeSection } from '../components/plan/PlanHomeSection';

describe('PlanHomeSection: check-in due signal (plan S4)', () => {
    beforeEach(() => {
        mockPlan.status = 'ready';
        mockPlan.checkedInToday = false;
    });

    it('is due while the week is ready and today has no check-in', () => {
        const onDue = jest.fn();
        render(<PlanHomeSection userId="u1" onCheckInDueChange={onDue} />);
        expect(onDue).toHaveBeenLastCalledWith(true);
    });

    it('is not due once checked in today', () => {
        const onDue = jest.fn();
        const screen = render(<PlanHomeSection userId="u1" onCheckInDueChange={onDue} />);
        mockPlan.checkedInToday = true;
        screen.rerender(<PlanHomeSection userId="u1" onCheckInDueChange={onDue} refreshToken={1} />);
        expect(onDue).toHaveBeenLastCalledWith(false);
    });

    it('is never due for an expired or failed plan, or a non-plan account', () => {
        for (const status of ['expired', 'error', 'none', 'loading']) {
            mockPlan.status = status;
            const onDue = jest.fn();
            render(<PlanHomeSection userId="u1" onCheckInDueChange={onDue} />);
            expect(onDue).not.toHaveBeenCalledWith(true);
        }
    });

    it('releases the button when the section unmounts', () => {
        const onDue = jest.fn();
        const screen = render(<PlanHomeSection userId="u1" onCheckInDueChange={onDue} />);
        screen.unmount();
        expect(onDue).toHaveBeenLastCalledWith(false);
    });
});
