/**
 * __tests__/analyticsContext.test.ts
 *
 * lib/analyticsContext.ts (final_design.md §B.1, §B.2, §B.4):
 *   - buildAppProperties: a SUPERSET of the SDK's own app properties (dropping
 *     $app_build / $app_version would silently stop Application Installed /
 *     Updated), with OS, OTA, environment and schema; base unchanged on a throw;
 *   - withOccurrenceContext: the event's local time from the SDK timestamp,
 *     across the 25 Oct 2026 UK clock change;
 *   - policyBackstop: forbidden keys and nested objects dropped, `$` props kept,
 *     fails closed;
 *   - autocaptureBackpressure: `$autocapture` shed only at queue >= 600;
 *   - the identity-reset cause note;
 *   - delivery health (lib/analyticsHealth.ts, §D.3): only a failed event batch
 *     is a drop, one `analytics_delivery_issue` per process on background;
 *   - context/NetworkContext.tsx feeds the `net` context (lib/analyticsBus).
 */
process.env.TZ = 'Europe/London';

// The delivery-health report goes through track(); nothing may reach the SDK.
jest.mock('../lib/posthog', () => ({
    posthog: {
        capture: jest.fn(),
        screen: jest.fn(),
        register: jest.fn(),
        identify: jest.fn(),
        reset: jest.fn(),
        setPersonProperties: jest.fn(),
    },
}));
// NetworkContext's inputs, driven by hand (only NetworkContext imports these here).
const mockNetListeners: ((state: Record<string, unknown>) => void)[] = [];
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: {
        addEventListener: jest.fn((cb: (state: Record<string, unknown>) => void) => {
            mockNetListeners.push(cb);
            return jest.fn();
        }),
        fetch: jest.fn(() => new Promise(() => {})),
    },
}));
// The pending count never answers: these tests are about `net`, not the banner count.
jest.mock('../lib/offlineQueue', () => ({ getPendingCount: jest.fn(() => new Promise(() => {})) }));
jest.mock('../lib/networkProbeUrl', () => ({ getSupabaseProbeUrl: jest.fn(() => 'https://probe.test') }));

import React from 'react';
import { AppState, Platform, Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { NetworkProvider } from '../context/NetworkContext';
import { __resetAnalyticsBusForTests, getNetworkState } from '../lib/analyticsBus';
import { ANALYTICS_SCHEMA, validateCanonical } from '../lib/analyticsCatalogue';
import {
    __resetAnalyticsHealthForTests,
    getAnalyticsHealthCounters,
    startAnalyticsHealth,
} from '../lib/analyticsHealth';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';

const mockCapture = (jest.requireMock('../lib/posthog') as { posthog: { capture: jest.Mock } }).posthog.capture;

type Ctx = typeof import('../lib/analyticsContext');

const BASE = { $app_build: '1', $app_version: '2.3.3', $locale: 'en-GB', $timezone: 'Europe/London', $device_type: 'Mobile' };
const UPDATE_ID = '0b9f3d2a-6c1e-4f7a-9d2b-8e5c4a3f2b10';

const SIMULATOR_DOCS = 'file:///Users/me/Library/Developer/CoreSimulator/Devices/X/data/Documents/';
const DEVICE_DOCS = 'file:///var/mobile/Containers/Data/Application/X/Documents/';

/**
 * buildAppProperties(base) in a fresh module registry, with expo-updates mocked
 * as given (or throwing / absent). It requires its native modules lazily, so
 * the call itself has to run inside the isolated registry.
 */
function buildWith(
    updates: Record<string, unknown> | 'throws' | 'absent',
    base: object = { ...BASE },
    documentDirectory: string = SIMULATOR_DOCS,
    platform?: { OS: string; constants?: Record<string, unknown> },
): Record<string, unknown> {
    let out: Record<string, unknown> | undefined;
    jest.isolateModules(() => {
        if (platform) {
            // The isolated registry has its own react-native: set ITS Platform.
            const { Platform: P } = require('react-native') as typeof import('react-native');
            jest.replaceProperty(P, 'OS', platform.OS as typeof P.OS);
            if (platform.constants) {
                Object.defineProperty(P, 'constants', { configurable: true, get: () => platform.constants });
            }
        }
        if (updates === 'throws') {
            jest.doMock('expo-updates', () => { throw new Error('native module missing'); });
        } else if (updates === 'absent') {
            jest.doMock('expo-updates', () => { throw new Error("Cannot find module 'expo-updates'"); }, { virtual: true });
        } else {
            jest.doMock('expo-updates', () => updates);
        }
        jest.doMock('expo-file-system/legacy', () => ({ documentDirectory }));
        const ctx = require('../lib/analyticsContext') as Ctx;
        out = ctx.buildAppProperties(base) as Record<string, unknown>;
    });
    return out!;
}

const realDev = (global as { __DEV__?: boolean }).__DEV__;
afterEach(() => {
    (global as { __DEV__?: boolean }).__DEV__ = realDev;
    jest.dontMock('expo-updates');
    jest.dontMock('expo-file-system/legacy');
});

describe('buildAppProperties', () => {
    it('keeps every base property and adds the schema-2 context (OTA build)', () => {
        (global as { __DEV__?: boolean }).__DEV__ = false;
        const props = buildWith({ updateId: UPDATE_ID, isEmbeddedLaunch: false, isEmergencyLaunch: false, channel: 'production' });
        expect(props).toMatchObject(BASE);
        expect(props).toMatchObject({
            $os_name: Platform.OS === 'ios' ? 'iOS' : 'Android',
            ota_update_id: UPDATE_ID,
            ota_embedded: false,
            ota_emergency: false,
            app_environment: 'production',
            analytics_schema: ANALYTICS_SCHEMA,
        });
        expect(props).not.toHaveProperty('environment');
        expect(props).not.toHaveProperty('ota_channel');
        expect(props).not.toHaveProperty('ota_runtime_version');
    });

    it('an embedded launch has a null update id; preview maps to preview', () => {
        (global as { __DEV__?: boolean }).__DEV__ = false;
        expect(buildWith({ updateId: null, isEmbeddedLaunch: true, isEmergencyLaunch: false, channel: 'preview' })).toMatchObject({
            ...BASE,
            ota_update_id: null,
            ota_embedded: true,
            app_environment: 'preview',
        });
    });

    it('an emergency launch (a downloaded update failed to start) is flagged', () => {
        (global as { __DEV__?: boolean }).__DEV__ = false;
        const props = buildWith({ updateId: null, isEmbeddedLaunch: true, isEmergencyLaunch: true, channel: 'production' });
        expect(props.ota_emergency).toBe(true);
    });

    it('__DEV__ is development whatever the channel; an unknown channel is unknown', () => {
        (global as { __DEV__?: boolean }).__DEV__ = true;
        expect(buildWith({ channel: 'production' }).app_environment).toBe('development');

        (global as { __DEV__?: boolean }).__DEV__ = false;
        expect(buildWith({ channel: 'development' }).app_environment).toBe('development');
        expect(buildWith({ channel: 'staging-2' }).app_environment).toBe('unknown');
        expect(buildWith({ channel: null }).app_environment).toBe('unknown');
    });

    it('still a superset (without OTA fields) when expo-updates throws', () => {
        (global as { __DEV__?: boolean }).__DEV__ = false;
        const props = buildWith('throws');
        expect(props).toMatchObject(BASE);
        expect(props).toMatchObject({ app_environment: 'unknown', analytics_schema: ANALYTICS_SCHEMA });
        expect(props).toHaveProperty('$os_name');
        expect(props).not.toHaveProperty('ota_update_id');
    });

    it('still a superset when expo-updates is absent', () => {
        const props = buildWith('absent');
        expect(props).toMatchObject(BASE);
        expect(props.analytics_schema).toBe(ANALYTICS_SCHEMA);
    });

    it('returns base itself when building throws', () => {
        const base = new Proxy({ ...BASE }, { ownKeys() { throw new Error('boom'); } });
        expect(buildWith({ channel: 'production' }, base)).toBe(base);
    });

    it('tells an iOS simulator from a phone by its documents directory', () => {
        const ios = { OS: 'ios' };
        expect(buildWith({ channel: 'production' }, { ...BASE }, SIMULATOR_DOCS, ios)).toMatchObject({ $os_name: 'iOS', $is_emulator: true });
        expect(buildWith({ channel: 'production' }, { ...BASE }, DEVICE_DOCS, ios)).toMatchObject({ $os_name: 'iOS', $is_emulator: false });
    });

    it('Android: OS name, release as the version, emulator from the build fingerprint or model', () => {
        const android = (constants: Record<string, unknown>) => ({ OS: 'android', constants });
        expect(buildWith({ channel: 'production' }, { ...BASE }, DEVICE_DOCS, android({
            Release: '14', Fingerprint: 'generic/sdk_gphone64_arm64/emu64a:14', Model: 'Pixel',
        }))).toMatchObject({ $os_name: 'Android', $os_version: '14', $is_emulator: true });
        expect(buildWith({ channel: 'production' }, { ...BASE }, DEVICE_DOCS, android({
            Release: '13', Fingerprint: 'google/x', Model: 'sdk_gphone64_arm64',
        }))).toMatchObject({ $is_emulator: true });
        expect(buildWith({ channel: 'production' }, { ...BASE }, DEVICE_DOCS, android({
            Release: '14', Fingerprint: 'google/husky/husky:14/AP1A', Model: 'Pixel 8 Pro',
        }))).toMatchObject({ $os_name: 'Android', $os_version: '14', $is_emulator: false });
        // Nothing to judge by: omitted, never guessed.
        expect(buildWith({ channel: 'production' }, { ...BASE }, DEVICE_DOCS, android({}))).not.toHaveProperty('$is_emulator');
    });
});

describe('withOccurrenceContext', () => {
    const ctx = jest.requireActual('../lib/analyticsContext') as Ctx;

    it('BST: Saturday 24 Oct 2026 12:00Z is 13:00 local, offset +60, ISO dow 6', () => {
        const out = ctx.withOccurrenceContext({ event: 'transaction_logged', properties: { a: 1 }, timestamp: new Date('2026-10-24T12:00:00Z') });
        expect(out?.properties).toEqual({ a: 1, local_hour: 13, local_dow: 6, utc_offset_min: 60 });
    });

    it('GMT after the clock change: Monday 26 Oct 2026 12:00Z is 12:00 local, offset 0, ISO dow 1', () => {
        const out = ctx.withOccurrenceContext({ event: 'transaction_logged', properties: {}, timestamp: new Date('2026-10-26T12:00:00Z') });
        expect(out?.properties).toEqual({ local_hour: 12, local_dow: 1, utc_offset_min: 0 });
        expect(Object.is(out?.properties?.utc_offset_min, 0)).toBe(true); // never -0
    });

    it('either side of 01:00 UTC on 25 Oct the offset differs; Sunday is ISO 7', () => {
        const before = ctx.withOccurrenceContext({ event: 'x', timestamp: new Date('2026-10-25T00:30:00Z') });
        const after = ctx.withOccurrenceContext({ event: 'x', timestamp: new Date('2026-10-25T01:30:00Z') });
        expect(before?.properties).toMatchObject({ utc_offset_min: 60, local_hour: 1, local_dow: 7 });
        expect(after?.properties).toMatchObject({ utc_offset_min: 0, local_hour: 1, local_dow: 7 });
    });

    it('applies to $screen', () => {
        const out = ctx.withOccurrenceContext({ event: '$screen', properties: { $screen_name: '/goals' }, timestamp: new Date('2026-10-24T12:00:00Z') });
        expect(out?.properties).toEqual({ $screen_name: '/goals', local_hour: 13, local_dow: 6, utc_offset_min: 60 });
    });

    it.each(['$autocapture', '$identify', '$set', '$exception', '$create_alias', '$groupidentify'])(
        'leaves %s untouched',
        (name) => {
            const event = { event: name, properties: { p: 1 }, timestamp: new Date('2026-10-24T12:00:00Z') };
            expect(ctx.withOccurrenceContext(event)).toBe(event);
        },
    );

    it('falls back to now without a usable timestamp, and passes null through', () => {
        const out = ctx.withOccurrenceContext({ event: 'x', properties: {}, timestamp: new Date('nope') });
        expect(out?.properties).toHaveProperty('local_hour');
        expect(ctx.withOccurrenceContext(null)).toBeNull();
    });
});

describe('policyBackstop', () => {
    const ctx = jest.requireActual('../lib/analyticsContext') as Ctx;

    beforeEach(() => {
        __resetAnalyticsHealthForTests();
        resetPolicyViolations();
    });

    it('keeps $set_once.activated_at, $active_feature_flags and clean props; drops forbidden and nested props', () => {
        const setOnce = { activated_at: '2026-10-12T10:00:00.000Z', activation_action: 'transaction_logged' };
        const event = {
            event: 'activated',
            properties: {
                first_action: 'transaction_logged',
                $set_once: setOnce,
                $active_feature_flags: ['flag-a'],
                $session_id: 's1',
                merchant: 'Tesco',
                amount: 12.5,
                contact_email: 'a@b.c',
                nested: { a: 1 },
                list: ['a', 'b'],
                badList: [{ x: 1 }],
            },
            $set_once: setOnce,
            timestamp: new Date(),
        };
        const out = ctx.policyBackstop(event);
        expect(out?.properties).toEqual({
            first_action: 'transaction_logged',
            $set_once: setOnce,
            $active_feature_flags: ['flag-a'],
            $session_id: 's1',
            list: ['a', 'b'],
        });
        expect(out?.$set_once).toBe(setOnce);
        expect(getPolicyViolations().map((v) => v.key).sort()).toEqual(['amount', 'badList', 'contact_email', 'merchant', 'nested']);
    });

    it('returns the same event when nothing needs dropping; `$` events pass untouched', () => {
        const clean = { event: 'pot_created', properties: { count: 1 } };
        expect(ctx.policyBackstop(clean)).toBe(clean);
        const identify = { event: '$identify', properties: { $set: { email: 'x@y.z' }, merchant: 'x' } };
        expect(ctx.policyBackstop(identify)).toBe(identify);
        expect(ctx.policyBackstop(null)).toBeNull();
    });

    it('keeps a reviewed legacy exemption', () => {
        const event = { event: 'credit_health_resource_tapped', properties: { name: 'StepChange' } };
        expect(ctx.policyBackstop(event)).toBe(event);
    });

    it('fails CLOSED when its own work throws: the event is dropped and counted', () => {
        const hostile = {
            event: 'pot_created',
            get properties(): Record<string, unknown> {
                throw new Error('boom');
            },
        };
        expect(ctx.policyBackstop(hostile as never)).toBeNull();
        expect(getAnalyticsHealthCounters().policyFailures).toBe(1);

        const proxyProps = new Proxy({}, { ownKeys() { throw new Error('keys'); } });
        expect(ctx.policyBackstop({ event: 'pot_created', properties: proxyProps })).toBeNull();
        expect(getAnalyticsHealthCounters().policyFailures).toBe(2);
    });
});

describe('autocaptureBackpressure', () => {
    const ctx = jest.requireActual('../lib/analyticsContext') as Ctx;
    const clientWithQueue = (n: number) => ({ getPersistedProperty: () => new Array(n).fill({ message: {} }) });

    beforeEach(() => {
        __resetAnalyticsHealthForTests();
    });

    afterAll(() => ctx.bindClient(null));

    it('sheds $autocapture only once the queue holds 600 events', () => {
        const tap = { event: '$autocapture', properties: {} };
        ctx.bindClient(clientWithQueue(599));
        expect(ctx.autocaptureBackpressure(tap)).toBe(tap);
        ctx.bindClient(clientWithQueue(600));
        expect(ctx.autocaptureBackpressure(tap)).toBeNull();
        expect(getAnalyticsHealthCounters().shed).toBe(1);
    });

    it('never sheds anything else, even with a full queue (which counts an overflow)', () => {
        ctx.bindClient(clientWithQueue(1000));
        const custom = { event: 'transaction_logged', properties: {} };
        const screen = { event: '$screen', properties: {} };
        expect(ctx.autocaptureBackpressure(custom)).toBe(custom);
        expect(ctx.autocaptureBackpressure(screen)).toBe(screen);
        expect(getAnalyticsHealthCounters()).toMatchObject({ shed: 0, overflow: 2 });
    });

    it('a shed $autocapture is never enqueued, so it is not also an overflow', () => {
        ctx.bindClient(clientWithQueue(1000));
        expect(ctx.autocaptureBackpressure({ event: '$autocapture', properties: {} })).toBeNull();
        expect(getAnalyticsHealthCounters()).toMatchObject({ shed: 1, overflow: 0 });
    });

    it('is a no-op without a readable queue', () => {
        const tap = { event: '$autocapture', properties: {} };
        ctx.bindClient(null);
        expect(ctx.autocaptureBackpressure(tap)).toBe(tap);
        ctx.bindClient({ getPersistedProperty: () => { throw new Error('x'); } });
        expect(ctx.autocaptureBackpressure(tap)).toBe(tap);
        ctx.bindClient({ getPersistedProperty: () => 'not a queue' });
        expect(ctx.autocaptureBackpressure(tap)).toBe(tap);
    });
});

describe('BEFORE_SEND order', () => {
    const ctx = jest.requireActual('../lib/analyticsContext') as Ctx;
    const { scrubLifecycleUrls } = jest.requireActual('../lib/posthogAutocapture') as typeof import('../lib/posthogAutocapture');

    it('is scrub, backpressure, backstop, local time', () => {
        expect(ctx.BEFORE_SEND).toEqual([
            scrubLifecycleUrls,
            ctx.autocaptureBackpressure,
            ctx.policyBackstop,
            ctx.withOccurrenceContext,
        ]);
    });
});

describe('identity reset cause', () => {
    const ctx = jest.requireActual('../lib/analyticsContext') as Ctx;

    afterEach(() => jest.useRealTimers());

    it('returns a fresh note once, then the default', () => {
        ctx.noteIdentityResetCause('user_sign_out');
        expect(ctx.takeIdentityResetCause()).toBe('user_sign_out');
        expect(ctx.takeIdentityResetCause()).toBe('server_or_expired');
    });

    it('a note older than 60 s is stale', () => {
        jest.useFakeTimers({ now: new Date('2026-10-12T10:00:00Z') });
        ctx.noteIdentityResetCause('account_deleted');
        jest.setSystemTime(new Date('2026-10-12T10:01:01Z'));
        expect(ctx.takeIdentityResetCause()).toBe('server_or_expired');
    });
});

describe('the real SDK runs an `activated` capture through before_send', () => {
    it('keeps $set_once.activated_at, drops a forbidden prop, adds local time and the app context', async () => {
        const fetchSpy = jest.fn(() => new Promise(() => {}));
        const realFetch = global.fetch;
        (global as { fetch: unknown }).fetch = fetchSpy;
        try {
            const PostHog = (jest.requireActual('posthog-react-native') as { default: new (key: string, opts: object) => {
                capture: (e: string, p: object) => void;
                getPersistedProperty: (k: string) => unknown;
                ready: () => Promise<void>;
                shutdown?: () => Promise<void>;
            } }).default;
            const ctx = jest.requireActual('../lib/analyticsContext') as Ctx;
            const client = new PostHog('phc_test', {
                host: 'https://eu.i.posthog.com',
                persistence: 'memory',
                flushAt: 1000,
                flushInterval: 0,
                preloadFeatureFlags: false,
                captureAppLifecycleEvents: false,
                customAppProperties: ctx.buildAppProperties,
                before_send: ctx.BEFORE_SEND,
            });
            await client.ready();
            client.capture('activated', {
                first_action: 'transaction_logged',
                merchant: 'Tesco',
                $set_once: { activated_at: '2026-10-12T10:00:00.000Z', activation_action: 'transaction_logged' },
            });
            await new Promise((r) => setImmediate(r));
            const queue = client.getPersistedProperty('queue') as { message: { event: string; properties: Record<string, unknown> } }[];
            const message = queue.map((q) => q.message).find((m) => m.event === 'activated');
            expect(message).toBeDefined();
            const props = message!.properties;
            expect(props.$set_once).toEqual({ activated_at: '2026-10-12T10:00:00.000Z', activation_action: 'transaction_logged' });
            expect(props.first_action).toBe('transaction_logged');
            expect(props).not.toHaveProperty('merchant');
            expect(props).toHaveProperty('local_hour');
            expect(props).toHaveProperty('local_dow');
            expect(props).toHaveProperty('utc_offset_min');
            expect(props.analytics_schema).toBe(ANALYTICS_SCHEMA);
            expect(props).toHaveProperty('app_environment');
        } finally {
            (global as { fetch: unknown }).fetch = realFetch;
        }
    });
});

describe('delivery health (startAnalyticsHealth)', () => {
    type ErrorHandler = (err: unknown) => void;
    type AppStateHandler = (next: string) => void;

    /** A PostHog SDK error as @posthog/core emits it (an HTTP error keeps the Response). */
    const httpError = (url: string) =>
        Object.assign(new Error('HTTP error while fetching PostHog: status=500'), {
            name: 'PostHogFetchHttpError',
            response: { url, status: 500 },
        });
    const networkError = () => Object.assign(new Error('Network error while fetching PostHog'), { name: 'PostHogFetchNetworkError' });

    /** Start health on a test client; returns its 'error' handler and the AppState listener it added. */
    function start(queueLength = 0): { fireError: ErrorHandler; appState: AppStateHandler } {
        let fireError: ErrorHandler = () => {};
        const before = jest.mocked(AppState.addEventListener).mock.calls.length;
        startAnalyticsHealth({
            on: (event: string, cb: (...args: unknown[]) => void) => {
                if (event === 'error') fireError = cb as ErrorHandler;
                return () => {};
            },
            getPersistedProperty: () => new Array(queueLength).fill({ message: {} }),
        });
        const added = jest.mocked(AppState.addEventListener).mock.calls.slice(before);
        expect(added).toHaveLength(1);
        return { fireError, appState: added[0][1] as unknown as AppStateHandler };
    }

    /** Every analytics_delivery_issue sent, as props without the registry stamp. */
    function issues(): Record<string, unknown>[] {
        return mockCapture.mock.calls
            .filter(([event]) => event === 'analytics_delivery_issue')
            .map(([, props]) => {
                const { feature: _f, feature_area: _a, policy_edits: _p, ...rest } = props as Record<string, unknown>;
                return rest;
            });
    }

    beforeEach(() => {
        __resetAnalyticsHealthForTests();
        resetPolicyViolations();
        mockCapture.mockClear();
    });

    afterAll(() => __resetAnalyticsHealthForTests());

    it('a failed event batch is a drop: exactly one valid analytics_delivery_issue, on the first background only', () => {
        const { fireError, appState } = start(3);
        fireError(httpError('https://eu.i.posthog.com/batch/'));
        expect(getAnalyticsHealthCounters()).toMatchObject({ httpDrops: 1, networkErrors: 0 });

        appState('active'); // not a background: nothing yet
        expect(issues()).toEqual([]);
        appState('background');
        appState('background');
        fireError(httpError('https://eu.i.posthog.com/batch/'));
        appState('background');

        expect(issues()).toEqual([{
            http_drops_band: '1',
            overflow_band: '0',
            shed_band: '0',
            network_errors_band: '0',
            policy_failures_band: '0',
            queue_band: '2-5',
        }]);
        const [sent] = issues();
        expect(validateCanonical('analytics_delivery_issue', sent).edits).toBe(0);
        expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_'))).toEqual([]);
    });

    it('flags, remote config and surveys failures lose no event: no drop, no report', () => {
        const { fireError, appState } = start();
        fireError(httpError('https://eu.i.posthog.com/flags/?v=2&config=true'));
        fireError(httpError('https://eu-assets.i.posthog.com/array/phc_x/config'));
        fireError(httpError('https://eu.i.posthog.com/api/surveys/?token=phc_x'));
        fireError(new Error('Surveys API could not be loaded: 500'));
        fireError(new SyntaxError('JSON Parse error'));
        fireError(undefined);
        appState('background');
        expect(getAnalyticsHealthCounters()).toMatchObject({ httpDrops: 0, networkErrors: 0 });
        expect(issues()).toEqual([]);
    });

    it('network errors alone are counted but never reported (the SDK keeps the batch)', () => {
        const { fireError, appState } = start();
        fireError(networkError());
        fireError(networkError());
        appState('background');
        expect(getAnalyticsHealthCounters()).toMatchObject({ httpDrops: 0, networkErrors: 2 });
        expect(issues()).toEqual([]);
    });

    it('a shed $autocapture alone is a loss, reported with the network errors seen so far', () => {
        const { fireError, appState } = start();
        fireError(networkError());
        const ctx = jest.requireActual('../lib/analyticsContext') as Ctx;
        ctx.bindClient({ getPersistedProperty: () => new Array(700).fill({ message: {} }) });
        try {
            expect(ctx.autocaptureBackpressure({ event: '$autocapture', properties: {} })).toBeNull();
        } finally {
            ctx.bindClient(null);
        }
        appState('background');
        expect(issues()).toEqual([expect.objectContaining({ shed_band: '1', network_errors_band: '1', http_drops_band: '0', overflow_band: '0' })]);
    });

    it('starts once per process', () => {
        start();
        const before = jest.mocked(AppState.addEventListener).mock.calls.length;
        startAnalyticsHealth({ on: () => () => {} });
        expect(jest.mocked(AppState.addEventListener).mock.calls.length).toBe(before);
    });
});

describe('NetworkContext feeds the `net` context (lib/analyticsBus)', () => {
    const ONLINE = { isConnected: true, isInternetReachable: true };
    const OFFLINE = { isConnected: false, isInternetReachable: false };
    const UNANSWERED = { isConnected: null, isInternetReachable: null };
    const realFetch = global.fetch;

    const net = (state: Record<string, unknown>) =>
        act(() => {
            for (const listener of mockNetListeners) listener(state);
        });

    function mount(): AppStateHandler {
        const before = jest.mocked(AppState.addEventListener).mock.calls.length;
        render(React.createElement(NetworkProvider, null, React.createElement(Text, null, 'app')));
        const added = jest.mocked(AppState.addEventListener).mock.calls.slice(before);
        return added[added.length - 1][1] as unknown as AppStateHandler;
    }
    type AppStateHandler = (next: string) => void;

    beforeEach(() => {
        __resetAnalyticsBusForTests();
        mockNetListeners.length = 0;
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
        (global as { fetch: unknown }).fetch = realFetch;
    });

    it('is unknown until NetInfo answers; a null/null probe stays unknown', () => {
        mount();
        expect(getNetworkState()).toBe('unknown');
        net(UNANSWERED);
        expect(getNetworkState()).toBe('unknown');
        net(ONLINE);
        expect(getNetworkState()).toBe('online');
    });

    it('offline at launch is unknown through the 3.5 s debounce, then offline', () => {
        mount();
        net(OFFLINE);
        expect(getNetworkState()).toBe('unknown');
        act(() => { jest.advanceTimersByTime(3499); });
        expect(getNetworkState()).toBe('unknown');
        act(() => { jest.advanceTimersByTime(1); });
        expect(getNetworkState()).toBe('offline');
    });

    it('a settled offline stays offline through repeat offline signals; online is immediate', () => {
        mount();
        net(ONLINE);
        net(OFFLINE);
        expect(getNetworkState()).toBe('unknown'); // a blip until the debounce confirms it
        act(() => { jest.advanceTimersByTime(3500); });
        expect(getNetworkState()).toBe('offline');
        net(OFFLINE);
        expect(getNetworkState()).toBe('offline');
        net(ONLINE);
        expect(getNetworkState()).toBe('online');
    });

    it('resume grace: a suppressed offline blip is unknown; a successful probe is online', async () => {
        const fetchMock = jest.fn()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValue({ ok: false, status: 401 });
        (global as { fetch: unknown }).fetch = fetchMock;
        const appState = mount();
        net(ONLINE);

        await act(async () => { appState('active'); });
        net(OFFLINE);
        expect(getNetworkState()).toBe('unknown');

        await act(async () => { jest.advanceTimersByTime(1000); });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(getNetworkState()).toBe('online');
    });
});
