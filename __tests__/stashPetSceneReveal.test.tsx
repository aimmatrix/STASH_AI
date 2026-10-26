import React from 'react';
import { act, render } from '@testing-library/react-native';
import { AccessibilityInfo, NativeModules } from 'react-native';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';
import { bodyFromHabits, NO_HABITS } from '../lib/stashPet/habits';

const mockInject = jest.fn();
let mockFocused = true;
let mockMessage: (e: { nativeEvent: { data: string } }) => void;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/stashPet/StashFlat', () => ({ StashFlat: () => null }));
jest.mock('react-native-webview', () => ({
    WebView: require('react').forwardRef((props: any, ref: any) => {
        mockMessage = props.onMessage;
        require('react').useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
        return null;
    }),
}));
import { StashScene } from '../components/stashPet/StashScene';
const receive = (message: object) => act(() => mockMessage({ nativeEvent: { data: JSON.stringify(message) } }));
const props = { look: DEFAULT_LOOK, status: { stage: 'teen' as const, life: 'ok' as const, mood: 'happy' as const }, body: bodyFromHabits(NO_HABITS, 2), sizeReveal: { id: 'today:1:2', from: .18, to: .44 } };
beforeEach(() => {
    mockInject.mockClear(); mockFocused = true;
    (NativeModules as any).RNCWebViewModule = {};
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

it('boots at the old size and begins one reveal only after the scene is visible', async () => {
    const onEvent = jest.fn();
    const view = render(<StashScene {...props} onEvent={onEvent} />);
    await act(async () => {});
    receive({ type: 'booted' });
    expect(mockInject.mock.calls.find(([s]) => s.includes('"type":"init"'))?.[0]).toContain('"round":0.18');
    expect(mockInject.mock.calls.filter(([s]) => s.includes('"type":"sizeReveal"'))).toHaveLength(0);
    receive({ type: 'ready' });
    expect(mockInject.mock.calls.filter(([s]) => s.includes('"type":"sizeReveal"'))).toHaveLength(1);
    view.rerender(<StashScene {...props} sizeReveal={{ ...props.sizeReveal }} onEvent={onEvent} />);
    expect(mockInject.mock.calls.filter(([s]) => s.includes('"type":"sizeReveal"'))).toHaveLength(1);
    receive({ type: 'sizeComplete', id: props.sizeReveal.id });
    expect(onEvent).toHaveBeenCalledWith({ type: 'sizeComplete', id: props.sizeReveal.id });
    receive({ type: 'workoutComplete', completed: false });
    expect(onEvent).toHaveBeenCalledWith({ type: 'workoutComplete', completed: false });
});

it('still completes the textual reveal when the WebView fails', async () => {
    jest.useFakeTimers();
    const onEvent = jest.fn();
    render(<StashScene {...props} onEvent={onEvent} />);
    await act(async () => {});
    receive({ type: 'error', reason: 'test unavailable renderer' });
    receive({ type: 'error', reason: 'test unavailable renderer' }); // the retry fails too
    act(() => jest.advanceTimersByTime(4200));
    expect(onEvent).toHaveBeenCalledWith({ type: 'sizeComplete', id: props.sizeReveal.id });
});


it('leaves a fallback reveal pending while the section is off screen', async () => {
    jest.useFakeTimers(); mockFocused = false;
    const onEvent = jest.fn();
    const view = render(<StashScene {...props} onEvent={onEvent} />);
    await act(async () => {});
    receive({ type: 'error', reason: 'test unavailable renderer' });
    receive({ type: 'error', reason: 'test unavailable renderer' }); // the retry fails too
    act(() => jest.advanceTimersByTime(10000));
    expect(onEvent).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'sizeComplete' }));
    mockFocused = true; view.rerender(<StashScene {...props} onEvent={onEvent} />);
    act(() => jest.advanceTimersByTime(4200));
    expect(onEvent).toHaveBeenCalledWith({ type: 'sizeComplete', id: props.sizeReveal.id });
});

it('gives the 3D scene one fresh try before falling back to the flat Stash', async () => {
    const onEvent = jest.fn();
    const ref = React.createRef<any>();
    render(<StashScene {...props} sizeReveal={undefined} ref={ref} onEvent={onEvent} />);
    await act(async () => {});
    receive({ type: 'booted' });
    act(() => ref.current.widget(true, true));
    receive({ type: 'error', reason: 'no_webgl' });
    expect(onEvent).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    mockInject.mockClear();
    receive({ type: 'booted' });
    const sent = mockInject.mock.calls.map(([s]) => s);
    expect(sent[0]).toContain('"type":"init"');
    expect(sent.some((s) => s.includes('"type":"widget","on":true,"rtl":true'))).toBe(true);
    receive({ type: 'error', reason: 'no_webgl' });
    expect(onEvent).toHaveBeenCalledWith({ type: 'error', reason: 'no_webgl' });
});
