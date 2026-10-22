// The pictures the Stash Bot Home Screen widget draws (lib/widgetBotArt.ts): what identifies a
// set, how it is stored so the widget never mixes two looks, and the names the scene, the app and
// the Swift widget must agree on.
import fs from 'fs';
import path from 'path';

import { DEFAULT_LOOK, type StashLook } from '../lib/stashPet/catalog';
import {
    ART_APP_GROUP,
    ART_WIDGET_KIND,
    WIDGET_ART_META_KEY,
    WIDGET_ART_POSES,
    clearWidgetArt,
    readWidgetArtMeta,
    widgetArtKey,
    widgetArtUpToDate,
    writeWidgetArt,
} from '../lib/widgetBotArt';
import type { BotMood } from '../lib/widgetBotMood';

const mockStore = new Map<string, string>();
const mockRemoved: string[] = [];
const mockReloads: string[] = [];
jest.mock('@bacons/apple-targets', () => ({
    ExtensionStorage: class {
        set(key: string, value: string) { mockStore.set(key, value); }
        get(key: string) { return mockStore.has(key) ? (mockStore.get(key) as string) : null; }
        remove(key: string) { mockRemoved.push(key); mockStore.delete(key); }
        static reloadWidget(name: string) { mockReloads.push(name); }
        static reloadControls() {}
    },
}));

const PNG = 'data:image/png;base64,' + 'A'.repeat(200);
const frames = (poses: readonly string[] = WIDGET_ART_POSES) => Object.fromEntries(poses.map((p) => [p, PNG]));
const look = (over: Partial<StashLook> = {}): StashLook => ({ ...DEFAULT_LOOK, ...over });
const frameKey = (key: string, pose: string) => `widget_bot_art_${key}_${pose}`;

beforeEach(() => {
    mockStore.clear();
    mockRemoved.length = 0;
    mockReloads.length = 0;
});

describe('widgetArtKey', () => {
    it('is the same for the same look, stage and scene, whatever order the outfit is listed in', () => {
        const a = widgetArtKey(look({ wear: { hat: 'cap', top: 'hoodie' } }), 'teen', 'scene1');
        const b = widgetArtKey(look({ wear: { top: 'hoodie', hat: 'cap' } }), 'teen', 'scene1');
        expect(a).toBe(b);
        expect(a).toMatch(/^[0-9a-f]{8}$/);
    });

    it('changes with anything that changes the picture', () => {
        const base = widgetArtKey(look(), 'teen', 's');
        const others = [
            widgetArtKey(look({ colour: 'gold' }), 'teen', 's'),
            widgetArtKey(look({ led: 'pink' }), 'teen', 's'),
            widgetArtKey(look({ face: 'heart' }), 'teen', 's'),
            widgetArtKey(look({ wear: { hat: 'cap' } }), 'teen', 's'),
            widgetArtKey(look({ wear: { hat: null } }), 'kid', 's'), // stage
            widgetArtKey(look(), 'teen', 'another-scene'),
        ];
        for (const k of others) expect(k).not.toBe(base);
        expect(widgetArtKey(look({ wear: { hat: null } }), 'teen', 's')).toBe(base); // an empty slot is no slot
    });
});

describe('writeWidgetArt', () => {
    it('stores each frame as base64 without the data: prefix, then the meta, then reloads the widget', () => {
        expect(writeWidgetArt('k1', frames())).toBe(true);
        expect(mockStore.get(frameKey('k1', 'idle'))).toBe('A'.repeat(200));
        const meta = JSON.parse(mockStore.get(WIDGET_ART_META_KEY)!);
        expect(meta).toMatchObject({ key: 'k1', poses: [...WIDGET_ART_POSES] });
        expect(mockReloads).toEqual([ART_WIDGET_KIND]);
        expect(readWidgetArtMeta()?.key).toBe('k1');
        expect(widgetArtUpToDate('k1')).toBe(true);
        expect(widgetArtUpToDate('other')).toBe(false);
    });

    it('a new set replaces the old one, and the old frames are removed', () => {
        writeWidgetArt('k1', frames());
        writeWidgetArt('k2', frames());
        expect(readWidgetArtMeta()?.key).toBe('k2');
        for (const pose of WIDGET_ART_POSES) {
            expect(mockStore.has(frameKey('k1', pose))).toBe(false);
            expect(mockStore.has(frameKey('k2', pose))).toBe(true);
        }
    });

    it('needs the calm picture; draws what it has otherwise, and is not up to date until it has them all', () => {
        expect(writeWidgetArt('k1', frames(['wave', 'happy']))).toBe(false);
        expect(mockStore.size).toBe(0);
        expect(writeWidgetArt('k1', frames(['idle', 'wave']))).toBe(true);
        expect(readWidgetArtMeta()?.poses).toEqual(['idle', 'wave']);
        expect(widgetArtUpToDate('k1')).toBe(false); // missing poses: take them again
    });

    it('ignores anything that is not a PNG data URL', () => {
        expect(writeWidgetArt('k1', { ...frames(), wave: 'data:text/html;base64,AAAA', happy: PNG.slice(0, 40) })).toBe(true);
        expect(readWidgetArtMeta()?.poses).not.toContain('wave');
        expect(readWidgetArtMeta()?.poses).not.toContain('happy');
    });
});

describe('clearWidgetArt', () => {
    it('removes the frames and the meta', () => {
        writeWidgetArt('k1', frames());
        clearWidgetArt();
        expect(mockStore.size).toBe(0);
        expect(readWidgetArtMeta()).toBeNull();
    });

    it('is harmless with nothing stored', () => {
        expect(() => clearWidgetArt()).not.toThrow();
        expect(mockRemoved).toEqual([WIDGET_ART_META_KEY]);
    });
});

describe('names the scene, the app and the widget must agree on', () => {
    const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

    it('the app group and widget kind match lib/widgetBot.ts', () => {
        const bot = read('lib', 'widgetBot.ts');
        expect(bot).toContain(`WIDGET_APP_GROUP = '${ART_APP_GROUP}'`);
        expect(bot).toContain(`WIDGET_BOT_KIND = '${ART_WIDGET_KIND}'`);
    });

    it('the scene takes exactly the poses the app expects', () => {
        const scene = read('stash-pet', 'scene.js');
        const block = scene.slice(scene.indexOf('const ART_POSES = {'), scene.indexOf('};', scene.indexOf('const ART_POSES = {')));
        const names = [...block.matchAll(/^\s{2}(\w+):/gm)].map((m) => m[1]);
        expect(names).toEqual([...WIDGET_ART_POSES]);
    });

    it('the built scene carries the capture (the generated file is current, see stashPetScene.test.ts)', () => {
        const built = read('lib', 'stashPet', 'sceneHtml.generated.ts');
        expect(built).toContain('widgetArtFrame');
        expect(built).toContain('widgetArtDone');
    });

    it('the Swift widget draws exactly those poses, under the same keys', () => {
        const swift = read('targets', 'widget', 'StashBotWidget.swift');
        const poses = /enum BotPose: String, CaseIterable \{\s*case ([^\n]+)/.exec(swift)![1].split(',').map((s) => s.trim());
        expect(poses).toEqual([...WIDGET_ART_POSES]);
        expect(swift).toContain(`"${WIDGET_ART_META_KEY}"`);
        expect(swift).toContain('"widget_bot_art_\\(art.key)_\\(use.rawValue)"');
        expect(swift).toContain(`"${ART_APP_GROUP}"`);
    });

    it('the Swift widget knows every mood the app writes, and the bundled fallbacks exist', () => {
        const swift = read('targets', 'widget', 'StashBotWidget.swift');
        const swiftMoods = /enum BotMood: String, CaseIterable \{\s*case ([^\n]+)/.exec(swift)![1].split(',').map((s) => s.trim());
        const moods: BotMood[] = ['happy', 'neutral', 'concerned', 'angry', 'shocked', 'sleepy'];
        expect(swiftMoods).toEqual(moods);
        const assets = path.join(__dirname, '..', 'targets', 'widget', 'Assets.xcassets');
        for (const mood of ['happy', 'neutral', 'concerned', 'shocked', 'sleepy']) expect(fs.existsSync(path.join(assets, `bot_stashbot_${mood}.imageset`))).toBe(true);
    });

    it('the Swift timeline: a flip-book burst, a slow cycle, the clock\'s moments, and a reload when it runs out', () => {
        const swift = read('targets', 'widget', 'StashBotWidget.swift');
        expect(swift).toContain('burstEvery: TimeInterval = 4');
        expect(swift).toContain('BotDayPart.nextChange(after: now, within: horizon');
        expect(swift).toContain('policy: .after(');
    });

    it('the dashboard mounts the photographer, and it is Pro-gated like the widget', () => {
        expect(read('app', '(tabs)', 'index.tsx')).toContain('<WidgetBotArtist />');
        const artist = read('components', 'stashBot', 'WidgetBotArtist.tsx');
        expect(artist).toContain('canUseStashBot({ isPro: viewerIsPro, proStatusLoading, isDemo: STASH_PET_DEMO })');
        expect(artist).toContain("Platform.OS !== 'ios'");
        expect(artist).toContain('canShowStash3D()');
    });

    it('sign-out clears the pictures with the bot (clearWidgetBot calls clearWidgetArt)', () => {
        expect(read('lib', 'widgetBot.ts')).toContain('clearWidgetArt();');
    });
});
