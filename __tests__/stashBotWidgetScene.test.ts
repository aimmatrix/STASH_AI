/* eslint-disable import/first, @typescript-eslint/no-require-imports */
/**
 * Stash Bot in a dashboard card (stash-pet/scene.js, Widget mode): head and shoulders on a
 * see-through background at about 30 fps, playing one short reaction when the card comes into
 * view. The host sends {type:'widget', on} and {type:'react', name, id}; the scene always answers
 * {type:'reactionDone', id, name}. How each reaction looks is checked in stash-pet/widget-check.html.
 */
import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, render } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, NativeModules } from 'react-native';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';
import { STASH_SCENE_HTML } from '../lib/stashPet/sceneHtml.generated';

const mockInject = jest.fn();
let mockMessage: (e: { nativeEvent: { data: string } }) => void;
let mockWebProps: any;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/stashPet/StashFlat', () => ({ StashFlat: () => null }));
jest.mock('react-native-webview', () => ({
    WebView: require('react').forwardRef((props: any, ref: any) => {
        mockMessage = props.onMessage;
        mockWebProps = props;
        require('react').useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
        return null;
    }),
}));
import { StashScene, type StashBotReaction, type StashSceneHandle } from '../components/stashPet/StashScene';

const REACTIONS: StashBotReaction[] = ['peekIn', 'wave', 'point', 'celebrate', 'worried', 'sleepy', 'nudge'];
const source = readFileSync(join(__dirname, '../stash-pet/scene.js'), 'utf8');
const section = source.slice(source.indexOf('   Widget mode.'), source.indexOf('   Host API'));
const sent = (type: string) => mockInject.mock.calls.map(([s]) => s as string).filter((s) => s.includes(`"type":"${type}"`));
const receive = (message: object) => act(() => mockMessage({ nativeEvent: { data: JSON.stringify(message) } }));
const props = { look: DEFAULT_LOOK, status: { stage: 'grown' as const, life: 'ok' as const, mood: 'happy' as const } };
const flatten = (style: any): Record<string, unknown> => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

describe('Stash Bot widget mode, in the scene', () => {
    it('lives in its own section of scene.js and answers both host messages', () => {
        expect(section.length).toBeGreaterThan(1000);
        expect(source).toMatch(/case 'widget': setWidget\(!!msg\.on, !!msg\.rtl\); break;/);
        expect(source).toMatch(/case 'react': if \(widget\.on\) startReaction\(msg\); else emitHost\('reactionDone'/);
        expect(section).toContain("emitHost('reactionDone', { id: r.id, name: r.name })");
    });

    it('has every reaction in the shared contract, each 1.2–2.5 seconds long', () => {
        const table = section.slice(section.indexOf('const WIDGET_REACTIONS = {'), section.indexOf('};', section.indexOf('const WIDGET_REACTIONS = {')));
        const rows = [...table.matchAll(/^ {2}(\w+): \{ action: '(\w+)', dur: ([\d.]+), face: '(\w+)' \}/gm)];
        expect(rows.map((r) => r[1])).toEqual(REACTIONS);
        for (const [, name, action, dur] of rows) {
            expect([name, Number(dur) >= 1.2 && Number(dur) <= 2.5]).toEqual([name, true]);
            // the action it plays lasts exactly as long, so the scene is back to idle when 'reactionDone' goes
            const actionDur = source.match(new RegExp(`(?:ACTIONS\\.${action} = \\{|\\n  ${action}: \\{)\\n\\s+dur: ([\\d.]+),`));
            expect([name, actionDur && Number(actionDur[1])]).toEqual([name, Number(dur)]);
        }
        const [, stir, ghost] = section.match(/const WIDGET_STIR_S = ([\d.]+), WIDGET_GHOST_S = ([\d.]+);/) || [];
        for (const d of [stir, ghost]) expect(Number(d) >= 1.2 && Number(d) <= 2.5).toBe(true);
    });

    it('reuses the existing actions and faces, adding no new rigs', () => {
        expect(section).toContain("wave: { action: 'hello'");
        expect(section).not.toMatch(/new THREE\.(Mesh|Group|SkinnedMesh|Bone)\b/);
        for (const face of section.matchAll(/face: '(\w+)'/g)) expect(source).toContain(`case '${face[1]}':`);
    });

    it('is see-through, draws about 30 frames a second, and draws nothing while paused', () => {
        expect(section).toContain('const WIDGET_FPS = 30;');
        expect(section).toContain("el.style.background = 'transparent'");
        expect(section).toContain('scene.background = null;');
        expect(section).toMatch(/if \(anim\.paused\) \{ rafId = 0;[^}]*finishReaction\(\); return; \}/);
    });

    it('keeps reduced motion to a change of face, asleep to a stir, and a gravestone to the ghost', () => {
        expect(section).toMatch(/else if \(reduceMotion\) \{ if \(startAction\('widgetFace', true\)\)/);
        expect(section).toMatch(/ACTIONS\.widgetFace = \{ dur: 2, pose: \(\) => \{ act\.face = /);
        expect(section).toMatch(/else if \(inBed\(\)\) \{ kind = asleep\(\) \? 'stir' : 'still';/);
        expect(section).toMatch(/if \(def && name === 'sleepy' && ghostG\.visible\) \{ kind = 'ghost';/);
    });

    it('draws no words or numbers over the bot in a card', () => {
        expect(section).toMatch(/const WIDGET_SPRITES = new Set\(\['glow', 'heart', 'spark', 'star', 'z', 'drop', 'note'\]/);
        expect(section).toContain('if (!WIDGET_SPRITES.has(p.s.material.map)) p.s.visible = false;');
    });

    it('ships in the app build and has a playground page that stays offline', () => {
        expect(STASH_SCENE_HTML).toContain('reactionDone');
        const page = readFileSync(join(__dirname, '../stash-pet/widget-check.html'), 'utf8');
        expect(page).toContain('<script src="scene.js"></script>');
        expect(page).not.toMatch(/<script[^>]+src="https?:|<link[^>]+href="https?:/);
        for (const name of REACTIONS) expect(page).toContain(`'${name}'`);
    });
});

describe('Stash Bot widget mode, app side', () => {
    let changeListener: ((s: string) => void) | null;
    beforeEach(() => {
        mockInject.mockClear();
        (NativeModules as any).RNCWebViewModule = {};
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
        changeListener = null;
        jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => { changeListener = fn; return { remove: jest.fn() }; }) as any);
    });
    afterEach(() => jest.restoreAllMocks());

    async function mount(onEvent = jest.fn()) {
        const ref = React.createRef<StashSceneHandle>();
        const view = render(React.createElement(StashScene, { ...props, ref, onEvent }));
        await act(async () => {});
        receive({ type: 'booted' });
        return { ref, view, onEvent };
    }

    it('sends widget mode and reactions to the scene, and passes reactionDone back', async () => {
        const { ref, onEvent } = await mount();
        act(() => ref.current!.widget(true));
        act(() => ref.current!.react('peekIn', 'card-1'));
        expect(sent('widget').pop()).toContain('{"type":"widget","on":true,"rtl":false}');
        expect(sent('react').pop()).toContain('{"type":"react","name":"peekIn","id":"card-1"}');
        receive({ type: 'reactionDone', id: 'card-1', name: 'peekIn' });
        expect(onEvent).toHaveBeenLastCalledWith({ type: 'reactionDone', id: 'card-1', name: 'peekIn' });
    });

    it('turns the web view see-through in a card, hidden until its first frame, with no caption over the bot', async () => {
        const { ref, view } = await mount();
        expect(view.queryByText('Waking Stash Bot up')).toBeTruthy();
        act(() => ref.current!.widget(true));
        expect(flatten(mockWebProps.style)).toMatchObject({ backgroundColor: 'transparent', opacity: 0 });
        expect(view.queryByText('Waking Stash Bot up')).toBeNull();
        receive({ type: 'ready' });
        expect(flatten(mockWebProps.style).opacity).toBeUndefined();
    });

    it('stays paused while the card is off screen, even when the app comes back', async () => {
        const { ref } = await mount();
        const pauses = () => sent('pause').map((s) => s.includes('"on":true'));
        mockInject.mockClear();
        act(() => ref.current!.pause(true));
        act(() => changeListener?.('background'));
        act(() => changeListener?.('active'));
        expect(pauses()).toEqual([true]); // one pause, and no resume while the card is still hidden
        act(() => ref.current!.pause(false));
        expect(pauses()).toEqual([true, false]);
    });

    it('answers every reaction when the 3D scene cannot run, so the card never waits', async () => {
        jest.useFakeTimers();
        try {
            const ref = React.createRef<StashSceneHandle>(), onEvent = jest.fn();
            render(React.createElement(StashScene, { ...props, ref, onEvent }));
            act(() => ref.current!.react('wave', 'queued-1')); // before the page has booted: queued
            receive({ type: 'error', reason: 'no_webgl' }); // one fresh try first
            expect(onEvent).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'reactionDone' }));
            receive({ type: 'error', reason: 'no_webgl' }); // the flat Stash takes over
            expect(onEvent).toHaveBeenCalledWith({ type: 'reactionDone', id: 'queued-1', name: 'wave' });
            act(() => { ref.current!.react('nudge', 'flat-1'); jest.runAllTimers(); });
            expect(onEvent).toHaveBeenCalledWith({ type: 'reactionDone', id: 'flat-1', name: 'nudge' });
        } finally {
            jest.useRealTimers();
        }
    });
});
