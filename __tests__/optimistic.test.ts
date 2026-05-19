/**
 * __tests__/optimistic.test.ts
 *
 * Coverage for optimisticMutate (lib/optimistic.ts):
 *   - Success path: caches stay patched, returns { ok: true, result }
 *   - Failure path: caches restored, returns { ok: false, error }
 *   - Multi-cache patching is atomic on rollback
 *   - Custom onError fires instead of default Alert
 */

const mockAsyncStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn((k: string) => Promise.resolve(mockAsyncStore[k] ?? null)),
        setItem: jest.fn((k: string, v: string) => {
            mockAsyncStore[k] = v;
            return Promise.resolve();
        }),
        removeItem: jest.fn((k: string) => {
            delete mockAsyncStore[k];
            return Promise.resolve();
        }),
        getAllKeys: jest.fn(() => Promise.resolve(Object.keys(mockAsyncStore))),
        multiRemove: jest.fn((keys: string[]) => {
            for (const k of keys) delete mockAsyncStore[k];
            return Promise.resolve();
        }),
        clear: jest.fn(() => {
            for (const k of Object.keys(mockAsyncStore)) delete mockAsyncStore[k];
            return Promise.resolve();
        }),
    },
}));

import { Alert } from 'react-native';
const mockAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

import { optimisticMutate } from '../lib/optimistic';
import {
    setCache,
    getCache,
    __resetMemoryCacheForTests,
} from '../lib/cache/persistentCache';

const TTL = 60 * 1000;

describe('optimisticMutate', () => {
    beforeEach(() => {
        __resetMemoryCacheForTests();
        for (const k of Object.keys(mockAsyncStore)) delete mockAsyncStore[k];
        mockAlert.mockClear();
    });

    it('on success: keeps patches, returns ok with result', async () => {
        setCache('cashflow', { spend: 100 });
        const out = await optimisticMutate({
            patches: [
                {
                    key: 'cashflow',
                    patch: (cur: { spend: number } | null) => ({ spend: (cur?.spend ?? 0) + 50 }),
                },
            ],
            serverCall: async () => 'server-id',
        });
        expect(out).toEqual({ ok: true, result: 'server-id' });
        expect(getCache<{ spend: number }>('cashflow', TTL)?.data).toEqual({ spend: 150 });
        expect(mockAlert).not.toHaveBeenCalled();
    });

    it('on failure: rolls back caches and triggers default Alert', async () => {
        setCache('cashflow', { spend: 100 });
        const out = await optimisticMutate({
            patches: [
                {
                    key: 'cashflow',
                    patch: (cur: { spend: number } | null) => ({ spend: (cur?.spend ?? 0) + 50 }),
                },
            ],
            serverCall: async () => {
                throw new Error('boom');
            },
        });
        expect(out.ok).toBe(false);
        expect(getCache<{ spend: number }>('cashflow', TTL)?.data).toEqual({ spend: 100 });
        expect(mockAlert).toHaveBeenCalledTimes(1);
    });

    it('multi-key rollback is atomic — all caches restored on failure', async () => {
        setCache('cashflow', { spend: 100 });
        setCache('debts', { owed: 500 });
        await optimisticMutate({
            patches: [
                {
                    key: 'cashflow',
                    patch: (cur: { spend: number } | null) => ({ spend: (cur?.spend ?? 0) + 50 }),
                },
                {
                    key: 'debts',
                    patch: (cur: { owed: number } | null) => ({ owed: (cur?.owed ?? 0) - 100 }),
                },
            ],
            serverCall: async () => {
                throw new Error('fail');
            },
        });
        expect(getCache<{ spend: number }>('cashflow', TTL)?.data).toEqual({ spend: 100 });
        expect(getCache<{ owed: number }>('debts', TTL)?.data).toEqual({ owed: 500 });
    });

    it('calls custom onError instead of default Alert', async () => {
        const onError = jest.fn();
        await optimisticMutate({
            patches: [{ key: 'k', patch: () => 'v' }],
            serverCall: async () => {
                throw new Error('nope');
            },
            onError,
        });
        expect(onError).toHaveBeenCalledTimes(1);
        expect(mockAlert).not.toHaveBeenCalled();
    });

    it('patches against empty cache: patch receives null', async () => {
        let received: unknown;
        await optimisticMutate({
            patches: [
                {
                    key: 'fresh',
                    patch: (cur) => {
                        received = cur;
                        return 'new-value';
                    },
                },
            ],
            serverCall: async () => 'ok',
        });
        expect(received).toBeNull();
        expect(getCache<string>('fresh', TTL)?.data).toBe('new-value');
    });
});
