/**
 * The v6 onboarding spend step (UK activation, 23 Sep 2026): "What did you
 * spend today?"
 *
 * SpendTodayScreen has three states and exactly one primary action in each:
 *   - nothing yet, scan available → Choose screenshots (+ Type it instead, Nothing yet)
 *   - nothing yet, scan used      → Type it instead (+ Nothing yet)
 *   - spends listed               → See my daily number (+ Add one by hand)
 * The quiet ways out stay tappable while a scan is starting.
 * SpendReviewSheet only closes through its own buttons: by review the free
 * scan is spent and the rows exist nowhere else.
 * TypeSpendSheet only lets a real amount through (0 < amount <= 10,000,000),
 * stays quiet while an amount is being typed, and like every plan money input
 * it never shows a "Done" confirm label and never leaves its
 * KeyboardAvoidingView without a behaviour.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Linking, Platform } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { TextInput as AppTextInput } from '../components/TextInput';
import { SpendTodayScreen, spendDayLabel } from '../components/onboarding/plan/screens/SpendTodayScreen';
import { SpendReviewSheet } from '../components/onboarding/plan/sheets/SpendReviewSheet';
import { TypeSpendSheet, typedSpendAmount } from '../components/onboarding/plan/sheets/TypeSpendSheet';
import type { PlanSpend } from '../components/onboarding/plan/types';
import { isValidPlanSpend, typedSpend } from '../lib/plan/planSpend';
import type { ScannedTransaction } from '../lib/scanParsing';

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const TODAY = '2026-09-23';

const spend = (over: Partial<PlanSpend> = {}): PlanSpend => ({
    id: 'local:1', merchant: 'Tesco', amount: 4.5, category: 'Food', dateISO: TODAY, source: 'scan', ...over,
});

const screenProps = (over: Partial<React.ComponentProps<typeof SpendTodayScreen>> = {}) => ({
    currencySymbol: '£', languageCode: 'en', today: TODAY, spends: [] as PlanSpend[],
    scanAvailable: true, busy: false, message: null as string | null,
    onScan: jest.fn(), onTypeInstead: jest.fn(), onRemoveSpend: jest.fn(),
    onNothingYet: jest.fn(), onContinue: jest.fn(), onBack: jest.fn(), ...over,
});

describe('SpendTodayScreen', () => {
    it('offers screenshots first when the free scan is still there', () => {
        const props = screenProps();
        const ui = render(<SpendTodayScreen {...props} />);
        expect(ui.getByText('What did you spend today?')).toBeTruthy();
        // Says that AI reads them, and that the screenshots are not kept.
        expect(ui.getByText(/Stash's AI picks out what you spent/)).toBeTruthy();
        expect(ui.getByText(/never the screenshot/)).toBeTruthy();
        // Only the picker's cache copies are deleted; the originals stay in
        // Photos, so the line must never say the screenshots are deleted.
        expect(ui.queryByText(/deleted/)).toBeNull();

        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        expect(props.onScan).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByLabelText('Type it instead'));
        expect(props.onTypeInstead).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByLabelText('Nothing yet'));
        expect(props.onNothingYet).toHaveBeenCalledTimes(1);
        expect(props.onContinue).not.toHaveBeenCalled();
    });

    it('opens the privacy policy from the privacy line under the question', () => {
        const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
        const ui = render(<SpendTodayScreen {...screenProps()} />);
        fireEvent.press(ui.getByText('Privacy'));
        expect(open).toHaveBeenCalledTimes(1);
        open.mockRestore();
    });

    it('keeps the quiet ways out while a scan is starting; only the screenshot button is inert', () => {
        // A stalled connection can hold the scan's sign-in for a minute. The
        // student must still be able to type a spend or move on.
        const props = screenProps({ busy: true });
        const ui = render(<SpendTodayScreen {...props} />);
        fireEvent.press(ui.getByLabelText('Choose screenshots'));
        expect(props.onScan).not.toHaveBeenCalled();
        fireEvent.press(ui.getByLabelText('Type it instead'));
        expect(props.onTypeInstead).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByLabelText('Nothing yet'));
        expect(props.onNothingYet).toHaveBeenCalledTimes(1);
    });

    it('makes typing the one primary action once the scan is used', () => {
        const props = screenProps({ scanAvailable: false, message: 'Your free scan has been used. Type it instead.' });
        const ui = render(<SpendTodayScreen {...props} />);
        expect(ui.queryByLabelText('Choose screenshots')).toBeNull();
        expect(ui.queryByText(/doesn’t keep your screenshots/)).toBeNull();
        // Typed spends are always dated today, so the copy never invites yesterday's.
        expect(ui.getByText('Type what you spent today.')).toBeTruthy();
        expect(ui.getByText('Your free scan has been used. Type it instead.')).toBeTruthy();

        fireEvent.press(ui.getByLabelText('Type it instead'));
        expect(props.onTypeInstead).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByLabelText('Nothing yet'));
        expect(props.onNothingYet).toHaveBeenCalledTimes(1);
    });

    it('lists what was spent with a total, and each row can be removed', () => {
        const props = screenProps({
            spends: [
                spend(),
                spend({ id: 'local:2', merchant: 'Food & groceries', amount: 3, dateISO: '2026-09-22', source: 'typed' }),
            ],
        });
        const ui = render(<SpendTodayScreen {...props} />);
        expect(ui.getByText('Tesco')).toBeTruthy();
        expect(ui.getByText('Food & groceries')).toBeTruthy();
        expect(ui.getByText('Today')).toBeTruthy();
        expect(ui.getByText('Yesterday')).toBeTruthy();
        expect(ui.getByText(/^Total .*7\.50/)).toBeTruthy();
        // The screenshot offer is gone: the list is the answer now.
        expect(ui.queryByLabelText('Choose screenshots')).toBeNull();
        expect(ui.queryByLabelText('Nothing yet')).toBeNull();

        fireEvent.press(ui.getByLabelText('Remove Tesco'));
        expect(props.onRemoveSpend).toHaveBeenCalledWith('local:1');
        fireEvent.press(ui.getByLabelText('See my daily number'));
        expect(props.onContinue).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByLabelText('Add one by hand'));
        expect(props.onTypeInstead).toHaveBeenCalledTimes(1);
    });

    it('labels days as Today and Yesterday', () => {
        expect(spendDayLabel(TODAY, TODAY)).toBe('Today');
        expect(spendDayLabel('2026-09-22', TODAY)).toBe('Yesterday');
    });
});

describe('SpendReviewSheet', () => {
    const row = (over: Partial<ScannedTransaction> = {}): ScannedTransaction => ({
        id: 'r1', merchant: 'Pret', amount: 5.2, direction: 'expense', dateISO: TODAY, category: 'Food',
        confidence: 0.9, duplicate: false, duplicateReason: null, similarTo: null, isSubscription: false, suggestedCycle: null, ...over,
    });
    const sheetProps = (over: Partial<React.ComponentProps<typeof SpendReviewSheet>> = {}) => ({
        visible: true, phase: 'review' as const, rows: [row(), row({ id: 'r2', merchant: 'Tesco', duplicate: true, duplicateReason: 'batch' as const })],
        includedIds: new Set(['r1']) as ReadonlySet<string>, currencySymbol: '£', languageCode: 'en', today: TODAY,
        onToggleRow: jest.fn(), onAdd: jest.fn(), onClose: jest.fn(), ...over,
    });

    it('cannot be dismissed while the screenshots are being read', () => {
        const props = sheetProps({ phase: 'scanning' });
        const ui = render(<SpendReviewSheet {...props} />);
        expect(ui.getByText('Reading your screenshots…')).toBeTruthy();
        // No cancel: cancelling would still use the free scan.
        expect(ui.queryByText('Cancel')).toBeNull();
        expect(ui.queryByText('None of these')).toBeNull();
        fireEvent.press(ui.getByLabelText('Close'));
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it('tells VoiceOver each scanning stage as it moves on', () => {
        jest.useFakeTimers();
        const os = Platform.OS;
        Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'ios' });
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
        try {
            render(<SpendReviewSheet {...sheetProps({ phase: 'scanning' })} />);
            expect(announce).toHaveBeenLastCalledWith('Reading your screenshots…');
            act(() => { jest.advanceTimersByTime(8_000); });
            expect(announce).toHaveBeenLastCalledWith('Finding each payment…');
        } finally {
            announce.mockRestore();
            Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
            jest.useRealTimers();
        }
    });

    it('keeps the found rows on a backdrop tap: only its own buttons close it', () => {
        // By review the free scan is spent and these rows exist nowhere else.
        const props = sheetProps();
        const ui = render(<SpendReviewSheet {...props} />);
        fireEvent.press(ui.getByLabelText('Close'));
        expect(props.onClose).not.toHaveBeenCalled();
        expect(ui.getByText('Pret')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('None of these'));
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('adds only the ticked rows, and flags a likely repeat', () => {
        const props = sheetProps();
        const ui = render(<SpendReviewSheet {...props} />);
        expect(ui.getByText('Looks like a repeat')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Add this one'));
        expect(props.onAdd).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByLabelText(/^Tesco,/));
        expect(props.onToggleRow).toHaveBeenCalledWith('r2');
        fireEvent.press(ui.getByLabelText('None of these'));
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('reads each row in full to a screen reader: merchant, amount, day and a likely repeat', () => {
        const ui = render(<SpendReviewSheet {...sheetProps()} />);
        const pret = ui.getByRole('checkbox', { name: /^Pret,/ });
        expect(pret.props.accessibilityLabel).toMatch(/^Pret, .*5\.20.*, Today$/);
        const tesco = ui.getByRole('checkbox', { name: /^Tesco,/ });
        expect(tesco.props.accessibilityLabel).toMatch(/^Tesco, .*5\.20.*, Today, Looks like a repeat$/);
    });

    it('has nothing to add when every row is unticked', () => {
        const props = sheetProps({ includedIds: new Set<string>() });
        const ui = render(<SpendReviewSheet {...props} />);
        fireEvent.press(ui.getByLabelText('Nothing selected'));
        expect(props.onAdd).not.toHaveBeenCalled();
    });
});

describe('TypeSpendSheet', () => {
    it('accepts only an amount above zero and at most 10,000,000', () => {
        expect(typedSpendAmount('')).toBeNull();
        expect(typedSpendAmount('0')).toBeNull();
        expect(typedSpendAmount('-3')).toBeNull();
        expect(typedSpendAmount('abc')).toBeNull();
        expect(typedSpendAmount('10000000.01')).toBeNull();
        expect(typedSpendAmount('4.50')).toBe(4.5);
        expect(typedSpendAmount('10000000')).toBe(10_000_000);
    });

    it('judges the amount after the penny rounding typedSpend stores', () => {
        // "0.004" is above zero but would be stored as a 0 spend the save drops.
        expect(typedSpendAmount('0.004')).toBeNull();
        expect(typedSpendAmount('0.005')).toBe(0.01);
        expect(typedSpendAmount('4.499')).toBe(4.5);
        expect(typedSpendAmount('10000000.004')).toBe(10_000_000);
        expect(typedSpendAmount('10000000.009')).toBeNull();
        // Whatever it accepts is a spend the plan keeps.
        for (const raw of ['0.005', '0.01', '4.499', '10000000.004']) {
            const amount = typedSpendAmount(raw);
            expect(amount).not.toBeNull();
            const spend = typedSpend({ amount: amount as number, category: 'Food', label: 'Food & groceries', today: '2026-09-23' });
            expect(isValidPlanSpend(spend, '2026-09-23')).toBe(true);
        }
    });

    it('adds only a valid amount, with Food chosen by default', () => {
        const onAdd = jest.fn();
        const ui = render(<TypeSpendSheet visible onClose={jest.fn()} currencySymbol="£" onAdd={onAdd} />);
        const input = ui.getByLabelText('How much?');

        fireEvent.press(ui.getByLabelText('Add spending'));
        expect(onAdd).not.toHaveBeenCalled();

        fireEvent.changeText(input, '0');
        fireEvent.press(ui.getByLabelText('Add spending'));
        expect(onAdd).not.toHaveBeenCalled();
        expect(ui.getByText('Enter an amount, like 4.50')).toBeTruthy();

        fireEvent.changeText(input, '4.50');
        fireEvent.press(ui.getByLabelText('Add spending'));
        expect(onAdd).toHaveBeenCalledWith({ amount: 4.5, category: 'Food', label: 'Food & groceries' });
    });

    it('stays quiet while an amount under 1 is typed; a refused press says why', () => {
        const onAdd = jest.fn();
        const ui = render(<TypeSpendSheet visible onClose={jest.fn()} currencySymbol="£" onAdd={onAdd} />);
        const input = ui.getByLabelText('How much?');
        // "0" and "0." are on the way to 0.80, not mistakes.
        for (const partial of ['0', '0.', '0.8']) {
            fireEvent.changeText(input, partial);
            expect(ui.queryByText('Enter an amount, like 4.50')).toBeNull();
        }
        fireEvent.changeText(input, '');
        // Dimmed but pressable, so the press can explain itself instead of doing nothing.
        const add = ui.getByLabelText('Add spending');
        expect(add.props.accessibilityState?.disabled).toBeFalsy();
        fireEvent.press(add);
        expect(onAdd).not.toHaveBeenCalled();
        expect(ui.getByText('Enter an amount, like 4.50')).toBeTruthy();
        fireEvent.changeText(input, '0.80');
        expect(ui.queryByText('Enter an amount, like 4.50')).toBeNull();
    });

    it('stores the chosen chip', () => {
        const onAdd = jest.fn();
        const ui = render(<TypeSpendSheet visible onClose={jest.fn()} currencySymbol="£" onAdd={onAdd} />);
        fireEvent.press(ui.getByLabelText('Getting around'));
        fireEvent.changeText(ui.getByLabelText('How much?'), '2.80');
        fireEvent.press(ui.getByLabelText('Add spending'));
        expect(onAdd).toHaveBeenCalledWith({ amount: 2.8, category: 'Transport', label: 'Getting around' });
    });

    it('keeps the keypad Done bar off the field and gives the avoider a real behaviour', () => {
        const ui = render(<TypeSpendSheet visible onClose={jest.fn()} currencySymbol="£" onAdd={jest.fn()} />);
        expect(ui.UNSAFE_getByType(AppTextInput).props.doneAccessory).toBe(false);
        expect(['height', 'padding', 'position']).toContain(ui.UNSAFE_getByType(KeyboardAvoidingView).props.behavior);
    });
});

test('no confirm button on the spend step is labelled Done', () => {
    const dir = path.join(__dirname, '../components/onboarding/plan');
    for (const file of ['screens/SpendTodayScreen.tsx', 'sheets/SpendReviewSheet.tsx', 'sheets/TypeSpendSheet.tsx']) {
        const src = fs.readFileSync(path.join(dir, file), 'utf8');
        expect({ file, done: /title=["'{]\s*['"]?Done['"]/.test(src) }).toEqual({ file, done: false });
    }
});
