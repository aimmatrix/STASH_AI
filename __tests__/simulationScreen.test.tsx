/**
 * __tests__/simulationScreen.test.tsx
 *
 * The in-app what-if simulator (components/SimulationScreen.tsx): intro and
 * example, ledger, request ordering (double tap, Cancel, stale response,
 * timeout), needs-balance, draft per user, offline, non-Pro, a 30-cycle soak,
 * and the promise that the screen never writes to the database.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { clearSimulatorDraft, getSimulatorDraft } from '../lib/simulatorDraft';

// ── Mutable mock state ───────────────────────────────────────────────────────
const mockUser: { current: { id: string } | null } = { current: { id: 'u1' } };
const mockPro = { viewerIsPro: true };
const mockNet = { isOnline: true };
const mockSimulate = jest.fn();
const mockRequestBalance = jest.fn();
const mockWrites = { insert: jest.fn(), update: jest.fn(), upsert: jest.fn(), delete: jest.fn(), rpc: jest.fn() };

jest.mock('expo-router', () => ({ useRouter: () => ({ canGoBack: () => true, back: jest.fn(), replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({
    ArrowUp: () => null, ChevronLeft: () => null, Info: () => null, ChevronDown: () => null, ChevronUp: () => null,
}));
jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    const entering = () => ({ springify: () => ({}) });
    return { __esModule: true, default: { View }, FadeIn: {}, FadeOut: {}, FadeInDown: entering(), useReducedMotion: () => false };
});
jest.mock('../components/animations/SimulatorForecast', () => ({ SimulatorForecast: () => null }));
jest.mock('../components/GoalBottomSheet', () => ({ GoalBottomSheet: () => null }));
jest.mock('../components/ProGate', () => {
    const { Text } = require('react-native');
    return { ProGate: () => <Text>PROGATE</Text> };
});
jest.mock('../components/TextInput', () => {
    const React = require('react');
    const { TextInput } = require('react-native');
    return { TextInput: React.forwardRef((props: any, ref: any) => <TextInput ref={ref} {...props} />) };
});
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser.current }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP', currencySymbol: '£' }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => mockNet }));
jest.mock('../lib/balanceCheckInEvents', () => ({ requestBalanceCheckInOpen: (...a: unknown[]) => mockRequestBalance(...a) }));
jest.mock('../lib/supabase', () => {
    const chain: any = new Proxy({}, {
        get: (_t, prop: string) => {
            if (prop in mockWrites) return (...a: unknown[]) => { (mockWrites as any)[prop](...a); return chain; };
            if (prop === 'then') return undefined;
            return () => chain;
        },
    });
    return { supabase: { from: () => chain, rpc: (...a: unknown[]) => { mockWrites.rpc(...a); return chain; } } };
});
jest.mock('../lib/simulator', () => {
    class SimulationNeedsBalanceError extends Error {
        readonly code = 'needs_balance' as const;
        constructor() { super('Add your current balance first so the forecast starts from real numbers.'); }
    }
    return { SimulationNeedsBalanceError, simulatePurchase: (...a: unknown[]) => mockSimulate(...a) };
});

import { SimulationScreen } from '../components/SimulationScreen';
import { SimulationNeedsBalanceError } from '../lib/simulator';

// ── Helpers ──────────────────────────────────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, '0');
const todayYmd = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const shortDate = (y: number, m: number, d: number) =>
    new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const gbp = (n: number) => formatMoneyAnyCurrency(n, 'GBP');

function makeResult(over: Record<string, unknown> = {}, projOver: Record<string, unknown> = {}) {
    return {
        is_affordable: false,
        impact_summary: 'IMPACT PROSE',
        ai_whisper: 'WHISPER A',
        currency_code: 'GBP',
        projection: {
            purchase_amount: 120,
            hypothetical_income: 0,
            bills_reserved: 30,
            baseline_cash: 100,
            bills_through: '2026-11-13',
            scenario_date: todayYmd(),
            wallet_after_purchase: -20,
            safe_to_spend_after_purchase: -50,
            unfunded_amount: 20,
            obligation_shortfall: 50,
            ...projOver,
        },
        ...over,
    };
}

function deferred<T>() {
    let resolve!: (v: T) => void; let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}

const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const INPUT = 'Describe a purchase to simulate';

beforeEach(() => {
    jest.clearAllMocks();
    mockUser.current = { id: 'u1' };
    mockPro.viewerIsPro = true;
    mockNet.isOnline = true;
    mockSimulate.mockReset();
    clearSimulatorDraft();
});

describe('intro and example', () => {
    it('Pro with an empty composer sees the intro, a £ example and Try this example, which runs it once', async () => {
        mockSimulate.mockResolvedValue(makeResult());
        const ui = render(<SimulationScreen />);
        expect(ui.getByText('Try a purchase before you make it')).toBeTruthy();
        expect(ui.getByText('EXAMPLE')).toBeTruthy();
        expect(ui.getByText(/£120/)).toBeTruthy();
        expect(ui.getByText('The amount is made up. Your real balance is used for the forecast.')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Try this example'));
        await flush();
        expect(mockSimulate).toHaveBeenCalledTimes(1);
        expect(mockSimulate).toHaveBeenCalledWith('u1', 'What if I spend £120 on concert tickets?');
    });

    it('hides the example button once something is typed', () => {
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £5');
        expect(ui.queryByLabelText('Try this example')).toBeNull();
    });

    it('non-Pro sees the intro and the gate, with no example button', () => {
        mockPro.viewerIsPro = false;
        const ui = render(<SimulationScreen />);
        expect(ui.getByText('Try a purchase before you make it')).toBeTruthy();
        expect(ui.getByText('PROGATE')).toBeTruthy();
        expect(ui.queryByLabelText('Try this example')).toBeNull();
        expect(ui.queryByLabelText(INPUT)).toBeNull();
    });
});

describe('result ledger', () => {
    it('renders every row with exact values and the short-on-the-day line', async () => {
        mockSimulate.mockResolvedValue(makeResult());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('This creates a shortfall.')).toBeTruthy();
        expect(ui.getByText('Forecast for today')).toBeTruthy();
        expect(ui.getByLabelText('Spendable cash now, £100.00')).toBeTruthy();
        expect(ui.getByLabelText('This purchase, −£120.00')).toBeTruthy();
        expect(ui.getByLabelText(`Cash after the purchase, ${gbp(-20)}`)).toBeTruthy();
        expect(ui.getByLabelText(`Bills due by ${shortDate(2026, 11, 13)}, −£30.00`)).toBeTruthy();
        expect(ui.getByLabelText(`Left after bills, ${gbp(-50)}`)).toBeTruthy();
        expect(ui.queryByLabelText(/Money coming in/)).toBeNull();
        expect(ui.getByText(`You'd be £20.00 short on the day you buy it.`)).toBeTruthy();
        expect(ui.getByText('WHISPER A')).toBeTruthy();
        // negative values are red
        const { StyleSheet } = require('react-native');
        const { C } = require('../components/chat/chatTokens');
        expect(StyleSheet.flatten(ui.getByText(gbp(-20)).props.style).color).toBe(C.danger);
        expect(StyleSheet.flatten(ui.getByText(gbp(-50)).props.style).color).toBe(C.danger);
        expect(StyleSheet.flatten(ui.getByText('£100.00').props.style).color).not.toBe(C.danger);
        // impact prose lives behind the named disclosure
        expect(ui.queryByText('IMPACT PROSE')).toBeNull();
        fireEvent.press(ui.getByText('How the forecast works'));
        expect(ui.getByText('IMPACT PROSE')).toBeTruthy();
    });

    it('shows the later-date title and a "no bills" row', async () => {
        mockSimulate.mockResolvedValue(makeResult({}, {
            scenario_date: '2026-12-25', bills_reserved: 0, hypothetical_income: 500,
            wallet_after_purchase: 480, safe_to_spend_after_purchase: 480,
        }));
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText(`Forecast for ${shortDate(2026, 12, 25)}`)).toBeTruthy();
        expect(ui.getByLabelText(`No bills due by ${shortDate(2026, 11, 13)}, £0.00`)).toBeTruthy();
        expect(ui.getByLabelText('Money coming in you mentioned, +£500.00')).toBeTruthy();
    });

    it('survives the old result shape without baseline_cash', async () => {
        mockSimulate.mockResolvedValue(makeResult({}, { baseline_cash: undefined, bills_through: undefined, scenario_date: undefined }));
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.queryByLabelText(/Spendable cash now/)).toBeNull();
        expect(ui.getByLabelText('This purchase, −£120.00')).toBeTruthy();
    });
});

describe('validation', () => {
    it('asks for the price with a currency sign and does not call the forecast', async () => {
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'buy a car');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('Add the price with your currency sign, like £120.')).toBeTruthy();
        expect(mockSimulate).not.toHaveBeenCalled();
    });

    it('refuses an amount over the maximum', async () => {
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £999999999999');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText(`Enter an amount under ${gbp(100_000_000)}.`)).toBeTruthy();
        expect(mockSimulate).not.toHaveBeenCalled();
    });
});

describe('request handling', () => {
    it('a double tap sends one request', async () => {
        const d = deferred<any>();
        mockSimulate.mockReturnValue(d.promise);
        const ui = render(<SimulationScreen />);
        const input = ui.getByLabelText(INPUT);
        fireEvent.changeText(input, 'spend £50 on shoes');
        const send = ui.getByLabelText('Get forecast');
        fireEvent.press(send);
        fireEvent.press(send);
        await flush();
        expect(mockSimulate).toHaveBeenCalledTimes(1);
        await act(async () => { d.resolve(makeResult()); });
    });

    it('a response that arrives after Cancel and a second request is ignored', async () => {
        const first = deferred<any>(); const second = deferred<any>();
        mockSimulate.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £50 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        fireEvent.press(ui.getByLabelText('Cancel'));
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(mockSimulate).toHaveBeenCalledTimes(2);
        await act(async () => { second.resolve(makeResult({ ai_whisper: 'WHISPER B' })); });
        await act(async () => { first.resolve(makeResult({ ai_whisper: 'WHISPER A' })); });
        expect(ui.getByText('WHISPER B')).toBeTruthy();
        expect(ui.queryByText('WHISPER A')).toBeNull();
    });

    it('Cancel during loading restores the composer with the text', async () => {
        mockSimulate.mockReturnValue(deferred<any>().promise);
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £50 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('Checking your balance and bills…')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Cancel'));
        expect(ui.queryByText('Checking your balance and bills…')).toBeNull();
        expect(ui.getByLabelText(INPUT).props.value).toBe('spend £50 on shoes');
    });

    it('times out after 45 s instead of loading forever', async () => {
        jest.useFakeTimers();
        try {
            mockSimulate.mockReturnValue(new Promise(() => {}));
            const ui = render(<SimulationScreen />);
            fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £50 on shoes');
            fireEvent.press(ui.getByLabelText('Get forecast'));
            await flush();
            expect(ui.getByText('Checking your balance and bills…')).toBeTruthy();
            await act(async () => { jest.advanceTimersByTime(45_000); });
            await flush();
            expect(ui.getByText('The forecast took too long. Check your connection and try again.')).toBeTruthy();
            expect(ui.queryByText('Checking your balance and bills…')).toBeNull();
            expect(ui.getByLabelText('Try again')).toBeTruthy();
        } finally {
            jest.useRealTimers();
        }
    });

    it('a generic error shows its message and Try again re-runs the same query', async () => {
        mockSimulate.mockRejectedValueOnce(new Error('Boom')).mockResolvedValueOnce(makeResult());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £50 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('Boom')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Try again'));
        await flush();
        expect(mockSimulate).toHaveBeenCalledTimes(2);
        expect(mockSimulate.mock.calls[1][1]).toBe('spend £50 on shoes');
        expect(ui.getByText('WHISPER A')).toBeTruthy();
    });

    it('needs-balance shows Add my balance, which opens the balance check-in', async () => {
        mockSimulate.mockRejectedValue(new SimulationNeedsBalanceError());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £50 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('Add your current balance first so the forecast starts from real numbers.')).toBeTruthy();
        expect(ui.queryByLabelText('Try again')).toBeNull();
        // The send button is disabled while this notice is up; Add my balance is the one action.
        expect(ui.getByLabelText('Get forecast').props.accessibilityState?.disabled).toBe(true);
        fireEvent.press(ui.getByLabelText('Get forecast'));
        expect(mockSimulate).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByLabelText('Add my balance'));
        expect(mockRequestBalance).toHaveBeenCalledWith('link');
        // Pressing it clears the notice, so the send button is live again on return.
        expect(ui.queryByLabelText('Add my balance')).toBeNull();
        expect(ui.getByLabelText('Get forecast').props.accessibilityState?.disabled).toBe(false);
    });

    it('Cancel stays reachable while loading and the loading container is not one accessible element', async () => {
        mockSimulate.mockReturnValue(deferred<any>().promise);
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £50 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByLabelText('Cancel')).toBeTruthy();
        const loadingText = ui.getByText('Checking your balance and bills…');
        expect(loadingText.props.accessibilityLiveRegion).toBe('polite');
        // Every container shared by the loading text and Cancel is a plain group,
        // not one accessible element that would swallow the button.
        const ancestors = (el: any) => { const out = new Set<any>(); for (let n = el.parent; n; n = n.parent) out.add(n); return out; };
        const textUp = ancestors(loadingText);
        const shared = [...ancestors(ui.getByLabelText('Cancel'))].filter(n => textUp.has(n));
        expect(shared.length).toBeGreaterThan(0);
        for (const n of shared) expect(n.props?.accessible).not.toBe(true);
    });
});

describe('amount validation order', () => {
    it.each(['spend €12,50 on lunch', 'spend €1.234,56 on a bike'])('"%s" asks for a full stop and does not forecast', async (q) => {
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), q);
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('Use a full stop for decimals, like £12.50.')).toBeTruthy();
        expect(mockSimulate).not.toHaveBeenCalled();
    });

    it('a thousands comma and a normal decimal are forecast', async () => {
        mockSimulate.mockResolvedValue(makeResult());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £1,250 on a laptop');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(mockSimulate).toHaveBeenCalledTimes(1);
    });

    it('a phone/order number next to a real price still forecasts', async () => {
        mockSimulate.mockResolvedValue(makeResult());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'order 07911123456 for £50');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(mockSimulate).toHaveBeenCalledTimes(1);
    });

    it('an amount over the maximum shows the too-large message', async () => {
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £200,000,000');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText(`Enter an amount under ${gbp(100_000_000)}.`)).toBeTruthy();
        expect(mockSimulate).not.toHaveBeenCalled();
    });

    it('a response without a projection shows the missing-price error, never a verdict', async () => {
        mockSimulate.mockResolvedValue({ ...makeResult(), projection: null });
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £50 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('Add the price with your currency sign, like £120.')).toBeTruthy();
        expect(ui.queryByText('This creates a shortfall.')).toBeNull();
        expect(ui.queryByText('WHISPER A')).toBeNull();
        expect(ui.getByLabelText(INPUT)).toBeTruthy();
    });
});

describe('account identity changes', () => {
    it('a momentary null user (token refresh) keeps the shown result', async () => {
        mockSimulate.mockResolvedValue(makeResult());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('WHISPER A')).toBeTruthy();
        mockUser.current = null;
        ui.rerender(<SimulationScreen />);
        mockUser.current = { id: 'u1' };
        ui.rerender(<SimulationScreen />);
        await flush();
        expect(ui.getByText('WHISPER A')).toBeTruthy();
    });

    it('a null user mid-request does not abandon it', async () => {
        const d = deferred<any>();
        mockSimulate.mockReturnValue(d.promise);
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        mockUser.current = null;
        ui.rerender(<SimulationScreen />);
        mockUser.current = { id: 'u1' };
        ui.rerender(<SimulationScreen />);
        await act(async () => { d.resolve(makeResult()); });
        expect(ui.getByText('WHISPER A')).toBeTruthy();
    });

    it('mounting before auth has loaded still restores the draft once the user arrives', async () => {
        const { setSimulatorDraft } = require('../lib/simulatorDraft');
        setSimulatorDraft('u1', 'spend £40 on a jacket');
        mockUser.current = null;
        const ui = render(<SimulationScreen />);
        mockUser.current = { id: 'u1' };
        ui.rerender(<SimulationScreen />);
        await flush();
        expect(ui.getByLabelText(INPUT).props.value).toBe('spend £40 on a jacket');
    });

    it('switching A to B shows B\'s draft and drops A\'s result', async () => {
        mockSimulate.mockResolvedValue(makeResult());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('WHISPER A')).toBeTruthy();
        const { setSimulatorDraft } = require('../lib/simulatorDraft');
        setSimulatorDraft('u2', 'spend £9 on B');
        mockUser.current = { id: 'u2' };
        ui.rerender(<SimulationScreen />);
        await flush();
        expect(ui.queryByText('WHISPER A')).toBeNull();
        expect(ui.getByLabelText(INPUT).props.value).toBe('spend £9 on B');
    });
});

describe('edit, reset and draft', () => {
    it('Change this scenario keeps the text; Start over clears it and the draft', async () => {
        mockSimulate.mockResolvedValue(makeResult());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        fireEvent.press(ui.getByLabelText('Change this scenario'));
        expect(ui.getByLabelText(INPUT).props.value).toBe('spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(getSimulatorDraft('u1')).toBe('spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Start over'));
        expect(ui.getByLabelText(INPUT).props.value).toBe('');
        expect(getSimulatorDraft('u1')).toBe('');
    });

    it('restores the draft on re-mount for the same user, not for another', () => {
        const first = render(<SimulationScreen />);
        fireEvent.changeText(first.getByLabelText(INPUT), 'spend £77 on a coat');
        first.unmount();
        const again = render(<SimulationScreen />);
        expect(again.getByLabelText(INPUT).props.value).toBe('spend £77 on a coat');
        again.unmount();
        mockUser.current = { id: 'u2' };
        const other = render(<SimulationScreen />);
        expect(other.getByLabelText(INPUT).props.value).toBe('');
    });

    it('Save up for this is offered with its reassurance, and the old buttons are gone', async () => {
        mockSimulate.mockResolvedValue(makeResult());
        const ui = render(<SimulationScreen />);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £120 on shoes');
        fireEvent.press(ui.getByLabelText('Get forecast'));
        await flush();
        expect(ui.getByText('Save up for this')).toBeTruthy();
        expect(ui.getByText('Opens a savings goal form. Nothing is saved until you tap Create Goal.')).toBeTruthy();
        expect(ui.queryByText('Create a Sinking Fund for this')).toBeNull();
        expect(ui.queryByText('Ask another question')).toBeNull();
    });
});

describe('offline', () => {
    it('shows one amber line and disables send and the example', () => {
        mockNet.isOnline = false;
        const ui = render(<SimulationScreen />);
        expect(ui.getByText('The simulator needs internet. Your question is kept.')).toBeTruthy();
        expect(ui.getByLabelText('Try this example').props.accessibilityState?.disabled).toBe(true);
        fireEvent.changeText(ui.getByLabelText(INPUT), 'spend £50 on shoes');
        expect(ui.getByLabelText('Get forecast').props.accessibilityState?.disabled).toBe(true);
        fireEvent.press(ui.getByLabelText('Get forecast'));
        expect(mockSimulate).not.toHaveBeenCalled();
    });
});

describe('soak and safety', () => {
    it('30 rapid cycles leave a consistent screen and write nothing', async () => {
        let n = 0;
        mockSimulate.mockImplementation(async () => makeResult({ ai_whisper: `WHISPER ${++n}` }));
        const ui = render(<SimulationScreen />);
        for (let i = 1; i <= 30; i++) {
            fireEvent.changeText(ui.getByLabelText(INPUT), `spend £${i + 10} on thing ${i}`);
            fireEvent.press(ui.getByLabelText('Get forecast'));
            await flush();
            expect(ui.getByText(`WHISPER ${i}`)).toBeTruthy();
            if (i % 2 === 1) {
                fireEvent.press(ui.getByLabelText('Change this scenario'));
                expect(ui.getByLabelText(INPUT).props.value).toBe(`spend £${i + 10} on thing ${i}`);
            } else {
                fireEvent.press(ui.getByLabelText('Start over'));
                expect(ui.getByLabelText(INPUT).props.value).toBe('');
            }
        }
        expect(mockSimulate).toHaveBeenCalledTimes(30);
        expect(ui.queryByText('Checking your balance and bills…')).toBeNull();
        expect(ui.getByLabelText(INPUT)).toBeTruthy();
        for (const [name, spy] of Object.entries(mockWrites)) expect({ name, calls: spy.mock.calls.length }).toEqual({ name, calls: 0 });
    });
});
