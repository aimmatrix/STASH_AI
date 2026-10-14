/**
 * __tests__/openBankingGate.test.ts
 *
 * Open Banking is hidden (PLAN Decision 3, 22 Sep 2026): no UK bank works in
 * production, so one master flag (featureFlags.openBanking) turns off every
 * provider's connect flow. Guards:
 *   1. The master flag beats every provider flag AND the __DEV__ force-on, so
 *      the simulator shows what users see.
 *   2. With the master flag on, each getter follows its own provider flag again.
 *   3. isFeatureAvailable('openBanking') answers to the master flag only, not
 *      to offThesisFeatures.
 *   4. Each of the five provider routes renders FeatureUnavailable from a
 *      hook-free wrapper, never an early return inside a component with hooks.
 *   5. The shipped config keeps it off, and Your accounts keeps the manual
 *      entry points plus sync and disconnect for the grandfathered connection (D10).
 *   6. Rendered: the grandfathered connection's notes read right (the end date
 *      filled in, no braces, never "reconnect"), the sync icon goes once the
 *      consent has lapsed, and a sync that hits a lapsed consent never relays
 *      the server's "please reconnect".
 */
/* eslint-disable @typescript-eslint/no-require-imports -- modules load fresh per flag set inside jest.isolateModules */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import TrueLayerCallbackRoute from '../app/truelayer-callback';
import EnableBankingCallbackRoute from '../app/enablebanking-callback';
import EnableBankingConnectRoute from '../app/enablebanking-connect';
import PlaidCallbackRoute from '../app/plaid-callback';
import PlaidConnectRoute from '../app/plaid-connect';
import ConnectedAccountsScreen from '../app/connected-accounts';

// The callback route reads onboarding status from AuthContext, which pulls in native auth modules.
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ hasCompletedOnboarding: true }) }));

// The route modules above load once, against this config: Open Banking off with
// every provider flag on. load() below repoints the same mock object at its own
// config and re-requires featureFlags/featureGates in isolation; the routes keep
// the flags they cached at import.
jest.mock('expo-constants', () => ({
    __esModule: true,
    default: {
        expoConfig: {
            extra: { featureFlags: { openBanking: false, bankLinking: true, enableBanking: true, saltEdge: true, plaid: true } },
        },
    },
}));
jest.mock('expo-router', () => {
    const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
    return {
        router: mockRouter,
        useRouter: () => mockRouter,
        useLocalSearchParams: () => ({}),
        Stack: { Screen: () => null },
    };
});
jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native');
    return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getUser: jest.fn(async () => ({ data: { user: null } })) } },
}));
jest.mock('../lib/banking/trueLayer', () => ({
    BankConnectError: class MockBankConnectError extends Error {},
    syncBankConnections: jest.fn(),
    connectTrueLayer: jest.fn(),
    disconnectBankConnection: jest.fn(),
    creditUtilization: () => null,
    formatBalance: () => '£0.00',
    humanizeAccountType: (type: string | null) => type ?? '',
    isCreditCard: () => false,
    isDebitCard: () => false,
}));
const mockSyncEnableBanking = jest.fn();
jest.mock('../lib/banking/enableBanking', () => ({
    syncEnableBanking: (...args: unknown[]) => mockSyncEnableBanking(...args),
}));
// Your accounts (rendered in section 6): one grandfathered connection, no accounts.
let mockConnections: unknown[] = [];
jest.mock('../hooks/useBankConnections', () => ({
    useBankConnections: () => ({
        connections: mockConnections,
        accounts: [],
        loading: false,
        refreshing: false,
        refresh: async () => {},
    }),
}));
jest.mock('../lib/currencyAggregation', () => ({
    bucketByCurrency: () => ({}),
    formatMultiCurrencyTotal: () => '£0.00',
    hasMixedCurrencies: () => false,
    useExchangeRates: () => ({ rates: {} }),
}));
jest.mock('../components/MainAccountCard', () => ({ MainAccountCard: () => null }));
jest.mock('../components/MainAccountDuplicateNotice', () => ({ MainAccountDuplicateNotice: () => null }));
jest.mock('../components/BankNameSheet', () => ({ BankNameSheet: () => null }));
jest.mock('../components/ui/ActionButtons', () => ({
    DeleteButton: ({ label }: { label: string }) =>
        require('react').createElement(require('react-native').Text, null, label),
}));
jest.mock('../lib/banking/plaid', () => ({}));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: jest.fn() }));

type Flags = Record<string, boolean>;

interface FlagModule {
    isOpenBankingEnabled: () => boolean;
    isBankLinkingEnabled: () => boolean;
    isEnableBankingEnabled: () => boolean;
    isSaltEdgeEnabled: () => boolean;
    isPlaidEnabled: () => boolean;
}
interface GateModule {
    isFeatureAvailable: (id: string) => boolean;
    OFF_THESIS_FEATURES: readonly string[];
}

const ALL_PROVIDERS_ON: Flags = { bankLinking: true, enableBanking: true, saltEdge: true, plaid: true };
const ALL_PROVIDERS_OFF: Flags = { bankLinking: false, enableBanking: false, saltEdge: false, plaid: false };

const globalDev = global as typeof globalThis & { __DEV__: boolean };
const ORIGINAL_DEV = globalDev.__DEV__;

afterEach(() => {
    globalDev.__DEV__ = ORIGINAL_DEV;
});

/** Load featureFlags + featureGates fresh against a given extra.featureFlags block. */
function load(featureFlags: Flags | undefined, dev: boolean): { flags: FlagModule; gates: GateModule } {
    globalDev.__DEV__ = dev;
    let flags!: FlagModule;
    let gates!: GateModule;
    // expo-constants is the file-level mock object below. featureFlags reads it
    // once at module init, so point it at this config, then load fresh copies.
    const Constants = (require('expo-constants') as { default: { expoConfig: unknown } }).default;
    Constants.expoConfig = { extra: featureFlags === undefined ? {} : { featureFlags } };
    jest.isolateModules(() => {
        flags = require('../lib/featureFlags') as FlagModule;
        gates = require('../lib/featureGates') as GateModule;
    });
    return { flags, gates };
}

function getters(flags: FlagModule) {
    return {
        bankLinking: flags.isBankLinkingEnabled(),
        enableBanking: flags.isEnableBankingEnabled(),
        saltEdge: flags.isSaltEdgeEnabled(),
        plaid: flags.isPlaidEnabled(),
    };
}

describe('openBanking master flag', () => {
    it.each([true, false])('off beats every provider flag (__DEV__=%s)', dev => {
        const { flags, gates } = load({ openBanking: false, ...ALL_PROVIDERS_ON, offThesisFeatures: true }, dev);
        expect(flags.isOpenBankingEnabled()).toBe(false);
        expect(getters(flags)).toEqual(ALL_PROVIDERS_OFF);
        expect(gates.isFeatureAvailable('openBanking')).toBe(false);
    });

    it.each([true, false])('defaults to off when the config has no flags block (__DEV__=%s)', dev => {
        const { flags, gates } = load(undefined, dev);
        expect(flags.isOpenBankingEnabled()).toBe(false);
        expect(getters(flags)).toEqual(ALL_PROVIDERS_OFF);
        expect(gates.isFeatureAvailable('openBanking')).toBe(false);
    });

    it('on: each getter follows its own flag in production', () => {
        for (const provider of Object.keys(ALL_PROVIDERS_ON)) {
            const { flags } = load({ openBanking: true, ...ALL_PROVIDERS_OFF, [provider]: true }, false);
            expect(getters(flags)).toEqual({ ...ALL_PROVIDERS_OFF, [provider]: true });
        }
        const allOff = load({ openBanking: true, ...ALL_PROVIDERS_OFF }, false);
        expect(getters(allOff.flags)).toEqual(ALL_PROVIDERS_OFF);
        const allOn = load({ openBanking: true, ...ALL_PROVIDERS_ON }, false);
        expect(getters(allOn.flags)).toEqual(ALL_PROVIDERS_ON);
    });

    it('on: the pure-JS providers keep their __DEV__ force-on; TrueLayer does not', () => {
        const { flags } = load({ openBanking: true, ...ALL_PROVIDERS_OFF }, true);
        expect(getters(flags)).toEqual({ bankLinking: false, enableBanking: true, saltEdge: true, plaid: true });
    });
});

describe("isFeatureAvailable('openBanking')", () => {
    it('is in the off-thesis set', () => {
        const { gates } = load({ openBanking: false }, false);
        expect(gates.OFF_THESIS_FEATURES).toContain('openBanking');
    });

    it('answers to the openBanking flag, not offThesisFeatures', () => {
        const onlyOb = load({ openBanking: true, offThesisFeatures: false }, false).gates;
        expect(onlyOb.isFeatureAvailable('openBanking')).toBe(true);
        expect(onlyOb.isFeatureAvailable('tax')).toBe(false);

        const onlyOffThesis = load({ openBanking: false, offThesisFeatures: true }, false).gates;
        expect(onlyOffThesis.isFeatureAvailable('openBanking')).toBe(false);
        expect(onlyOffThesis.isFeatureAvailable('tax')).toBe(true);
    });
});

const ROUTES: readonly [file: string, screen: string][] = [
    ['app/truelayer-callback.tsx', 'TrueLayerCallbackScreen'],
    ['app/enablebanking-callback.tsx', 'EnableBankingCallbackScreen'],
    ['app/enablebanking-connect.tsx', 'EnableBankingConnectScreen'],
    ['app/plaid-callback.tsx', 'PlaidCallbackScreen'],
    ['app/plaid-connect.tsx', 'PlaidConnectScreen'],
];

const ROUTE_SCREENS: readonly [file: string, screen: React.ComponentType][] = [
    ['app/truelayer-callback.tsx', TrueLayerCallbackRoute],
    ['app/enablebanking-callback.tsx', EnableBankingCallbackRoute],
    ['app/enablebanking-connect.tsx', EnableBankingConnectRoute],
    ['app/plaid-callback.tsx', PlaidCallbackRoute],
    ['app/plaid-connect.tsx', PlaidConnectRoute],
];

function source(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

describe.each(ROUTES)('%s', (file, screen) => {
    const src = source(file);

    it("gates on isFeatureAvailable('openBanking') and renders FeatureUnavailable", () => {
        expect(src).toContain("isFeatureAvailable('openBanking')");
        expect(src).toContain("import FeatureUnavailable from '../components/FeatureUnavailable';");
        expect(src).toContain("import { isFeatureAvailable } from '../lib/featureGates';");
    });

    it('does it from a hook-free default-export wrapper around the inner screen', () => {
        const wrapper = new RegExp(
            `export default function ${screen}\\(\\) \\{\\s*` +
                // The TrueLayer route hands the off branch to FlagOffRoute, which renders
                // FeatureUnavailable (and returns a not-yet-onboarded person to onboarding).
                `if \\(!isFeatureAvailable\\('openBanking'\\)\\) return <(?:FeatureUnavailable|FlagOffRoute) />;\\s*` +
                `return <${screen}Inner />;\\s*\\}`,
        );
        expect(src).toMatch(wrapper);
        expect(src).toContain(`function ${screen}Inner()`);
        expect(src.match(/export default /g)).toHaveLength(1);
    });
});

describe.each(ROUTE_SCREENS)('%s renders', (file, Screen) => {
    it('FeatureUnavailable while Open Banking is off, even with every provider flag on', () => {
        const view = render(React.createElement(Screen));
        expect(view.getByText('This part of Stash is taking a break')).toBeTruthy();
        view.unmount();
    });
});

describe('shipped config and Your accounts (D10)', () => {
    it('app.config.js ships openBanking: false', () => {
        const config = require('../app.config.js') as { extra: { featureFlags: Flags } };
        expect(config.extra.featureFlags.openBanking).toBe(false);
    });

    it('keeps manual entry, sync and disconnect; connect buttons hide through the getters', () => {
        const src = source('app/connected-accounts.tsx');
        expect(src).toContain("'/manual-bank/new'");
        // Bank accounts only: a card spends from its bank account, so a
        // separate card entry just duplicated the same money.
        for (const route of ["'/credit-card/manual/new'", "'/debit-card/manual/new'"]) {
            expect(src).not.toContain(route);
        }
        expect(src).toContain('<MainAccountCard');
        expect(src).toContain('onPress={() => handleSync(conn.id)}');
        expect(src).toContain('onPress={() => handleDisconnect(conn)}');
        // Sync and disconnect never answer to a provider gate: the grandfathered
        // Enable Banking connection keeps both. The master flag only rewords a
        // consent-expired sync error (section 6 proves the sync still runs).
        const handlers = src.slice(src.indexOf('const handleSync'), src.indexOf('const renderConnection'));
        expect(handlers).not.toMatch(/isEnableBankingEnabled|isFeatureAvailable/);
        expect(handlers.match(/isOpenBankingEnabled\(\)/g)).toHaveLength(1);
        // Connect entry points only render behind the provider getters.
        expect(src).toMatch(/\{isEnableBankingEnabled\(\) \? \(\s*<Pressable\s*onPress=\{\(\) => router\.push\('\/enablebanking-connect'/);
        expect(src).toMatch(/\{isPlaidEnabled\(\) \? \(\s*<Pressable\s*onPress=\{\(\) => router\.push\('\/plaid-connect'/);
    });

    it('never asks a grandfathered connection to reconnect while Open Banking is off', () => {
        const src = source('app/connected-accounts.tsx');
        expect(src).toMatch(/openBankingOn\s*\?\s*'Consent expired — reconnect to keep syncing\.'\s*:\s*'Bank sync has ended\. Your past transactions stay in Stash\.'/);
        expect(src).toMatch(/\{openBankingOn \? \(\s*<Text style=\{styles\.warningText\}>\s*Bank consent expires/);
        expect(src).toContain("'Bank sync ends {date}. Your past transactions stay in Stash.'");
    });
});

describe('Your accounts, rendered with Open Banking off (D10)', () => {
    const DAY = 86_400_000;
    const ENDED = 'Bank sync has ended. Your past transactions stay in Stash.';
    let alertSpy: jest.SpyInstance;

    function connection(overrides: Record<string, unknown>) {
        return {
            id: 'conn-1',
            user_id: 'user-1',
            provider: 'enable_banking',
            institution_id: null,
            institution_name: 'Monzo',
            institution_logo_url: null,
            status: 'active',
            last_error: null,
            last_error_at: null,
            last_synced_at: null,
            consent_expires_at: null,
            sync_in_progress: false,
            created_at: '2026-07-12T00:00:00Z',
            updated_at: '2026-09-22T00:00:00Z',
            ...overrides,
        };
    }

    function renderScreen() {
        return render(React.createElement(ConnectedAccountsScreen));
    }

    beforeEach(() => {
        alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        mockSyncEnableBanking.mockReset();
    });
    afterEach(() => {
        alertSpy.mockRestore();
        mockConnections = [];
    });

    it('a live consent in its last week shows the end date filled in, and keeps sync and disconnect', () => {
        const expiry = new Date(Date.now() + 3 * DAY);
        mockConnections = [connection({ consent_expires_at: expiry.toISOString() })];
        const view = renderScreen();

        const note = String(view.getByText(/^Bank sync ends /).props.children);
        expect(note).toBe(
            'Bank sync ends ' + expiry.toLocaleDateString('en-GB') + '. Your past transactions stay in Stash.',
        );
        expect(note).not.toMatch(/[{}]/);
        expect(view.queryByText(/reconnect/i)).toBeNull();
        expect(view.getByLabelText('Sync bank connection')).toBeTruthy();
        expect(view.getByText('Disconnect')).toBeTruthy();
        // Manual entry stays; every connect button is gone.
        expect(view.getByText('Add another account')).toBeTruthy();
        expect(view.queryByText(/Connect a bank/)).toBeNull();
        view.unmount();
    });

    it('a lapsed consent on a row still marked active says sync has ended and drops the sync icon', () => {
        mockConnections = [connection({ consent_expires_at: new Date(Date.now() - 3_600_000).toISOString() })];
        const view = renderScreen();
        expect(view.getByText(ENDED)).toBeTruthy();
        expect(view.queryByText(/reconnect/i)).toBeNull();
        expect(view.queryByLabelText('Sync bank connection')).toBeNull();
        expect(view.getByText('Disconnect')).toBeTruthy();
        view.unmount();
    });

    it('an expired connection says sync has ended and drops the sync icon', () => {
        mockConnections = [
            connection({ status: 'expired', consent_expires_at: new Date(Date.now() - 2 * DAY).toISOString() }),
        ];
        const view = renderScreen();
        expect(view.getByText(ENDED)).toBeTruthy();
        expect(view.queryByText(/reconnect/i)).toBeNull();
        expect(view.queryByLabelText('Sync bank connection')).toBeNull();
        expect(view.getByText('Disconnect')).toBeTruthy();
        view.unmount();
    });

    it('a sync that hits a lapsed consent never relays "please reconnect"', async () => {
        mockConnections = [connection({ consent_expires_at: new Date(Date.now() + 3 * DAY).toISOString() })];
        mockSyncEnableBanking.mockResolvedValueOnce({
            synced: 0,
            failed: 1,
            errors: [{ connectionId: 'conn-1', message: 'Consent expired — please reconnect.' }],
            totals: { accounts: 0, transactions: 0 },
        });
        const view = renderScreen();
        await act(async () => {
            fireEvent.press(view.getByLabelText('Sync bank connection'));
        });
        expect(mockSyncEnableBanking).toHaveBeenCalledWith('conn-1');
        expect(alertSpy).toHaveBeenCalledWith('Sync Issue', ENDED);
        view.unmount();
    });

    it('any other sync error is shown as the server sent it', async () => {
        mockConnections = [connection({ consent_expires_at: new Date(Date.now() + 30 * DAY).toISOString() })];
        mockSyncEnableBanking.mockResolvedValueOnce({
            synced: 0,
            failed: 1,
            errors: [{ connectionId: 'conn-1', message: 'The bank did not answer in time.' }],
            totals: { accounts: 0, transactions: 0 },
        });
        const view = renderScreen();
        await act(async () => {
            fireEvent.press(view.getByLabelText('Sync bank connection'));
        });
        expect(alertSpy).toHaveBeenCalledWith('Sync Issue', 'The bank did not answer in time.');
        view.unmount();
    });
});
