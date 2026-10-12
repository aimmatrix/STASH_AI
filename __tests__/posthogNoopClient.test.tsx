/**
 * __tests__/posthogNoopClient.test.tsx
 *
 * lib/posthog.ts falls back to a no-op client when `new PostHog()` throws (the
 * iPad launch crash, build 1.0.0(1)). The old fallback lacked `debug` and
 * `autocapture`, both of which PostHogProvider calls (an effect on mount, and
 * every touch end), so the fallback itself became a TypeError inside the root
 * ErrorBoundary. Every other suite mocks lib/posthog, so this path never ran.
 *
 * Pinned here, with the REAL PostHogProvider and a constructor that throws:
 *   - the module still exports a client;
 *   - mounting the provider and a touch end do not throw;
 *   - every `posthog.<member>(` the app calls exists, with the right shapes;
 *   - `then` is undefined (never mistaken for a promise).
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { POSTHOG_AUTOCAPTURE_OPTIONS } from '../lib/posthogAutocapture';

// expo-constants pulls in expo-modules-core, which cannot load in a fresh
// (isolated) jest registry; lib/posthog only reads the token and host from it.
jest.mock('expo-constants', () => ({
    __esModule: true,
    default: { expoConfig: { extra: { posthogProjectToken: 'phc_test', posthogHost: 'https://eu.i.posthog.com' } } },
}));

type AnyClient = Record<string, unknown> & { [k: string]: unknown };

const ROOT = path.join(__dirname, '..');

/** lib/posthog loaded in isolation with a PostHog constructor that throws. */
function loadNoopClient(): { client: AnyClient } {
    let client: AnyClient | undefined;
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.isolateModules(() => {
        jest.doMock('posthog-react-native', () => {
            const actual = jest.requireActual('posthog-react-native');
            return {
                ...actual,
                __esModule: true,
                default: function ThrowingPostHog() {
                    throw new Error('native init failed');
                },
            };
        });
        client = (require('../lib/posthog') as { posthog: AnyClient }).posthog;
    });
    error.mockRestore();
    jest.dontMock('posthog-react-native');
    return { client: client! };
}

/** The real provider, from the same registry (and React) as the renderer. */
function realProvider(): React.ComponentType<Record<string, unknown>> {
    return (jest.requireActual('posthog-react-native') as { PostHogProvider: React.ComponentType<Record<string, unknown>> })
        .PostHogProvider;
}

/** Every `posthog.<member>(` called in app code. */
function membersCalledInSource(): string[] {
    const names = new Set<string>();
    const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
                walk(full);
            } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name)) {
                const src = fs.readFileSync(full, 'utf8');
                for (const m of src.matchAll(/\bposthog\.([a-zA-Z]+)\(/g)) names.add(m[1]);
            }
        }
    };
    for (const d of ['lib', 'app', 'components', 'hooks', 'context']) walk(path.join(ROOT, d));
    return [...names].sort();
}

describe('the no-op PostHog client', () => {
    it('is what lib/posthog exports when the constructor throws', () => {
        const { client } = loadNoopClient();
        expect(client).toBeTruthy();
        expect(typeof client.capture).toBe('function');
    });

    it('survives the real PostHogProvider: mount (debug effect) and a touch end (autocapture)', () => {
        const { client } = loadNoopClient();
        const Provider = realProvider();
        expect(() =>
            render(
                <Provider client={client} autocapture={POSTHOG_AUTOCAPTURE_OPTIONS}>
                    <Text testID="child">hello</Text>
                </Provider>,
            ),
        ).not.toThrow();
        expect(screen.getByTestId('child')).toBeTruthy();

        const root = screen.UNSAFE_getByProps({ 'ph-label': 'PostHogProvider' });
        const onTouchEnd = root.props.onTouchEndCapture as (e: unknown) => void;
        expect(typeof onTouchEnd).toBe('function');
        const target = {
            memoizedProps: { 'ph-label': 'home.add-expense' },
            elementType: { displayName: 'Pressable' },
            return: null,
        };
        expect(() => onTouchEnd({ _targetInst: target, nativeEvent: { pageX: 3, pageY: 4 } })).not.toThrow();
    });

    it('(control) the old fallback, without debug(), does crash the provider', () => {
        const oldNoop = { capture: () => {}, identify: () => {}, screen: () => {}, reset: () => {} };
        const error = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            const Provider = realProvider();
            expect(() => render(<Provider client={oldNoop} autocapture={POSTHOG_AUTOCAPTURE_OPTIONS}><Text>x</Text></Provider>))
                .toThrow(/debug/);
        } finally {
            error.mockRestore();
        }
    });

    it('has every member the app calls, plus the ones the platform code reads', () => {
        const { client } = loadNoopClient();
        const called = membersCalledInSource();
        // Sanity: the scan does find the app's calls.
        expect(called).toEqual(expect.arrayContaining(['capture', 'identify', 'reset', 'screen']));
        const expected = [
            ...called,
            'debug',
            'autocapture',
            'getDistinctId',
            'ready',
            'on',
            'getPersistedProperty',
            'register',
            'setPersonProperties',
            'flush',
            'shutdown',
        ];
        for (const name of expected) {
            expect({ name, type: typeof client[name] }).toEqual({ name, type: 'function' });
        }
    });

    it('answers with the right shapes', async () => {
        const { client } = loadNoopClient();
        const call = (name: string, ...args: unknown[]) => (client[name] as (...a: unknown[]) => unknown)(...args);
        expect(call('capture', 'x', {})).toBeUndefined();
        expect(call('getDistinctId')).toBe('');
        expect(call('getSessionId')).toBe('');
        expect(call('getPersistedProperty', 'queue')).toBeUndefined();
        expect(call('getFeatureFlag', 'f')).toBeUndefined();
        expect(call('isFeatureEnabled', 'f')).toBe(false);
        await expect(call('flush')).resolves.toBeUndefined();
        await expect(call('shutdown')).resolves.toBeUndefined();
        await expect(call('ready')).resolves.toBeUndefined();
        const unsubscribe = call('on', 'error', () => {});
        expect(typeof unsubscribe).toBe('function');
        expect(client.optedOut).toBe(true);
        // An unknown member is a harmless function, never undefined.
        expect(typeof client.someFutureSdkMethod).toBe('function');
        expect(call('someFutureSdkMethod')).toBeUndefined();
    });

    it('is not a thenable', async () => {
        const { client } = loadNoopClient();
        expect(client.then).toBeUndefined();
        await expect(Promise.resolve(client)).resolves.toBe(client);
    });
});
