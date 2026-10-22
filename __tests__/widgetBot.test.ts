import fs from 'fs';
import path from 'path';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { BOT_CACHE_KEY, PET_CACHE_KEY } from '../lib/stashBot/nudgeSources';
import { NUDGE_LINES } from '../lib/stashBot/nudges';
import { WIDGET_ART_META_KEY } from '../lib/widgetBotArt';
import { WIDGET_LINES } from '../lib/widgetBotLine';
import {
    WIDGET_BOT_KEY,
    WIDGET_BOT_KIND,
    buildWidgetBot,
    clearWidgetBot,
    writeWidgetBot,
    type WidgetBotInputs,
} from '../lib/widgetBot';

// jest.mock calls are hoisted above the imports. A deferrable streak lets the
// clear-while-writing race run.
let mockStreak: () => Promise<number> = async () => 1;
jest.mock('../lib/loggingStreak', () => ({
    getLoggingStreak: jest.fn(() => mockStreak()),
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

const USER = 'user-1';
const NOW = new Date(2026, 5, 22, 12, 0, 0); // Monday noon
const inputs: WidgetBotInputs = { userId: USER };

async function setPet(patch: Record<string, unknown> = {}) {
    await AsyncStorage.setItem(PET_CACHE_KEY + USER, JSON.stringify({
        balance: 40, lifetime: 120, stage: 'teen', look: { colour: 'cloud', led: 'green', face: 'dots', wear: {} },
        dead: false, daysSinceLog: 0, life: 'ok', owned: [], loggedToday: true, goalToday: false, reboots: 0,
        habits: null, earned: 0, events: [], ...patch,
    }));
}
const setMind = (mind: Record<string, unknown>) => AsyncStorage.setItem(BOT_CACHE_KEY + USER, JSON.stringify(mind));
const lastPayload = () => JSON.parse(setCalls[setCalls.length - 1].value as string);
const linesOf = (kind: keyof typeof NUDGE_LINES) => Object.values(NUDGE_LINES[kind]).flat();

beforeEach(async () => {
    mockStreak = async () => 1;
    await AsyncStorage.clear();
    clearWidgetBot(); // resets the module's debounce between tests
    setCalls.length = 0;
    removeCalls.length = 0;
    reloadCalls.length = 0;
});

afterEach(() => setActiveTranslationLanguage('en'));

describe('buildWidgetBot — the shared JSON contract', () => {
    it('has exactly the agreed fields, for the one robot', async () => {
        await setPet();
        await setMind({ seed: 42, feelings: { mood: 'sassy' } });
        const p = await buildWidgetBot(inputs, NOW);
        expect(Object.keys(p!).sort()).toEqual(['character', 'deepLink', 'line', 'lineAsleep', 'lineTired', 'mood', 'stage', 'sub', 'updatedAt', 'v']);
        expect(p).toMatchObject({ v: 1, character: 'stashbot', mood: 'happy', stage: 'teen', sub: 'Feeling sassy', deepLink: 'stashai:///stash' });
        // A quiet good day: the widget says something about THIS user, not the card's generic hello.
        for (const hello of linesOf('hello')) expect(p!.line).not.toBe(hello);
        expect(p!.line).toMatch(/points until|New week|Logged today/);
        expect(p!.lineTired).toBe(WIDGET_LINES.tiredLogged);
        expect(p!.lineAsleep).toBe(WIDGET_LINES.asleep);
        expect(p!.updatedAt).toBe(NOW.getTime());
    });

    it('no pet yet, or a dead bot → nothing to show', async () => {
        expect(await buildWidgetBot(inputs, NOW)).toBeNull();
        await setPet({ dead: true, life: 'dead' });
        expect(await buildWidgetBot(inputs, NOW)).toBeNull();
    });

    it('nothing logged today → the card\'s log nudge, opening quick add', async () => {
        await setPet({ loggedToday: false });
        const p = await buildWidgetBot(inputs, NOW);
        expect(p).toMatchObject({ mood: 'neutral', deepLink: 'stashai:///scan-expenses?from=log' });
        expect(p!.line).toBe(WIDGET_LINES.midday); // noon: what to log from lunch, not the card's generic ask
        expect(p!.lineTired).toBe(WIDGET_LINES.tiredNotLogged);
    });

    it('the battery shows on its face: low → sleepy, critical → shocked', async () => {
        await setPet({ loggedToday: false, life: 'low', daysSinceLog: 3 });
        expect((await buildWidgetBot(inputs, NOW))!.mood).toBe('sleepy');
        await setPet({ loggedToday: false, life: 'critical', daysSinceLog: 5 });
        const p = await buildWidgetBot(inputs, NOW);
        expect(p!.mood).toBe('shocked');
        expect(p!.line).toBe(WIDGET_LINES.midday); // the card's top nudge; the face carries the battery
        await setPet({ loggedToday: true, life: 'critical', daysSinceLog: 0 });
        expect((await buildWidgetBot(inputs, NOW))!.mood).toBe('shocked');
    });

    it('over a budget → concerned, names the category but never an amount', async () => {
        await setPet();
        const p = await buildWidgetBot({ ...inputs, budgets: [{ category: 'Groceries', spent: 123.45, limit: 80 }] }, NOW);
        expect(p).toMatchObject({ mood: 'concerned', deepLink: 'stashai:///audit' });
        const json = JSON.stringify(p);
        expect(json).toContain('Groceries');
        for (const figure of ['123', '45', '80', '£']) expect(json).not.toContain(figure);
    });

    it('the balance eye closed: no hint about budgets', async () => {
        await setPet();
        await AsyncStorage.setItem('balance_hidden', 'true');
        const p = await buildWidgetBot({ ...inputs, budgets: [{ category: 'Groceries', spent: 123.45, limit: 80 }] }, NOW);
        expect(p!.mood).toBe('happy');
        expect(JSON.stringify(p)).not.toContain('Groceries');
    });

    it('ignores the card\'s caps: the tile keeps the top nudge after the card has shown it', async () => {
        await setPet({ loggedToday: false });
        await AsyncStorage.setItem(`stash_bot_nudges_v1:${USER}`, JSON.stringify({ shown: [{ id: 'log_today', at: NOW.getTime() - 60_000 }], tapped: [] }));
        expect((await buildWidgetBot(inputs, NOW))!.line).toBe(WIDGET_LINES.midday);
    });

    it('the same bot always says the same line', async () => {
        await setPet();
        await setMind({ seed: 7 });
        const a = await buildWidgetBot(inputs, NOW);
        const b = await buildWidgetBot(inputs, new Date(NOW.getTime() + 3600_000));
        expect(a!.line).toBe(b!.line);
    });

    it('the line and sub ship translated in the app language', async () => {
        await setPet();
        await setMind({ seed: 42, feelings: { mood: 'sassy' } });
        const english = await buildWidgetBot(inputs, NOW);
        setActiveTranslationLanguage('es');
        const p = await buildWidgetBot(inputs, NOW);
        expect(p!.line).toBe(translateUiString(english!.line, 'es'));
        expect(p!.sub).toBe(translateUiString('Feeling sassy', 'es'));
        expect(p!.line).not.toBe(english!.line);
    });
});

describe('writeWidgetBot — encoding, debounce, clearing', () => {
    it('writes ONE JSON STRING under widget_bot_v1 and reloads StashBotWidget', async () => {
        await setPet();
        await writeWidgetBot(inputs);
        expect(setCalls).toHaveLength(1);
        expect(setCalls[0].key).toBe('widget_bot_v1');
        expect(typeof setCalls[0].value).toBe('string');
        expect(lastPayload()).toMatchObject({ v: 1, character: 'stashbot' });
        expect(reloadCalls).toEqual(['StashBotWidget']);
    });

    it('skips identical content, writes as soon as the nudge changes', async () => {
        await setPet();
        await writeWidgetBot(inputs);
        await writeWidgetBot(inputs);
        expect(setCalls).toHaveLength(1);
        await setPet({ loggedToday: false, life: 'critical', daysSinceLog: 5 });
        await writeWidgetBot(inputs);
        expect(setCalls).toHaveLength(2);
        expect(lastPayload().mood).toBe('shocked');
    });

    it('the bot dying takes it off the Home Screen', async () => {
        await setPet();
        await writeWidgetBot(inputs);
        await setPet({ dead: true, life: 'dead' });
        await writeWidgetBot(inputs);
        expect(setCalls).toHaveLength(1);
        expect(removeCalls).toEqual([WIDGET_BOT_KEY, WIDGET_ART_META_KEY]);
        expect(reloadCalls).toEqual([WIDGET_BOT_KIND, WIDGET_BOT_KIND]);
    });

    it('clear removes the key; reloads only when something was showing', async () => {
        clearWidgetBot(); // nothing written since the last clear
        expect(removeCalls).toEqual([WIDGET_BOT_KEY, WIDGET_ART_META_KEY]);
        expect(reloadCalls).toEqual([]);
        await setPet();
        await writeWidgetBot(inputs);
        clearWidgetBot();
        expect(reloadCalls).toEqual([WIDGET_BOT_KIND, WIDGET_BOT_KIND]);
    });

    it('a write in flight at a clear (sign-out, lost Pro) never lands after it', async () => {
        await setPet();
        let release!: (n: number) => void;
        mockStreak = () => new Promise<number>((resolve) => { release = resolve; });
        const pending = writeWidgetBot(inputs);
        while (!release) await new Promise((r) => setImmediate(r));
        clearWidgetBot();
        release(1);
        await pending;
        expect(setCalls).toHaveLength(0);
    });

    it('after a clear, the same content is written again (debounce reset)', async () => {
        await setPet();
        await writeWidgetBot(inputs);
        clearWidgetBot();
        await writeWidgetBot(inputs);
        expect(setCalls).toHaveLength(2);
    });
});

describe('wiring', () => {
    const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

    it('sign-out clears the bot next to the money widget', () => {
        expect(read('context', 'AuthContext.tsx')).toMatch(/clearWidgetSnapshot\(\);\s*clearWidgetBot\(\);/);
    });

    it('Pro only, like the bot: the dashboard hook writes for allowed viewers and clears for the rest', () => {
        const hook = read('hooks', 'useStashBotHomeWidget.ts');
        expect(hook).toContain('canUseStashBot({ isPro: viewerIsPro, proStatusLoading, isDemo: STASH_PET_DEMO })');
        expect(hook).toMatch(/if \(allowed\) void writeWidgetBot\(/);
        expect(hook).toMatch(/else if \(!proStatusLoading\) clearWidgetBot\(\);/);
        expect(read('app', '(tabs)', 'index.tsx')).toContain('useStashBotHomeWidget({ budgets: data?.categoryBudgets, goals });');
    });

    it('only the Pro-gated hook writes: the dashboard data hook no longer does', () => {
        expect(read('hooks', 'useDashboardData.ts')).not.toContain('writeWidgetBot');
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
