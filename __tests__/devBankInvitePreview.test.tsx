/**
 * __tests__/devBankInvitePreview.test.tsx
 *
 * The developer harness app/dev-bank-invite-preview.tsx and its simulator
 * (lib/banking/bankInviteSimulator.ts):
 *   - in production (__DEV__ false) it renders nothing useful: a redirect Home;
 *   - the simulated scenarios drive the REAL BankLinkStep to each outcome and
 *     the title says the provider is simulated;
 *   - the pre-browser timeout never opens the bank page afterwards;
 *   - "Run 25 cycles" finishes with exact counts, no stuck busy, and PASS.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null, hasCompletedOnboarding: false }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP', loading: false }) }));
jest.mock('react-native-safe-area-context', () => {
    const { View: V } = jest.requireActual('react-native');
    return { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: V };
});
jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: 'GB' }] }));
jest.mock('expo-router', () => {
    const { Text: T } = jest.requireActual('react-native');
    return { Redirect: ({ href }: { href: string }) => <T testID="redirect">{`redirect:${href}`}</T> };
});
jest.mock('../lib/analytics', () => ({ Analytics: { onboardingBankInvite: jest.fn() } }));
jest.mock('../lib/featureFlags', () => ({ isBankLinkingEnabled: () => false }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn() }));
const mockInvoke = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: { from: jest.fn(), functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } },
}));
const mockOpen = jest.fn();
jest.mock('expo-linking', () => ({ createURL: (p: string) => `stashai://${p}`, parse: () => ({ queryParams: {} }) }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: (...a: unknown[]) => mockOpen(...a) }));

import DevBankInvitePreview from '../app/dev-bank-invite-preview';
import { getSubscriptionStatus } from '../lib/subscription';

const text = (id: string) => {
    const node = screen.getByTestId(id);
    const kids = node.props.children;
    return (Array.isArray(kids) ? kids.join('') : String(kids));
};
const advance = async (ms: number) => { await act(async () => { await jest.advanceTimersByTimeAsync(ms); }); };

describe('production', () => {
    const original = (global as any).__DEV__;
    afterEach(() => { (global as any).__DEV__ = original; });

    it('renders only a redirect Home when __DEV__ is false', () => {
        (global as any).__DEV__ = false;
        render(<DevBankInvitePreview />);
        expect(text('redirect')).toBe('redirect:/');
        expect(screen.queryByTestId('bip-title')).toBeNull();
        expect(screen.queryByTestId('bip-run-stress')).toBeNull();
    });
});

describe('simulated scenarios (fake time)', () => {
    beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
    afterEach(() => { jest.useRealTimers(); });

    it('says the provider is simulated, and makes no network call or real bank page', async () => {
        render(<DevBankInvitePreview />);
        expect(text('bip-title')).toBe('Developer preview — simulated provider');
        fireEvent.press(await screen.findByText('Link a bank'));
        await advance(10_000);
        expect(mockInvoke).not.toHaveBeenCalled();
        expect(mockOpen).not.toHaveBeenCalled();
        expect(getSubscriptionStatus).not.toHaveBeenCalled();
    });

    it('success with a fast sync ends as linked and shows the outcome', async () => {
        render(<DevBankInvitePreview />);
        fireEvent.press(await screen.findByText('Link a bank'));
        await advance(6000);
        await screen.findByText(/Linked to .*Simulated Bank/);
        await advance(3000);
        screen.getByText('Your recent transactions are in.');
        fireEvent.press(screen.getByText('Continue'));
        expect(text('bip-outcome')).toBe('onFinish outcome: linked');
        expect(text('bip-finish-calls')).toBe('onFinish calls: 1');
        expect(text('bip-sim-connect-calls')).toBe('Simulated connect calls: 1');
    });

    it('success with a failing sync still links and says Stash will try again', async () => {
        render(<DevBankInvitePreview />);
        fireEvent.press(screen.getByTestId('bip-scenario-success_sync_fail'));
        fireEvent.press(await screen.findByText('Link a bank'));
        await advance(9000);
        await screen.findByText("Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.");
    });

    it('cancel returns to the invitation', async () => {
        render(<DevBankInvitePreview />);
        fireEvent.press(screen.getByTestId('bip-scenario-cancel'));
        fireEvent.press(await screen.findByText('Link a bank'));
        await advance(6000);
        await screen.findByText('No problem. You can link any time from Accounts.');
        screen.getByText('Link a bank');
    });

    it('pro_required (402) offers only Continue', async () => {
        render(<DevBankInvitePreview />);
        fireEvent.press(screen.getByTestId('bip-scenario-pro_required'));
        fireEvent.press(await screen.findByText('Link a bank'));
        await advance(2000);
        await screen.findByText("We couldn't confirm Pro for this account yet. You can link later from Accounts.");
        fireEvent.press(screen.getByText('Continue'));
        expect(text('bip-outcome')).toBe('onFinish outcome: failed_continue');
    });

    it('pre-browser timeout: times out in seconds and the bank page is NEVER opened afterwards', async () => {
        render(<DevBankInvitePreview />);
        fireEvent.press(screen.getByTestId('bip-scenario-pre_browser_timeout'));
        fireEvent.press(await screen.findByText('Link a bank'));
        await advance(3500);
        await screen.findByText(/taking longer/);
        await advance(20_000); // the address would arrive at 6s
        expect(text('bip-sim-browser-opens')).toBe('Bank pages opened: 0');
    });

    it('post-browser timeout: times out after the bank page', async () => {
        render(<DevBankInvitePreview />);
        fireEvent.press(screen.getByTestId('bip-scenario-post_browser_timeout'));
        fireEvent.press(await screen.findByText('Link a bank'));
        await advance(1600);
        expect(text('bip-sim-browser-opens')).toBe('Bank pages opened: 1');
        await advance(6000);
        await screen.findByText(/taking longer/);
    });

    it.each([
        ['offline'], ['existing_connection'], ['ineligible_region'], ['flag_off'],
    ])('%s: the step is not shown and finishes as not_shown', async (id) => {
        render(<DevBankInvitePreview />);
        fireEvent.press(screen.getByTestId(`bip-scenario-${id}`));
        await advance(50);
        expect(text('bip-outcome')).toBe('onFinish outcome: not_shown');
        expect(screen.queryByText('Link a bank')).toBeNull();
    });

    it('real mode is labelled as real and uses no simulated connector', async () => {
        render(<DevBankInvitePreview />);
        fireEvent.press(screen.getByTestId('bip-real'));
        expect(text('bip-title')).toMatch(/REAL TrueLayer/);
        await screen.findByText('Link a bank');
        expect(screen.queryByTestId('bip-sim-connect-calls')).toBeNull();
    });
});

describe('Run 25 cycles', () => {
    it('finishes with exact counts, no stuck busy and PASS', async () => {
        render(<DevBankInvitePreview />);
        fireEvent.press(screen.getByTestId('bip-run-stress'));
        await screen.findByText('PASS', {}, { timeout: 90_000 });
        expect(text('bip-stress-cycles')).toBe('Cycles: 25');
        expect(text('bip-stress-connect-calls')).toMatch(/Connect calls: (\d+) \(expected \1\)/);
        expect(text('bip-stress-linked')).toMatch(/Linked results: (\d+) \(expected \1\)/);
        expect(text('bip-stress-finish-calls')).toBe('onFinish calls: 25 (expected 25)');
        expect(text('bip-stress-stuck-busy')).toBe('Stuck busy: no');
        expect(text('bip-stress-result')).toBe('PASS');
    }, 120_000);
});
