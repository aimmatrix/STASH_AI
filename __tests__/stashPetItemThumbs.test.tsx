/**
 * Shop pictures for Stash's things to wear are real 3D renders from the scene
 * (stash-pet/scene.js, Shop pictures), not flat icons: the app asks for the ids
 * on show and the scene sends back PNG data URLs a few at a time.
 */
import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, render } from '@testing-library/react-native';
import { AccessibilityInfo, NativeModules } from 'react-native';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';

const mockInject = jest.fn();
let mockMessage: (e: { nativeEvent: { data: string } }) => void;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/stashPet/StashFlat', () => ({ StashFlat: () => null }));
jest.mock('react-native-webview', () => ({
    WebView: require('react').forwardRef((props: any, ref: any) => {
        mockMessage = props.onMessage;
        require('react').useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
        return null;
    }),
}));
import { StashScene, type StashSceneHandle } from '../components/stashPet/StashScene';

const props = { look: DEFAULT_LOOK, status: { stage: 'teen' as const, life: 'ok' as const, mood: 'happy' as const } };

beforeEach(() => {
    mockInject.mockClear();
    (NativeModules as any).RNCWebViewModule = {};
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

describe('Stash shop pictures, app side', () => {
    it('asks the scene for the ids on show and passes the pictures on', async () => {
        const ref = React.createRef<StashSceneHandle>();
        const onEvent = jest.fn();
        render(<StashScene {...props} ref={ref} onEvent={onEvent} />);
        await act(async () => {});
        act(() => mockMessage({ nativeEvent: { data: JSON.stringify({ type: 'booted' }) } }));
        ref.current?.requestItemThumbs(['bow', 'cap']);
        expect(mockInject.mock.calls.some(([s]) => String(s).includes('"type":"itemThumbs","ids":["bow","cap"]'))).toBe(true);
        act(() => mockMessage({ nativeEvent: { data: JSON.stringify({ type: 'itemThumbs', thumbs: { bow: 'data:image/png;base64,AA' } }) } }));
        expect(onEvent).toHaveBeenLastCalledWith({ type: 'itemThumbs', thumbs: { bow: 'data:image/png;base64,AA' } });
    });
});

describe('Stash shop pictures, in the scene', () => {
    const source = readFileSync(join(__dirname, '../stash-pet/scene.js'), 'utf8');

    it('takes any item in the scene catalogue, which matches the app (stashPetCatalog.test.ts)', () => {
        expect(source).toContain('for (const [slot] of SLOTS) for (const it of ITEMS[slot]) SLOT_OF[it.id] = slot;');
        expect(source).toContain("case 'itemThumbs': queueItemThumbs(msg.ids); break;");
    });

    it('draws the stage back over the corner before the frame is shown', () => {
        expect(source).toMatch(/draw\(\); \/\/ the stage back over the corner/);
    });
});
