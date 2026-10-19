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

import { LIFE_KEY, lifeSeed, useStashBotLife } from '../hooks/useStashBotLife';
import { createRng } from '../lib/stashBot/life/random';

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

    // Leaving the Stash screen unmounts it, and the 3D scene takes a moment to load on the way
    // back. That loading moment is not time away: what counts is how long since he was last seen.
    const reopen = async (afterMs: number) => {
        const first = renderHook(() => useStashBotLife(opts));
        await flush();
        await act(async () => { jest.advanceTimersByTime(5000); });
        first.unmount();
        await flush();
        await act(async () => { jest.advanceTimersByTime(afterMs); });
        sent.length = 0;
        let ready = false;
        const again = renderHook(() => useStashBotLife({ ...opts, sceneReady: ready }));
        await flush();
        await act(async () => { jest.advanceTimersByTime(1500); }); // the scene loading
        ready = true;
        again.rerender({});
        await flush();
        again.unmount();
        return sent.find((c): c is Extract<LifeCommand, { type: 'do' }> => c.type === 'do' && c.behaviour === 'greet');
    };

    it('greets again when the screen is reopened after a few hours, though the scene took a moment to load', async () => {
        const greet = await reopen(4 * 3600_000);
        expect(greet?.params).toMatchObject({ style: 'wave', first: false });
    });

    it('only glances when the screen is reopened within a minute', async () => {
        expect(await reopen(40_000)).toBeUndefined();
        expect(sent.find((c) => c.type === 'attend')).toBeTruthy();
    });

    it('plays out differently each time the screen is opened, not the same way all day', () => {
        const morning = Date.parse('2026-10-19T09:00:00Z');
        const draws = (seed: number) => { const r = createRng(seed); return [r.next(), r.next(), r.next()]; };
        expect(draws(lifeSeed('alice', morning + 60_000))).not.toEqual(draws(lifeSeed('alice', morning)));
        expect(lifeSeed('alice', morning)).not.toBe(lifeSeed('bob', morning));
        expect(lifeSeed('alice', morning)).toBe(lifeSeed('alice', morning + 400)); // one opening, one seed
    });

    // The Chat less switch is controlled by what he remembers. If that only caught up after the save
    // delay, the switch snapped back under the finger and looked broken.
    it('shows Chat less at once, even while the scene is not on screen', async () => {
        mockFocused = false;
        const { result, unmount } = renderHook(() => useStashBotLife(opts));
        await flush();
        act(() => { result.current.setLessChat(true); });
        expect(result.current.lessChat).toBe(true);
        act(() => { result.current.setLessChat(false); });
        expect(result.current.lessChat).toBe(false);
        unmount();
    });

    // The app is often closed from the background, so the screen never unmounts: when he went out of
    // view must already be saved, or the next opening measures the time away from an old save.
    it('saves when he was last seen as soon as he goes out of view', async () => {
        const { rerender, unmount } = renderHook(() => useStashBotLife(opts));
        await flush();
        await act(async () => { jest.advanceTimersByTime(30_000); });
        mockFocused = false;
        rerender({});
        await flush();
        const hiddenAt = Date.now();
        const saved = JSON.parse((await AsyncStorage.getItem(LIFE_KEY + 'alice'))!);
        expect(hiddenAt - saved.seenAt).toBeLessThan(1500);
        unmount();
    });
});
