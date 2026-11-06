// The first paint of a screen must be where it will stay: see lib/screenSeeds.ts,
// components/SettleCover.tsx and showStashBotEntry.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import { SettleCover } from '../components/SettleCover';
import { __resetMemoryCacheForTests } from '../lib/cache/persistentCache';
import { showStashBotEntry } from '../lib/stashBot/access';
import { peekCachedTile, primeCachedTiles, setCachedTile } from '../lib/tileCache';

describe('showStashBotEntry', () => {
    it('goes by the last known answer only while entitlement loads', () => {
        expect(showStashBotEntry({ isPro: false, proStatusLoading: true, proHint: true })).toBe(true);
        expect(showStashBotEntry({ isPro: false, proStatusLoading: true, proHint: false })).toBe(false);
        expect(showStashBotEntry({ isPro: false, proStatusLoading: true, proHint: null })).toBe(false);
        expect(showStashBotEntry({ isPro: false, proStatusLoading: false, proHint: true })).toBe(false);
        expect(showStashBotEntry({ isPro: true, proStatusLoading: false, proHint: false })).toBe(true);
    });
});

describe('peekCachedTile', () => {
    beforeEach(() => __resetMemoryCacheForTests());

    it('finds nothing until primed, then the saved value, for that user only', async () => {
        setCachedTile('t', 'user-a', { n: 1 });
        await new Promise((resolve) => setImmediate(resolve));
        // A cold start: on disk, not in memory. (The reset clears both, so put the disk back.)
        const keys = await AsyncStorage.getAllKeys();
        const disk = await AsyncStorage.multiGet(keys);
        __resetMemoryCacheForTests();
        await new Promise((resolve) => setImmediate(resolve));
        await AsyncStorage.multiSet(disk as [string, string][]);
        expect(peekCachedTile('t', 'user-a')).toBeNull();
        await primeCachedTiles(['t'], 'user-a');
        expect(peekCachedTile<{ n: number }>('t', 'user-a')?.data).toEqual({ n: 1 });
        expect(peekCachedTile('t', 'user-b')).toBeNull();
        expect(peekCachedTile('t', null)).toBeNull();
    });
});

describe('SettleCover', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());
    const cover = (ready: boolean) => <SettleCover ready={ready} top={100} color="#111827" maxWaitMs={1000} />;
    const finish = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

    it('stays while things are still landing and lifts once they stop', () => {
        const view = render(cover(false));
        finish(500);
        expect(view.queryByTestId('settle-cover', { includeHiddenElements: true })).toBeTruthy();
        view.rerender(cover(true));
        finish(600);
        expect(view.queryByTestId('settle-cover', { includeHiddenElements: true })).toBeNull();
    });

    it('does not come back when it mounts with nothing left to wait for', () => {
        const view = render(cover(true));
        expect(view.queryByTestId('settle-cover', { includeHiddenElements: true })).toBeNull();
    });

    it('never hides the screen for longer than the limit', () => {
        const view = render(cover(false));
        finish(1400);
        expect(view.queryByTestId('settle-cover', { includeHiddenElements: true })).toBeNull();
    });
});
