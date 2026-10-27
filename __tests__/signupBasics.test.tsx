/**
 * The sign-up basics vNext had left out (owner's sim check, 27 Oct 2026):
 * the budget step between "Your plan" and Save (VNextBudgetScreen) and the
 * "What should we call you?" step after the plan saves (NameStep).
 *
 * What must hold: the budget starts as a split of exactly what is left, may
 * plan less but never more, and blank means zero; the name is optional, never
 * blocks the step, and is never asked of an account that has one or was
 * already onboarded.
 */

import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockAuth: { nickname: string | null; user: { id: string } | null; refreshProfile: jest.Mock } = {
    nickname: null,
    user: { id: 'u1' },
    refreshProfile: jest.fn(),
};
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));
jest.mock('../lib/haptics', () => ({ hapticSelection: jest.fn(), hapticSuccess: jest.fn(), hapticWarning: jest.fn() }));
jest.mock('../lib/analytics', () => ({ Analytics: { onboardingStepCompleted: jest.fn() } }));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('../lib/preferredNameSync', () => ({ savePreferredNameAfterSignup: jest.fn(async () => true) }));

import { NameStep } from '../components/onboarding/NameStep';
import { startingBudget, VNextBudgetScreen } from '../components/onboarding/plan/screens/VNextBudgetScreen';
import { formatMoney } from '../components/onboarding/plan/ui/format';
import { categoryBudgetTotal } from '../lib/plan/planBudgetBuilder';
import { savePreferredNameAfterSignup } from '../lib/preferredNameSync';
import { Analytics } from '../lib/analytics';

const saveName = savePreferredNameAfterSignup as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.nickname = null;
    mockAuth.user = { id: 'u1' };
});

describe('the budget step', () => {
    const setup = (left = 200, initialAmounts?: Parameters<typeof startingBudget>[1]) => {
        const onAccept = jest.fn();
        const ui = render(<VNextBudgetScreen left={left} endShort="Sun 1 Nov" currencySymbol="£" currencyCode="GBP" language="en"
            initialAmounts={initialAmounts} onBack={jest.fn()} onAccept={onAccept} />);
        return { ui, onAccept };
    };

    it('starts from a split of exactly what is left, and says so', () => {
        expect(categoryBudgetTotal(startingBudget(200))).toBe(200);
        const { ui, onAccept } = setup();
        expect(ui.getByText('Your budget')).toBeTruthy();
        const money = formatMoney(200, '£', 'en');
        expect(ui.getByTestId('vnext-budget-total').props.children).toBe(`${money} of ${money} planned`);
        fireEvent.press(ui.getByText('Use this budget'));
        expect(onAccept).toHaveBeenCalledWith(startingBudget(200));
    });

    it('keeps an earlier split that still fits, and replaces one that no longer does', () => {
        const earlier = { Food: 50, Transport: 0, Entertainment: 0, Other: 0 };
        expect(startingBudget(200, earlier)).toBe(earlier);
        expect(categoryBudgetTotal(startingBudget(40, earlier))).toBe(40);
    });

    it('accepts planning less than is left, blank meaning zero', () => {
        const { ui, onAccept } = setup();
        fireEvent.changeText(ui.getByTestId('vnext-budget-Other'), '');
        fireEvent.press(ui.getByText('Use this budget'));
        expect(onAccept).toHaveBeenCalledWith(expect.objectContaining({ Other: 0 }));
        expect(categoryBudgetTotal(onAccept.mock.calls[0][0])).toBeLessThan(200);
    });

    it('refuses more than is left and names the gap', () => {
        const { ui, onAccept } = setup();
        fireEvent.changeText(ui.getByTestId('vnext-budget-Food'), '500');
        expect(ui.getByText(/more than you have/)).toBeTruthy();
        fireEvent.press(ui.getByText('Use this budget'));
        expect(onAccept).not.toHaveBeenCalled();
    });

    it('refuses an amount it cannot read', () => {
        const { ui, onAccept } = setup();
        fireEvent.changeText(ui.getByTestId('vnext-budget-Transport'), 'abc');
        expect(ui.getByText('Enter the amount as a number, like 50')).toBeTruthy();
        fireEvent.press(ui.getByText('Use this budget'));
        expect(onAccept).not.toHaveBeenCalled();
    });
});

describe('the name step', () => {
    it('saves a typed name and passes it on', async () => {
        const onFinish = jest.fn();
        const ui = render(<NameStep planSaved onFinish={onFinish} />);
        fireEvent.changeText(ui.getByTestId('name-step-input'), '  Sam  ');
        await act(async () => { fireEvent.press(ui.getByText('Save my name')); });
        expect(saveName).toHaveBeenCalledWith('u1', 'Sam', expect.any(Function));
        expect(onFinish).toHaveBeenCalledWith('Sam');
        expect(Analytics.onboardingStepCompleted).toHaveBeenCalledWith('name');
    });

    it('"Not now" always moves on without a name', () => {
        const onFinish = jest.fn();
        const ui = render(<NameStep planSaved onFinish={onFinish} />);
        fireEvent.press(ui.getByText('Not now'));
        expect(onFinish).toHaveBeenCalledWith(null);
        expect(saveName).not.toHaveBeenCalled();
    });

    it('names a too-short name instead of saving it', async () => {
        const onFinish = jest.fn();
        const ui = render(<NameStep planSaved onFinish={onFinish} />);
        fireEvent.changeText(ui.getByTestId('name-step-input'), 'S');
        await act(async () => { fireEvent(ui.getByTestId('name-step-input'), 'submitEditing'); });
        expect(onFinish).not.toHaveBeenCalled();
        expect(saveName).not.toHaveBeenCalled();
    });

    it('is never asked of an account that already has a name, or was already onboarded', () => {
        mockAuth.nickname = 'Alex';
        const named = jest.fn();
        expect(render(<NameStep planSaved onFinish={named} />).toJSON()).toBeNull();
        expect(named).toHaveBeenCalledWith(null);

        mockAuth.nickname = null;
        const existing = jest.fn();
        expect(render(<NameStep planSaved={false} onFinish={existing} />).toJSON()).toBeNull();
        expect(existing).toHaveBeenCalledWith(null);
    });
});
