/**
 * Stash keeps the user's hours (stash-pet/scene.js, Bedtime): from 23:00 to 06:00 on the
 * phone's clock it is in bed with a sleep mask on, and a tap wakes it. The scene stores
 * nothing, so the app remembers when Stash was last woken and passes it back in; that keeps
 * Stash up for the rest of the night instead of back in bed every time the screen opens.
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
import { StashScene } from '../components/stashPet/StashScene';

const receive = (message: object) => act(() => mockMessage({ nativeEvent: { data: JSON.stringify(message) } }));
const props = { look: DEFAULT_LOOK, status: { stage: 'grown' as const, life: 'ok' as const, mood: 'happy' as const } };
const sent = (type: string) => mockInject.mock.calls.map(([s]) => s as string).filter((s) => s.includes(`"type":"${type}"`));

beforeEach(() => {
    mockInject.mockClear();
    (NativeModules as any).RNCWebViewModule = {};
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

describe('Stash bedtime, app side', () => {
    it('tells the scene when Stash was last woken, at boot and when it loads later', async () => {
        const view = render(<StashScene {...props} wokeAt={1792200000000} />);
        await act(async () => {});
        receive({ type: 'booted' });
        expect(sent('init')[0]).toContain('"wokeAt":1792200000000');
        view.rerender(<StashScene {...props} wokeAt={1792203600000} />);
        expect(sent('bedtime').some((s) => s.includes('"wokeAt":1792203600000'))).toBe(true);
    });

    it('passes on going to bed and waking up, with the time it was woken', async () => {
        const onEvent = jest.fn();
        render(<StashScene {...props} onEvent={onEvent} />);
        await act(async () => {});
        receive({ type: 'bedtime', asleep: true });
        expect(onEvent).toHaveBeenLastCalledWith({ type: 'bedtime', asleep: true, wokeAt: null });
        receive({ type: 'bedtime', asleep: false, wokeAt: 1792203600000 });
        expect(onEvent).toHaveBeenLastCalledWith({ type: 'bedtime', asleep: false, wokeAt: 1792203600000 });
    });
});

describe('Stash bedtime, in the scene', () => {
    const source = readFileSync(join(__dirname, '../stash-pet/scene.js'), 'utf8');

    it('sleeps from 23:00 to 06:00 and looks tired from 22:00, on the phone clock', () => {
        expect(source).toMatch(/const BED_HOUR = 23, WAKE_HOUR = 6, TIRED_HOUR = 22;/);
        expect(source).toContain('new Date().getHours()');
    });

    it('wakes on a tap or something you do (a workout, a purchase), not on the app\'s own reactions', () => {
        expect(source).toMatch(/if \(inBed\(\)\) \{ wakeUp\(\); return; \}/);
        expect(source).toContain("const WAKING_FX = new Set(['gym', 'buy']);");
        expect(source).toMatch(/asleep\(\) && !WAKING_FX\.has\(msg\.name\)\)\) break;/);
        expect(source).toMatch(/if \(asleep\(\)\) \{ markWoken\(\); endAction\(true\); \}/);
    });

    it('plays the morning coffee only when 06:00 comes round while it is still in bed', () => {
        expect(source).toMatch(/if \(asleep\(\) && !isBedtime\(\)\) \{ startMorning\(\); return; \}/);
        expect(source).toMatch(/function startMorning\(\) \{\n  if \(!asleep\(\)\) return false;/);
        expect(source).toContain("act.once('throw'"); // the cup goes in the bin
    });

    it('bundles the Blender bed into the page, so it still loads offline', () => {
        const glb = readFileSync(join(__dirname, '../stash-pet/bed.glb'));
        expect(glb.subarray(0, 4).toString('latin1')).toBe('glTF');
        expect(glb.length).toBeLessThan(260 * 1024); // the WebView page carries it inline
        expect(source).toContain("import BED_GLB from './bed.glb';");
        expect(source).toMatch(/new GLTFLoader\(\)\.setMeshoptDecoder\(MeshoptDecoder\)\.parse\(/);
        expect(readFileSync(join(__dirname, '../scripts/build-stash-pet-scene.mjs'), 'utf8')).toContain("loader: { '.glb': 'binary' }");
        // the duvet's states, blended in the scene
        for (const key of ['round', 'turned', 'flat']) expect(glb.includes(Buffer.from(`"${key}"`))).toBe(true);
    });

    it('is not woken by the hello wave when the app comes back to the screen', () => {
        expect(source).toMatch(/!inBed\(\)\) setTimeout\(\(\) => \{ if \(!inBed\(\)\) startAction\('hello', true\)/);
    });
});
