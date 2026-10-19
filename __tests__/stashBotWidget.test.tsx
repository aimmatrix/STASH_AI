/* eslint-disable import/first, @typescript-eslint/no-require-imports */
/**
 * components/stashBot/StashBotWidget.tsx: Stash Bot on the dashboard. It draws only
 * for a user who has a bot (the Stash screen's cache), wakes when seen, plays one
 * reaction per fresh entry and pauses the scene when it leaves. 3D only where the
 * build has react-native-webview, and only one scene on the dashboard; otherwise
 * (and for a dead bot) the flat bot with light Reanimated moves. The nudge itself
 * comes from hooks/useStashBotNudge (tested in useStashBotNudge.test.tsx); here it is set by hand.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';

let mockPro = { viewerIsPro: true, proStatusLoading: false };
let mockDemo = false;
const mockNudgeHook = jest.fn();
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../lib/stashPet/demoServer', () => ({ get STASH_PET_DEMO() { return mockDemo; } }));
const mockPush = jest.fn();
const mock3D = { current: false };
const mockHandle = {
    fx: jest.fn(), focus: jest.fn(), requestFaceThumbs: jest.fn(), requestItemThumbs: jest.fn(),
    widget: jest.fn(), react: jest.fn(), pause: jest.fn(),
};
type MockNudge = { id: string; reaction: string; line: string; cta?: { label: string; route: string }; analyticsKey: string };
const mockNudge: { current: MockNudge | null } = { current: null };
const mockMarkShown = jest.fn();
const mockMarkTapped = jest.fn();
const mockScenes: { onEvent: (e: object) => void }[] = [];
const mockViewport: { opts: any; enter: (fresh?: boolean) => void; leave: () => void } = { opts: null, enter: () => {}, leave: () => {} };

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
    useIsFocused: () => true,
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../hooks/useStashBotNudge', () => ({
    useStashBotNudge: () => { mockNudgeHook(); return { nudge: mockNudge.current, markShown: mockMarkShown, markTapped: mockMarkTapped }; },
}));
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

import { StashBotWidget } from '../components/stashBot/StashBotWidget';

const pet = (over: Record<string, unknown> = {}) => JSON.stringify({ look: DEFAULT_LOOK, stage: 'kid', life: 'ok', dead: false, loggedToday: true, daysSinceLog: 0, habits: null, ...over });
// Everything the card told the scene, in order, as the scene's own messages.
const sent = () => {
    const all = [
        ...mockHandle.widget.mock.calls.map(([on], i) => ({ at: mockHandle.widget.mock.invocationCallOrder[i], m: { type: 'widget', on } })),
        ...mockHandle.react.mock.calls.map(([name, id], i) => ({ at: mockHandle.react.mock.invocationCallOrder[i], m: { type: 'react', name, id } })),
        ...mockHandle.pause.mock.calls.map(([on], i) => ({ at: mockHandle.pause.mock.invocationCallOrder[i], m: { type: 'pause', on } })),
    ];
    return all.sort((a, b) => a.at - b.at).map((x) => x.m as any);
};
const LOG_NUDGE: MockNudge = { id: 'log_today', reaction: 'nudge', line: 'Nothing logged yet today.', cta: { label: 'Scan a screenshot', route: '/scan-expenses' }, analyticsKey: 'log_today' };
let log: jest.SpyInstance;
const flatPlayed = () => log.mock.calls.filter(([tag]) => tag === '[StashBotWidget] flat').map(([, json]) => JSON.parse(json).name);

async function mount(cached: string | null) {
    if (cached) await AsyncStorage.setItem('stash_pet_state_v1:u1', cached);
    const view = render(<StashBotWidget viewport={null} />);
    await act(async () => {});
    return view;
}

beforeEach(async () => {
    mockPro = { viewerIsPro: true, proStatusLoading: false };
    mockDemo = false;
    mockNudgeHook.mockClear();
    jest.useFakeTimers();
    await AsyncStorage.clear();
    mockPush.mockClear();
    mock3D.current = false;
    [mockHandle.fx, mockHandle.widget, mockHandle.react, mockHandle.pause, mockMarkShown, mockMarkTapped].forEach((f) => f.mockClear());
    mockNudge.current = null;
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
        mockNudge.current = LOG_NUDGE;
        await mount(pet({ loggedToday: false }));
        expect(screen.getByText('Nothing logged yet today.')).toBeTruthy();
        expect(screen.getByText('Scan a screenshot')).toBeTruthy();
        fireEvent.press(screen.getByTestId('stash-bot-widget-cta'));
        expect(mockPush).toHaveBeenLastCalledWith('/scan-expenses');
        expect(mockMarkTapped).toHaveBeenCalledTimes(1);
        fireEvent.press(screen.getByTestId('stash-bot-widget-open'));
        expect(mockPush).toHaveBeenLastCalledWith('/stash');
        expect(mockMarkShown).not.toHaveBeenCalled(); // not seen yet
        act(() => mockViewport.enter(true));
        expect(flatPlayed()).toEqual(['nudge']);
        expect(mockMarkShown).toHaveBeenCalledTimes(1);
    });

    it('capped for today: a status line without a button, and the hello reactions', async () => {
        await mount(pet({ loggedToday: false }));
        expect(screen.getByText('Log today’s spending to earn 10 Stash Bucks.')).toBeTruthy();
        expect(screen.queryByTestId('stash-bot-widget-cta')).toBeNull();
        act(() => mockViewport.enter(true));
        expect(flatPlayed()).toEqual(['peekIn']);
        expect(mockMarkShown).not.toHaveBeenCalled();
    });

    it('3D: mounts the scene on the first entry, plays the reaction once ready, pauses on leave', async () => {
        mock3D.current = true;
        mockNudge.current = { ...LOG_NUDGE, reaction: 'point' };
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


    it('a dead bot is a flat gravestone that never reacts, even where 3D works', async () => {
        mock3D.current = true;
        await mount(pet({ dead: true, life: 'dead' }));
        expect(screen.getByText('gravestone')).toBeTruthy();
        expect(screen.getByText('Nothing was logged for 7 days, so Stash Bot ran out of battery.')).toBeTruthy();
        fireEvent.press(screen.getByTestId('stash-bot-widget-cta'));
        expect(mockPush).toHaveBeenLastCalledWith('/stash');
        expect(mockMarkTapped).not.toHaveBeenCalled(); // Reboot is not a nudge
        act(() => { mockViewport.enter(true); jest.advanceTimersByTime(5000); });
        expect(screen.queryByTestId('webview-scene')).toBeNull();
        expect(flatPlayed()).toEqual([]);
        expect(mockHandle.react).not.toHaveBeenCalled();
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

it.each([
    { viewerIsPro: false, proStatusLoading: false },
    { viewerIsPro: false, proStatusLoading: true },
    { viewerIsPro: true, proStatusLoading: true },
])('host mounts no cache/nudge/scene work for %o', async (pro) => {
    mockPro = pro;
    const view = await mount(pet());
    expect(view.toJSON()).toBeNull();
    expect(mockNudgeHook).not.toHaveBeenCalled();
    expect(mockEveryCard).toHaveLength(0);
    expect(mockScenes).toHaveLength(0);
});

it('shows nothing while loading, then mounts for Pro and removes on expiry', async () => {
    mockPro = { viewerIsPro: true, proStatusLoading: true };
    const view = await mount(pet());
    expect(view.toJSON()).toBeNull();
    mockPro.proStatusLoading = false;
    view.rerender(<StashBotWidget viewport={null} />);
    await act(async () => {});
    expect(screen.getByTestId('stash-bot-widget')).toBeTruthy();
    mockPro.viewerIsPro = false;
    view.rerender(<StashBotWidget viewport={null} />);
    expect(view.toJSON()).toBeNull();
});

it('keeps the DEV demo available to a non-Pro viewer', async () => {
    mockDemo = true;
    mockPro = { viewerIsPro: false, proStatusLoading: true };
    await mount(pet());
    expect(screen.getByTestId('stash-bot-widget')).toBeTruthy();
});
