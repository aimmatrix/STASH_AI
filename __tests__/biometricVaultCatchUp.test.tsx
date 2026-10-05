/**
 * components/BiometricVault.tsx: what the payday modal says for a catch-up.
 *
 * Live, 1 Oct 2026 at 00:36: opening the app credited the missed 25 Sep payday
 * (dated 25 Sep in the ledger) and the vault then celebrated it exactly like pay
 * that had just landed, with an AI "Fresh Start" line built from a prompt that
 * says the user "just received their payday".
 *
 *   catch-up   the modal says which pay was added ("Your £800 from 25 Sep has been
 *              added") and there is no whisper (no model call at all)
 *   same day   today's behaviour: the default line and the whisper
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';

const mockCheck = jest.fn();
const mockSubmitHours = jest.fn();
const mockInvoke = jest.fn();
const mockHoursProps: { current: any } = { current: null };

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
// The real modal animates and runs the bill-to-coins reveal; what matters here is
// the props the vault hands it, shown as text.
jest.mock('../components/PaydaySuccessModal', () => {
    const { Text: RNText } = jest.requireActual('react-native');
    const mockReact = jest.requireActual('react');
    return {
        PaydaySuccessModal: (p: any) => (p.visible
            ? mockReact.createElement(RNText, {
                testID: 'payday-modal',
            }, JSON.stringify({ amount: p.amount, currency: p.currencySymbol, line: p.catchUpLine ?? null, whisper: p.aiMessage ?? '' }))
            : null),
    };
});
jest.mock('../components/HourlyHoursModal', () => ({
    HourlyHoursModal: (p: any) => {
        mockHoursProps.current = p;
        return null;
    },
}));
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: (...args: unknown[]) => mockInvoke(...args) }));
jest.mock('../lib/paydayTrigger', () => ({
    checkAndProcessPayday: (...args: unknown[]) => mockCheck(...args),
    submitHourlyHours: (...args: unknown[]) => mockSubmitHours(...args),
}));
jest.mock('../hooks/useIncomeMode', () => ({
    useIncomeMode: () => ({ hidePaydayFeatures: false, loading: false }),
}));
jest.mock('../lib/hourlyPayPromptEvents', () => ({ onHourlyHoursPrompt: () => () => {} }));
jest.mock('../modules/privacy-cover', () => ({ PrivacyCover: null }));
// No Face ID hardware: the vault unlocks at once and runs the payday check.
jest.mock('expo-local-authentication', () => ({
    hasHardwareAsync: jest.fn(async () => false),
    isEnrolledAsync: jest.fn(async () => false),
    authenticateAsync: jest.fn(),
}));

import { BiometricVault } from '../components/BiometricVault';
import { stripIsolates } from '../lib/currencyBidi';

const flush = () => act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });

async function mountVault() {
    const ui = render(
        <BiometricVault splashFinished>
            <Text>home</Text>
        </BiometricVault>,
    );
    await flush();
    const modal = () => {
        const node = ui.queryByTestId('payday-modal');
        return node ? JSON.parse(String(node.props.children)) : null;
    };
    return { ...ui, modal };
}

const success = (over: Record<string, unknown> = {}) => ({
    status: 'success', amount: 800, currencySymbol: '£', paidOn: '2026-09-25', catchUp: true, cycles: 1, ...over,
});

beforeEach(() => {
    jest.clearAllMocks();
    mockHoursProps.current = null;
    mockInvoke.mockResolvedValue({ data: { result: 'New month, new goals.' }, error: null });
});

describe('a catch-up credit', () => {
    it('says which pay was added ("from 25 Sep"), not the same-day line', async () => {
        mockCheck.mockResolvedValue(success());
        const { modal } = await mountVault();
        const shown = modal();
        expect(shown).not.toBeNull();
        expect(stripIsolates(shown.line)).toMatch(/^Your £800 from 25 Sep\w* has been added$/);
        expect(shown.amount).toBe(800);
    });

    it('never asks the model for a "just received their payday" whisper', async () => {
        mockCheck.mockResolvedValue(success());
        const { modal } = await mountVault();
        expect(mockInvoke).not.toHaveBeenCalled();
        expect(modal().whisper).toBe('');
    });

    it('several caught-up paydays are one total of earlier pay, with no single day', async () => {
        mockCheck.mockResolvedValue(success({ amount: 2400, cycles: 3 }));
        const { modal } = await mountVault();
        expect(stripIsolates(modal().line)).toBe('Your £2,400 of earlier pay has been added');
        expect(mockInvoke).not.toHaveBeenCalled();
    });

    it('an hourly worker who confirms hours late gets the same catch-up line', async () => {
        mockCheck.mockResolvedValue({
            status: 'hours_required', paydayDate: '2026-09-25', hourlyRate: 12, suggestedHours: 40, currencySymbol: '£',
        });
        const { modal } = await mountVault();
        expect(mockHoursProps.current?.visible).toBe(true);
        expect(modal()).toBeNull();

        mockSubmitHours.mockResolvedValue(success({ amount: 480 }));
        await act(async () => { await mockHoursProps.current.onSubmit(40); });
        await flush();
        expect(mockSubmitHours).toHaveBeenCalledWith(40);
        expect(stripIsolates(modal().line)).toMatch(/^Your £480 from 25 Sep\w* has been added$/);
        expect(mockInvoke).not.toHaveBeenCalled();
    });
});

describe('pay that is due today keeps today\'s behaviour', () => {
    it('the default line (no catch-up line) and the Fresh Start whisper', async () => {
        mockCheck.mockResolvedValue(success({ paidOn: '2026-10-01', catchUp: false }));
        const { modal } = await mountVault();
        expect(modal().line).toBeNull();
        expect(modal().whisper).toBe('New month, new goals.');
        expect(mockInvoke).toHaveBeenCalledTimes(1);
        const prompt = mockInvoke.mock.calls[0][1].body.payload.userMessage as string;
        expect(prompt).toContain('just received their payday');
    });

    it('a result from before the catch-up fields existed is treated as same-day', async () => {
        mockCheck.mockResolvedValue({ status: 'success', amount: 800, currencySymbol: '£' });
        const { modal } = await mountVault();
        expect(modal().line).toBeNull();
        expect(modal().whisper).toBe('New month, new goals.');
    });

    it('a same-day hourly payday keeps the whisper', async () => {
        mockCheck.mockResolvedValue({
            status: 'hours_required', paydayDate: '2026-10-01', hourlyRate: 12, suggestedHours: 40, currencySymbol: '£',
        });
        const { modal } = await mountVault();
        mockSubmitHours.mockResolvedValue(success({ amount: 480, paidOn: '2026-10-01', catchUp: false }));
        await act(async () => { await mockHoursProps.current.onSubmit(40); });
        await flush();
        expect(modal().line).toBeNull();
        expect(modal().whisper).toBe('New month, new goals.');
    });

    it('a catch-up line never lingers onto a later same-day modal', async () => {
        mockCheck.mockResolvedValue({
            status: 'hours_required', paydayDate: '2026-09-25', hourlyRate: 12, suggestedHours: 40, currencySymbol: '£',
        });
        const { modal } = await mountVault();

        mockSubmitHours.mockResolvedValueOnce(success({ amount: 480 }));
        await act(async () => { await mockHoursProps.current.onSubmit(40); });
        await flush();
        expect(modal().line).not.toBeNull();
        expect(modal().whisper).toBe('');

        mockSubmitHours.mockResolvedValueOnce(success({ amount: 480, paidOn: '2026-10-01', catchUp: false }));
        await act(async () => { await mockHoursProps.current.onSubmit(40); });
        await flush();
        expect(modal().line).toBeNull();
        expect(modal().whisper).toBe('New month, new goals.');
    });
});
