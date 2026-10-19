/* eslint-disable import/first */
/**
 * hooks/useStashBotLife.ts: one director per account, awake only while the scene can be seen,
 * memory saved per account and never handed to another account.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import type { LifeCommand } from '../lib/stashBot/life/types';

let mockUserId: string | null = 'alice';
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUserId ? { id: mockUserId } : null }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));

import { LIFE_KEY, useStashBotLife } from '../hooks/useStashBotLife';

const sent: LifeCommand[] = [];
const scene = { current: { lifeCommand: (c: LifeCommand) => { sent.push(c); }, life: jest.fn() } as never };
const opts = { scene, enabled: true, sceneReady: true, stage: 'teen' as const, battery: 'ok' as const };
const flush = async () => { for (let i = 0; i < 4; i++) await act(async () => { for (let j = 0; j < 10; j++) await Promise.resolve(); }); };

beforeEach(async () => { sent.length = 0; mockUserId = 'alice'; mockFocused = true; await AsyncStorage.clear(); jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

describe('useStashBotLife', () => {
    it('greets on the first visit, then remembers this account after a restart', async () => {
        const { result, unmount } = renderHook(() => useStashBotLife(opts));
        await flush();
        expect(sent.find((c) => c.type === 'do')).toMatchObject({ behaviour: 'greet' });
        act(() => { result.current.setLessChat(true); });
        await act(async () => { jest.advanceTimersByTime(2000); });
        unmount();
        await flush();
        const saved = JSON.parse((await AsyncStorage.getItem(LIFE_KEY + 'alice'))!);
        expect(saved.memory.owner).toBe('alice');
        const again = renderHook(() => useStashBotLife(opts));
        await flush();
        expect(again.result.current.lessChat).toBe(true);
        again.unmount();
    });

    it('gives another account a brand-new bot and leaves the first one untouched', async () => {
        await AsyncStorage.setItem(LIFE_KEY + 'alice', JSON.stringify({ memory: { v: 1, owner: 'alice', prefs: [{ key: 'less_chat', value: true, provenance: 'explicit', confidence: 1, at: 1, expiresAt: null }] } }));
        mockUserId = 'bob';
        const { result, unmount } = renderHook(() => useStashBotLife(opts));
        await flush();
        expect(result.current.memory?.owner).toBe('bob');
        expect(result.current.lessChat).toBe(false);
        unmount();
        // a copy of alice's memory under bob's key is still alice's: refused
        await AsyncStorage.setItem(LIFE_KEY + 'bob', (await AsyncStorage.getItem(LIFE_KEY + 'alice'))!);
        const again = renderHook(() => useStashBotLife(opts));
        await flush();
        expect(again.result.current.lessChat).toBe(false);
        again.unmount();
    });

    it('does nothing while the screen is not in view, and passes the scene’s answers to the director', async () => {
        mockFocused = false;
        const { result, rerender, unmount } = renderHook(() => useStashBotLife(opts));
        await flush();
        await act(async () => { jest.advanceTimersByTime(5 * 60_000); });
        expect(sent.filter((c) => c.type === 'do')).toHaveLength(0);
        mockFocused = true;
        rerender({});
        await flush();
        const greet = sent.find((c): c is Extract<LifeCommand, { type: 'do' }> => c.type === 'do')!;
        expect(greet.behaviour).toBe('greet');
        expect(result.current.onSceneEvent({ type: 'did', ack: { id: greet.id, behaviour: 'greet', outcome: 'done' } })).toBe(true);
        expect(result.current.onSceneEvent({ type: 'tap', part: 'head' })).toBe(false); // the screen still handles taps too
        unmount();
    });
});
