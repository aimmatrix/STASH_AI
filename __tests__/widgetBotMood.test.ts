import fs from 'fs';
import path from 'path';

import { BOT_CHARACTER, BOT_HOME_ROUTE, widgetBotState, widgetDeepLink, widgetMoodFor, type BotMood } from '../lib/widgetBotMood';
import type { StashBotNudge, StashBotReaction } from '../lib/stashBot/nudges';
import type { BotMood as MindMood } from '../supabase/functions/_shared/stashBotMind';

const nudge = (reaction: StashBotReaction, route?: string): StashBotNudge => ({
    id: 'x', reaction, line: 'Hi.', analyticsKey: 'hello', ...(route ? { cta: { label: 'Go', route } } : {}),
});

describe('widgetMoodFor', () => {
    it.each<[StashBotReaction, BotMood]>([
        ['celebrate', 'happy'],
        ['wave', 'happy'],
        ['peekIn', 'happy'],
        ['worried', 'concerned'],
        ['sleepy', 'neutral'], // late night: the widget puts the bot to bed by the clock
        ['nudge', 'neutral'],
        ['point', 'neutral'],
    ])('a %s reaction shows the %s picture', (reaction, mood) => {
        expect(widgetMoodFor(nudge(reaction), 'ok')).toBe(mood);
    });

    it.each<[MindMood, BotMood]>([
        ['sulking', 'angry'],
        ['cold', 'angry'],
        ['hurt', 'concerned'],
        ['clingy', 'concerned'],
        ['scared', 'shocked'],
        ['adoring', 'happy'],
        ['happy', 'happy'],
        ['sassy', 'neutral'],
        ['chill', 'neutral'],
    ])('a %s bot shows the %s picture', (mind, mood) => {
        expect(widgetMoodFor(nudge('nudge'), 'ok', mind)).toBe(mood);
    });

    it('a cross bot stays cross through a cheerful nudge, and a worried nudge outranks a happy mood', () => {
        expect(widgetMoodFor(nudge('celebrate'), 'ok', 'sulking')).toBe('angry');
        expect(widgetMoodFor(nudge('worried'), 'ok', 'happy')).toBe('concerned');
    });

    it('the battery wins when it is the story', () => {
        expect(widgetMoodFor(nudge('wave'), 'critical', 'adoring')).toBe('shocked');
        expect(widgetMoodFor(nudge('wave'), 'low', 'sulking')).toBe('sleepy');
        expect(widgetMoodFor(nudge('celebrate'), 'critical')).toBe('shocked');
        expect(widgetMoodFor(nudge('wave'), 'low')).toBe('sleepy');
        expect(widgetMoodFor(nudge('wave'), 'glitch')).toBe('sleepy');
    });
});

describe('widgetDeepLink', () => {
    it('turns an app route into the stashai:/// form, query kept', () => {
        expect(widgetDeepLink('/scan-expenses?from=log')).toBe('stashai:///scan-expenses?from=log');
        expect(widgetDeepLink('/goals/g-1')).toBe('stashai:///goals/g-1');
    });

    it('no button → the bot\'s own screen, which exists in app/', () => {
        expect(widgetDeepLink(undefined)).toBe('stashai:///stash');
        expect(widgetDeepLink('nonsense')).toBe('stashai:///stash');
        expect(fs.existsSync(path.join(__dirname, '..', 'app', `${BOT_HOME_ROUTE.slice(1)}.tsx`))).toBe(true);
    });
});

describe('widgetBotState', () => {
    it('carries the nudge line as is and the mood name as the sub', () => {
        expect(widgetBotState(nudge('worried', '/audit'), 'ok', 'Feeling sassy')).toEqual({
            mood: 'concerned', line: 'Hi.', sub: 'Feeling sassy', deepLink: 'stashai:///audit',
        });
        expect(widgetBotState(nudge('wave'), 'ok', null).sub).toBeNull();
    });

    it('the one character has a picture for every mood', () => {
        const assets = path.join(__dirname, '..', 'targets', 'widget', 'Assets.xcassets');
        for (const mood of ['happy', 'neutral', 'concerned', 'shocked', 'sleepy']) {
            const dir = path.join(assets, `bot_${BOT_CHARACTER}_${mood}.imageset`);
            const contents = JSON.parse(fs.readFileSync(path.join(dir, 'Contents.json'), 'utf8'));
            for (const img of contents.images) expect(fs.existsSync(path.join(dir, img.filename))).toBe(true);
        }
    });
});
