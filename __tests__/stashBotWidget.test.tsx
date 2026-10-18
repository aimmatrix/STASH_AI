/* eslint-disable import/first, @typescript-eslint/no-require-imports */
/**
 * components/stashBot/StashBotWidget.tsx: Stash Bot on the dashboard. It draws only
 * for a user who has a bot (the Stash screen's cache), wakes when seen, plays one
 * reaction per fresh entry and pauses the scene when it leaves. 3D only where the
 * build has react-native-webview, and only one scene on the dashboard; otherwise
 * (and for a dead bot) the flat bot with light Reanimated moves.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';

const mockPush = jest.fn();
const mock3D = { current: false };
const mockHandle = { fx: jest.fn(), focus: jest.fn(), requestFaceThumbs: jest.fn(), requestItemThumbs: jest.fn(), send: jest.fn() as jest.Mock | undefined };
const mockScenes: { onEvent: (e: object) => void }[] = [];
const mockViewport: { opts: any; enter: (fresh?: boolean) => void; leave: () => void } = { opts: null, enter: () => {}, leave: () => {} };

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
    useIsFocused: () => true,
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    const id = (v: unknown) => v;
    return {
        __esModule: true,
        default: { View },
        Easing: { out: id, quad: id, bounce: id },
        useReducedMotion: () => false,
        useSharedValue: (v: number) => ({ value: v }),
        useAnimatedStyle: (fn: () => object) => fn(),
        withSequence: (...a: unknown[]) => a[a.length - 1],
        withTiming: id,
    };
});
jest.mock('../components/stashPet/StashFlat', () => ({
    StashFlat: ({ status }: { status: { life: string } }) => {
        const { Text } = require('react-native');
        return <Text testID="flat-bot">{status.life === 'dead' ? 'gravestone' : 'bot'}</Text>;
    },
}));
jest.mock('../components/stashPet/StashScene', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        canShowStash3D: () => mock3D.current,
        StashScene: React.forwardRef((props: any, ref: any) => {
            React.useImperativeHandle(ref, () => mockHandle);
            mockScenes.push(props);
            return <View testID="webview-scene" />;
        }),
    };
});
const mockEveryCard: { enter: (fresh: boolean) => void }[] = [];
jest.mock('../hooks/useInViewport', () => ({
    useInViewport: (_ref: unknown, _source: unknown, opts: any) => {
        const React = require('react');
        const [inView, setInView] = React.useState(false);
        const enter = (fresh = true) => { setInView(true); opts.onEnter?.({ fresh }); };
        mockViewport.opts = opts;
        mockViewport.enter = enter;
        mockViewport.leave = () => { setInView(false); opts.onLeave?.(); };
        const self = React.useRef({ enter });
        self.current.enter = enter;
        React.useEffect(() => { mockEveryCard.push(self.current); }, []);
        return { inView, onLayout: () => {} };
    },
}));

import { StashBotWidget, pickStashBotNudge } from '../components/stashBot/StashBotWidget';

const pet = (over: Record<string, unknown> = {}) => JSON.stringify({ look: DEFAULT_LOOK, stage: 'kid', life: 'ok', dead: false, loggedToday: true, daysSinceLog: 0, habits: null, ...over });
const sent = () => mockHandle.send!.mock.calls.map(([m]) => m);
let log: jest.SpyInstance;
const flatPlayed = () => log.mock.calls.filter(([tag]) => tag === '[StashBotWidget] flat').map(([, json]) => JSON.parse(json).name);

async function mount(cached: string | null) {
    if (cached) await AsyncStorage.setItem('stash_pet_state_v1:u1', cached);
    const view = render(<StashBotWidget viewport={null} />);
    await act(async () => {});
    return view;
}

beforeEach(async () => {
    jest.useFakeTimers();
    await AsyncStorage.clear();
    mockPush.mockClear();
    mock3D.current = false;
    mockHandle.send = jest.fn();
    mockHandle.fx.mockClear();
    mockScenes.length = 0;
    mockEveryCard.length = 0;
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('StashBotWidget', () => {
    it('draws nothing while the user has no bot', async () => {
        await mount(null);
        expect(screen.queryByTestId('stash-bot-widget')).toBeNull();
    });

    it('flat fallback: no nudge plays peekIn then wave, once per fresh entry', async () => {
        await mount(pet());
        expect(screen.queryByTestId('webview-scene')).toBeNull();
        expect(screen.getByTestId('stash-bot-flat')).toBeTruthy();
        expect(screen.getByText('You logged today, so Stash Bot is happy.')).toBeTruthy();
        expect(screen.queryByTestId('stash-bot-widget-cta')).toBeNull(); // no nudge, no button
        act(() => mockViewport.enter(true));
        expect(flatPlayed()).toEqual(['peekIn']);
        act(() => { jest.advanceTimersByTime(800); });
        expect(flatPlayed()).toEqual(['peekIn', 'wave']);
        act(() => { mockViewport.leave(); mockViewport.enter(false); jest.advanceTimersByTime(5000); });
        expect(flatPlayed()).toEqual(['peekIn', 'wave']); // a quick scroll back does not replay
    });

    it('shows the nudge line and its one button; the button and the bot each open their route', async () => {
        await mount(pet({ loggedToday: false }));
        expect(screen.getByText('Log today’s spending to earn 10 points.')).toBeTruthy();
        fireEvent.press(screen.getByTestId('stash-bot-widget-cta'));
        expect(mockPush).toHaveBeenLastCalledWith('/quick-expense');
        fireEvent.press(screen.getByTestId('stash-bot-widget-open'));
        expect(mockPush).toHaveBeenLastCalledWith('/stash');
        act(() => mockViewport.enter(true));
        expect(flatPlayed()).toEqual(['point']);
    });

    it('3D: mounts the scene on the first entry, plays the reaction once ready, pauses on leave', async () => {
        mock3D.current = true;
        await mount(pet({ loggedToday: false }));
        expect(screen.queryByTestId('webview-scene')).toBeNull(); // nothing to boot until seen
        act(() => mockViewport.enter(true));
        expect(screen.getByTestId('webview-scene')).toBeTruthy();
        expect(sent()).toContainEqual({ type: 'widget', on: true });
        expect(sent().some((m) => m.type === 'react')).toBe(false); // waits for the scene
        act(() => mockScenes[mockScenes.length - 1].onEvent({ type: 'ready' }));
        const react = sent().find((m) => m.type === 'react');
        expect(react).toMatchObject({ type: 'react', name: 'point' });
        act(() => mockViewport.leave());
        expect(sent()[sent().length - 1]).toEqual({ type: 'pause', on: true });
        act(() => mockViewport.enter(true));
        expect(sent()).toContainEqual({ type: 'pause', on: false });
    });

    it('3D: reactionDone moves on to the next reaction', async () => {
        mock3D.current = true;
        await mount(pet());
        act(() => mockViewport.enter(true));
        act(() => mockScenes[mockScenes.length - 1].onEvent({ type: 'ready' }));
        const first = sent().filter((m) => m.type === 'react');
        expect(first.map((m) => m.name)).toEqual(['peekIn']);
        act(() => mockScenes[mockScenes.length - 1].onEvent({ type: 'reactionDone', id: first[0].id, name: 'peekIn' }));
        expect(sent().filter((m) => m.type === 'react').map((m) => m.name)).toEqual(['peekIn', 'wave']);
    });

    it('3D before the scene speaks the widget contract: reactions fall back to its effects', async () => {
        mock3D.current = true;
        mockHandle.send = undefined;
        await mount(pet());
        act(() => mockViewport.enter(true));
        act(() => mockScenes[mockScenes.length - 1].onEvent({ type: 'ready' }));
        expect(mockHandle.fx).toHaveBeenLastCalledWith('surprise');
        act(() => { jest.advanceTimersByTime(700); });
        expect(mockHandle.fx).toHaveBeenLastCalledWith('wave');
        expect(log.mock.calls.some(([tag, json]) => tag === '[StashBotWidget] scene' && json.includes('"type":"pause"'))).toBe(true);
    });

    it('a dead bot is a flat gravestone that never reacts, even where 3D works', async () => {
        mock3D.current = true;
        await mount(pet({ dead: true, life: 'dead' }));
        expect(screen.getByText('gravestone')).toBeTruthy();
        expect(screen.getByText('Nothing was logged for 7 days, so Stash Bot ran out of battery.')).toBeTruthy();
        act(() => { mockViewport.enter(true); jest.advanceTimersByTime(5000); });
        expect(screen.queryByTestId('webview-scene')).toBeNull();
        expect(flatPlayed()).toEqual([]);
        expect(mockHandle.fx).not.toHaveBeenCalled();
    });

    it('only one card on the dashboard ever gets the WebView', async () => {
        mock3D.current = true;
        await AsyncStorage.setItem('stash_pet_state_v1:u1', pet());
        render(<><StashBotWidget viewport={null} /><StashBotWidget viewport={null} /></>);
        await act(async () => {});
        expect(mockEveryCard).toHaveLength(2);
        act(() => mockEveryCard.forEach((c) => c.enter(true)));
        expect(screen.getAllByTestId('webview-scene')).toHaveLength(1);
        expect(screen.getAllByTestId('stash-bot-flat')).toHaveLength(1);
    });
});

describe('pickStashBotNudge (local stand-in)', () => {
    it('picks one thing to do, or nothing when the bot is fine', () => {
        expect(pickStashBotNudge({ life: 'ok', loggedToday: true })).toBeNull();
        expect(pickStashBotNudge({ life: 'ok', loggedToday: false })?.reaction).toBe('point');
        expect(pickStashBotNudge({ life: 'critical', loggedToday: false })?.reaction).toBe('worried');
        expect(pickStashBotNudge({ life: 'dead', loggedToday: false })?.cta?.route).toBe('/stash');
    });
});
