import fs from 'fs';
import path from 'path';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { WIDGET_BOT_TRANSLATIONS } from '../constants/i18n/widgetBotStrings';
import { BOT_LINES } from '../lib/widgetBotMood';
import {
    WIDGET_BOT_DEEP_LINK,
    WIDGET_BOT_KEY,
    WIDGET_BOT_KIND,
    buildWidgetBot,
    clearWidgetBot,
    writeWidgetBot,
    type WidgetBotInputs,
} from '../lib/widgetBot';
import type { WeeklySafeToSpend } from '../lib/weeklySafeToSpend';

// jest.mock calls are hoisted above the imports.
jest.mock('../lib/loggingStreak', () => ({
    getLoggingStreak: jest.fn(async () => 4),
}));

// The character store reads profiles over the network; the writer only needs
// "load, then read the current pick". A deferred load lets the sign-out race run.
let mockCharacter: string = 'solon';
let mockLoad: () => Promise<void> = async () => {};
jest.mock('../hooks/useSolonCharacter', () => ({
    loadSolonCharacter: jest.fn(() => mockLoad()),
    currentSolonCharacter: jest.fn(() => mockCharacter),
}));

// Capturing mock, as in widgetSnapshot.test.ts: assert the ENCODING (one JSON
// string via set), not just the key names.
const setCalls: { key: string; value: unknown }[] = [];
const removeCalls: string[] = [];
const reloadCalls: string[] = [];
jest.mock('@bacons/apple-targets', () => ({
    ExtensionStorage: class {
        set(key: string, value: unknown) { setCalls.push({ key, value }); }
        remove(key: string) { removeCalls.push(key); }
        static reloadWidget(name: string) { reloadCalls.push(name); }
        static reloadControls() {}
    },
}));

const NOW = new Date(2026, 5, 22, 12, 0, 0); // Monday noon
const iso = (d: number, h: number) => new Date(2026, 5, d, h, 0, 0).toISOString();

function week(patch: Partial<WeeklySafeToSpend> = {}): WeeklySafeToSpend {
    return {
        left: 123.45, spent: 333.33, total: 456.78, progress: 0.27, daysLeft: 5,
        endsAtPayday: false, perDay: 24.69, nextWeek: 987.65, noAllowance: false,
        poolLeft: 1111.11, cycleDaysAfter: 9, ...patch,
    };
}

const inputs: WidgetBotInputs = {
    userId: 'user-1',
    weekly: week(),
    rows: [{ amount: -7.25, created_at: iso(21, 18) }],
};

const lastPayload = () => JSON.parse(setCalls[setCalls.length - 1].value as string);

beforeEach(async () => {
    mockCharacter = 'solon';
    mockLoad = async () => {};
    clearWidgetBot(); // resets the module's debounce between tests
    setCalls.length = 0;
    removeCalls.length = 0;
    reloadCalls.length = 0;
    await AsyncStorage.clear();
});

afterEach(() => setActiveTranslationLanguage('en'));

describe('buildWidgetBot — the shared JSON contract', () => {
    it('has exactly the agreed fields', async () => {
        const p = await buildWidgetBot(inputs, NOW);
        expect(Object.keys(p).sort()).toEqual(['character', 'deepLink', 'line', 'mood', 'sub', 'updatedAt', 'v']);
        expect(p).toMatchObject({ v: 1, character: 'solon', mood: 'neutral', deepLink: 'stashai:///assistant/solon' });
        expect(BOT_LINES.solon.neutral).toContain(p.line);
        expect(p.sub).toBe('5 days left this week');
        expect(p.updatedAt).toBe(NOW.getTime()); // epoch ms
    });

    it('the deep link opens the Solon chat route that exists in app/', () => {
        expect(WIDGET_BOT_DEEP_LINK).toBe('stashai:///assistant/solon');
        const screen = fs.readFileSync(path.join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');
        expect(screen).toContain("return v === 'solon' ? 'solon' : 'atlas';");
    });

    it('privacy: no figure from the week ever reaches the payload', async () => {
        const figures = ['123', '456', '333', '24.69', '24,69', '987', '1111', '£', 'GBP'];
        for (const w of [week(), week({ left: -42.5, progress: 0 }), week({ progress: 0.05 })]) {
            const json = JSON.stringify(await buildWidgetBot({ ...inputs, weekly: w }, NOW));
            for (const f of figures) expect(json).not.toContain(f);
        }
    });

    it('Recap falls back to Solon; other characters pass through', async () => {
        mockCharacter = 'recap';
        expect((await buildWidgetBot(inputs, NOW)).character).toBe('solon');
        mockCharacter = 'desi_aunty';
        const p = await buildWidgetBot(inputs, NOW);
        expect(p.character).toBe('desi_aunty');
        expect(BOT_LINES.desi_aunty.neutral).toContain(p.line);
    });

    it('a failed character load is Solon, not a crash', async () => {
        mockLoad = async () => { throw new Error('offline'); };
        mockCharacter = 'solon';
        expect((await buildWidgetBot(inputs, NOW)).character).toBe('solon');
    });

    it('follows the week: overspent → shocked, kindly', async () => {
        const p = await buildWidgetBot({ ...inputs, weekly: week({ left: -10, progress: 0 }) }, NOW);
        expect(p.mood).toBe('shocked');
        expect(BOT_LINES.solon.shocked).toContain(p.line);
    });

    it('the balance eye closed: no hint of an overspent week', async () => {
        await AsyncStorage.setItem('balance_hidden', 'true');
        const p = await buildWidgetBot({ ...inputs, weekly: week({ left: -10, progress: 0 }) }, NOW);
        expect(p.mood).toBe('neutral');
    });

    it('private widgets (on by default) do not mute the bot: it never carries a figure', async () => {
        await AsyncStorage.setItem('widget_private_mode', '1');
        expect((await buildWidgetBot({ ...inputs, weekly: week({ progress: 0.9 }) }, NOW)).mood).toBe('happy');
    });

    it('no allowance or no weekly figure → no money signal', async () => {
        expect((await buildWidgetBot({ ...inputs, weekly: week({ noAllowance: true, progress: 0 }) }, NOW)).mood).toBe('neutral');
        const p = await buildWidgetBot({ ...inputs, weekly: undefined }, NOW);
        expect(p.mood).toBe('neutral');
        expect(p.sub).toBe('4 days logged in a row'); // the streak stands in for the days
    });

    it('a spend logged today leans happy; nothing logged for days → sleepy', async () => {
        const today = await buildWidgetBot({ ...inputs, rows: [{ amount: -3, created_at: iso(22, 9) }] }, NOW);
        expect(today.mood).toBe('happy');
        const quiet = await buildWidgetBot({ ...inputs, rows: [{ amount: -3, created_at: iso(18, 9) }] }, NOW);
        expect(quiet.mood).toBe('sleepy');
    });

    it('the line ships translated in the app language', async () => {
        setActiveTranslationLanguage('ar');
        const p = await buildWidgetBot(inputs, NOW);
        const english = BOT_LINES.solon.neutral.find((l) => WIDGET_BOT_TRANSLATIONS.ar?.[l] === p.line);
        expect(english).toBeDefined();
        expect(p.sub).toBe(WIDGET_BOT_TRANSLATIONS.ar?.['{days} days left this week']?.replace('{days}', '5'));
    });
});

describe('writeWidgetBot — encoding, debounce, sign-out', () => {
    // writeWidgetBot reads the real clock: give it a spend from this morning so the
    // bot is awake, whatever day the suite runs.
    const live: WidgetBotInputs = { ...inputs, rows: [{ amount: -3, created_at: new Date().toISOString() }] };

    it('writes ONE JSON STRING under widget_bot_v1 and reloads StashBotWidget', async () => {
        await writeWidgetBot(live);
        expect(setCalls).toHaveLength(1);
        expect(setCalls[0].key).toBe('widget_bot_v1');
        expect(typeof setCalls[0].value).toBe('string');
        expect(lastPayload().v).toBe(1);
        expect(reloadCalls).toEqual(['StashBotWidget']);
    });

    it('skips identical content, writes as soon as the mood changes', async () => {
        await writeWidgetBot(live);
        await writeWidgetBot(live);
        expect(setCalls).toHaveLength(1);
        await writeWidgetBot({ ...live, weekly: week({ left: -1, progress: 0 }) });
        expect(setCalls).toHaveLength(2);
        expect(lastPayload().mood).toBe('shocked');
    });

    it('a character change rewrites', async () => {
        await writeWidgetBot(live);
        mockCharacter = 'wise_shifu';
        await writeWidgetBot(live);
        expect(setCalls).toHaveLength(2);
        expect(lastPayload().character).toBe('wise_shifu');
    });

    it('sign-out clears the key and reloads the widget', () => {
        clearWidgetBot();
        expect(removeCalls).toEqual([WIDGET_BOT_KEY]);
        expect(reloadCalls).toEqual([WIDGET_BOT_KIND]);
    });

    it('a write in flight at sign-out never lands after the wipe', async () => {
        let release!: () => void;
        mockLoad = () => new Promise<void>((resolve) => { release = resolve; });
        const pending = writeWidgetBot(live);
        // Wait until the write is parked on the character load, past its first awaits.
        while (!release) await new Promise((r) => setImmediate(r));
        clearWidgetBot();
        release();
        await pending;
        expect(setCalls).toHaveLength(0);
        expect(removeCalls).toEqual([WIDGET_BOT_KEY]);
    });

    it('after a clear, the same content is written again (debounce reset)', async () => {
        await writeWidgetBot(live);
        clearWidgetBot();
        await writeWidgetBot(live);
        expect(setCalls).toHaveLength(2);
    });
});

describe('wiring', () => {
    const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

    it('sign-out clears the bot next to the money widget', () => {
        expect(read('context', 'AuthContext.tsx')).toMatch(/clearWidgetSnapshot\(\);\s*clearWidgetBot\(\);/);
    });

    it('the dashboard writes the bot right after the money widget, from the same weekly figure', () => {
        const src = read('hooks', 'useDashboardData.ts');
        const snapshot = src.indexOf('void writeWidgetSnapshot({');
        const bot = src.indexOf('void writeWidgetBot({');
        expect(snapshot).toBeGreaterThan(0);
        expect(bot).toBeGreaterThan(snapshot);
        expect(src.slice(bot, bot + 300)).toContain('weekly: sts.weekly');
    });

    it('uses the same App Group and balance-hidden key as the money widget', () => {
        const bot = read('lib', 'widgetBot.ts');
        const snap = read('lib', 'widgetSnapshot.ts');
        expect(bot).toContain("WIDGET_APP_GROUP = 'group.com.ammadd04.stashai'");
        expect(snap).toContain("WIDGET_APP_GROUP = 'group.com.ammadd04.stashai'");
        expect(bot).toContain("BALANCE_HIDDEN_KEY = 'balance_hidden'");
        expect(snap).toContain("BALANCE_HIDDEN_KEY = 'balance_hidden'");
    });
});
