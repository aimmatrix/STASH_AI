// lib/widgetBotMood.ts — what the Stash Bot home screen widget shows.
//
// Pure: the bot's own nudge in, { mood, line, sub, deepLink } out. lib/widgetBot.ts
// gathers the inputs and writes the result to the App Group; Swift only draws it.
//
// The widget says what the dashboard card would say (lib/stashBot/nudges.ts
// pickStashBotNudge), in the bot's own voice and already translated, so the two
// never disagree. The caller picks without the card's caps (no "shown" history):
// a Home Screen tile is a standing state, so "nothing logged today" stays up until
// something is logged rather than rotating away after one look.
//
// MOOD is the picture (targets/widget/Assets.xcassets/bot_stashbot_<mood>, posed
// from the 3D scene by scripts/widget-bot): the card's reaction, with the battery
// winning when it is the story.
//
// PRIVACY. Nudge lines carry names (a bill, a goal, a category), never an amount:
// the same rule the money widget follows when it lists bills in private mode.

import type { StashBotNudge } from './stashBot/nudges';
import type { StashLife } from './stashPet/catalog';

export type BotMood = 'happy' | 'neutral' | 'concerned' | 'shocked' | 'sleepy';

/** The one character the widget has pictures for (bot_stashbot_<mood>). */
export const BOT_CHARACTER = 'stashbot';

/** Where a tap goes when the nudge has no button: the bot's own screen (app/stash.tsx). */
export const BOT_HOME_ROUTE = '/stash';

export function widgetMoodFor(nudge: Pick<StashBotNudge, 'reaction' | 'analyticsKey'>, battery: StashLife): BotMood {
    if (battery === 'critical') return 'shocked'; // "log today or I'm gone"
    if (battery === 'low' || battery === 'glitch') return 'sleepy';
    switch (nudge.reaction) {
        case 'celebrate':
        case 'wave':
        case 'peekIn':
            return 'happy';
        case 'worried':
            return 'concerned';
        case 'sleepy':
            return 'sleepy';
        case 'nudge':
        case 'point':
        default:
            return 'neutral';
    }
}

/** An app route as the widget's URL, in the scheme form app/_layout.tsx handles (stashai:///path). */
export function widgetDeepLink(route: string | undefined): string {
    const r = route && route.startsWith('/') ? route : BOT_HOME_ROUTE;
    return `stashai://${r}`;
}

export interface WidgetBotState {
    mood: BotMood;
    line: string;
    sub: string | null;
    deepLink: string;
}

/**
 * The widget's state for a nudge. `sub` (medium tile only) is the bot's mood name,
 * already translated ("Feeling sassy"), or null.
 */
export function widgetBotState(nudge: StashBotNudge, battery: StashLife, moodName: string | null): WidgetBotState {
    return {
        mood: widgetMoodFor(nudge, battery),
        line: nudge.line,
        sub: moodName || null,
        deepLink: widgetDeepLink(nudge.cta?.route),
    };
}
