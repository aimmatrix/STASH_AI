/* eslint-disable import/first, @typescript-eslint/no-require-imports */
/**
 * components/stashBot/WidgetBotArtist.tsx: photographs the user's own Stash Bot for the Home Screen
 * widget. Only when the pictures are missing or out of date, only for a Pro viewer with a living bot
 * on a build that has the 3D module, a moment after the dashboard settles; the frames go to
 * lib/widgetBotArt.ts and the hidden scene goes away. A failing phone is not asked again this launch.
 */
import React from 'react';
import { InteractionManager } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';
import { WIDGET_ART_SIZE, widgetArtKey } from '../lib/widgetBotArt';
import { STASH_SCENE_SOURCE_HASH } from '../lib/stashPet/sceneHtml.generated';

let mockPro = { viewerIsPro: true, proStatusLoading: false };
const mock3D = { current: true };
const mockHandle = { widget: jest.fn(), widgetArt: jest.fn() };
const mockScenes: { onEvent: (e: object) => void; look: unknown; status: unknown; sound: boolean }[] = [];
const mockUpToDate = { current: false };
const mockWrite = jest.fn((_key: string, _frames: Record<string, string>) => true);

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
    useIsFocused: () => true,
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
jest.mock('../components/stashPet/StashScene', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        canShowStash3D: () => mock3D.current,
        StashScene: React.forwardRef((props: any, ref: any) => {
            React.useImperativeHandle(ref, () => mockHandle);
            mockScenes.push(props);
            return <View testID="hidden-scene" />;
        }),
    };
});
jest.mock('../lib/widgetBotArt', () => ({
    ...jest.requireActual('../lib/widgetBotArt'),
    widgetArtUpToDate: () => mockUpToDate.current,
    writeWidgetArt: (key: string, frames: Record<string, string>) => mockWrite(key, frames),
}));

import { WidgetBotArtist } from '../components/stashBot/WidgetBotArtist';
import { PET_CACHE_KEY } from '../lib/stashBot/nudgeSources';

const LOOK = { ...DEFAULT_LOOK, colour: 'lilac', face: 'heart', wear: { hat: 'beanie' } };
const setPet = (patch: Record<string, unknown> = {}) => AsyncStorage.setItem(PET_CACHE_KEY + 'u1', JSON.stringify({
    balance: 0, lifetime: 1200, stage: 'teen', look: LOOK, dead: false, daysSinceLog: 0, life: 'ok', owned: [],
    loggedToday: true, goalToday: false, reboots: 0, habits: null, earned: 0, events: [], ...patch,
}));
const settle = async (ms = 3000) => { await act(async () => { jest.advanceTimersByTime(ms); }); await act(async () => { await Promise.resolve(); }); };
const KEY = widgetArtKey(LOOK, 'teen', STASH_SCENE_SOURCE_HASH);

beforeEach(async () => {
    jest.useFakeTimers();
    jest.spyOn(InteractionManager, 'runAfterInteractions').mockImplementation(((cb: () => void) => { cb(); return { then: () => {}, done: () => {}, cancel: () => {} }; }) as never);
    await AsyncStorage.clear();
    mockPro = { viewerIsPro: true, proStatusLoading: false };
    mock3D.current = true;
    mockUpToDate.current = false;
    mockScenes.length = 0;
    mockWrite.mockClear();
    mockWrite.mockReturnValue(true);
    mockHandle.widget.mockClear();
    mockHandle.widgetArt.mockClear();
    await setPet();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

// The photographer is hidden from accessibility on purpose.
const hiddenScene = () => screen.queryByTestId('hidden-scene', { includeHiddenElements: true });
const lastScene = () => mockScenes[mockScenes.length - 1];

describe('WidgetBotArtist', () => {
    it('does nothing until the dashboard has settled, then photographs a bot whose pictures are missing', async () => {
        render(<WidgetBotArtist />);
        await settle(1000);
        expect(hiddenScene()).toBeNull();
        await settle(2000);
        expect(hiddenScene()).toBeTruthy();
        // The user's own look and stage, silent, in its own scene.
        expect(lastScene().look).toEqual(LOOK);
        expect(lastScene().status).toMatchObject({ stage: 'teen', life: 'ok' });
        expect(lastScene().sound).toBe(false);
    });

    it('asks for the pictures when the scene is ready, stores what it gets, and goes away', async () => {
        render(<WidgetBotArtist />);
        await settle();
        act(() => lastScene().onEvent({ type: 'ready' }));
        expect(mockHandle.widget).toHaveBeenCalledWith(true);
        expect(mockHandle.widgetArt).toHaveBeenCalledWith(KEY, WIDGET_ART_SIZE);
        act(() => {
            lastScene().onEvent({ type: 'widgetArtFrame', key: KEY, pose: 'idle', png: 'data:image/png;base64,IDLE' });
            lastScene().onEvent({ type: 'widgetArtFrame', key: KEY, pose: 'wave', png: 'data:image/png;base64,WAVE' });
            lastScene().onEvent({ type: 'widgetArtFrame', key: 'someone-elses', pose: 'happy', png: 'data:image/png;base64,NOPE' });
            lastScene().onEvent({ type: 'widgetArtDone', key: KEY, poses: ['idle', 'wave'] });
        });
        expect(mockWrite).toHaveBeenCalledTimes(1);
        expect(mockWrite).toHaveBeenCalledWith(KEY, { idle: 'data:image/png;base64,IDLE', wave: 'data:image/png;base64,WAVE' });
        expect(hiddenScene()).toBeNull();
    });

    it('takes nothing when the pictures are already current', async () => {
        mockUpToDate.current = true;
        render(<WidgetBotArtist />);
        await settle();
        expect(hiddenScene()).toBeNull();
    });

    it.each([
        ['not Pro', () => { mockPro = { viewerIsPro: false, proStatusLoading: false }; }],
        ['Pro status still loading', () => { mockPro = { viewerIsPro: false, proStatusLoading: true }; }],
        ['a build without the 3D module', () => { mock3D.current = false; }],
    ])('does nothing for %s', async (_name, arrange) => {
        arrange();
        render(<WidgetBotArtist />);
        await settle();
        expect(hiddenScene()).toBeNull();
    });

    it('does nothing with no bot, or a dead one', async () => {
        await AsyncStorage.clear();
        const { unmount } = render(<WidgetBotArtist />);
        await settle();
        expect(hiddenScene()).toBeNull();
        unmount();
        await setPet({ dead: true, life: 'dead' });
        render(<WidgetBotArtist />);
        await settle();
        expect(hiddenScene()).toBeNull();
    });

    it('gives up after a while without writing anything, and is not asked again for that look', async () => {
        const { unmount } = render(<WidgetBotArtist />);
        await settle();
        expect(hiddenScene()).toBeTruthy();
        await settle(31_000);
        expect(mockWrite).not.toHaveBeenCalled();
        expect(hiddenScene()).toBeNull();
        await settle(10_000);
        expect(hiddenScene()).toBeNull(); // same mount: not retried
        unmount();
    });

    it('a scene that cannot draw (no WebGL) ends the attempt quietly', async () => {
        render(<WidgetBotArtist />);
        await settle();
        act(() => lastScene().onEvent({ type: 'error', reason: 'no_webgl' }));
        expect(mockWrite).not.toHaveBeenCalled();
        expect(hiddenScene()).toBeNull();
    });

    it('a failed write is not retried either', async () => {
        mockWrite.mockReturnValue(false);
        render(<WidgetBotArtist />);
        await settle();
        act(() => {
            lastScene().onEvent({ type: 'widgetArtFrame', key: KEY, pose: 'idle', png: 'data:image/png;base64,IDLE' });
            lastScene().onEvent({ type: 'widgetArtDone', key: KEY, poses: ['idle'] });
        });
        expect(mockWrite).toHaveBeenCalledTimes(1);
        await settle(10_000);
        expect(hiddenScene()).toBeNull();
    });
});
