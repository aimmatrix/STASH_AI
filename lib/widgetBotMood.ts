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
// MOOD is how the bot feels, and so which picture the widget draws: the battery wins when it is
// the story, then the bot's own mood (cross with you, hurt, delighted), then what the nudge is
// about. The widget (targets/widget/StashBotWidget.swift) then adds the time of day itself:
// tired in the late evening, asleep through the night. The pictures are the user's own bot,
// photographed on the phone in every pose (lib/widgetBotArt.ts); until those exist the widget
// draws the bundled default (targets/widget/Assets.xcassets/bot_stashbot_<mood>, posed from the
// 3D scene by scripts/widget-bot).
//
// PRIVACY. Nudge lines carry names (a bill, a goal, a category), never an amount:
// the same rule the money widget follows when it lists bills in private mode.

import type { BotMood as MindMood } from '../supabase/functions/_shared/stashBotMind';
import type { StashBotNudge } from './stashBot/nudges';
import type { StashLife } from './stashPet/catalog';

/** 'concerned' is the sad picture (the name predates the others, and an installed widget reads it). */
export type BotMood = 'happy' | 'neutral' | 'concerned' | 'angry' | 'shocked' | 'sleepy';

/** The one character the widget has pictures for (bot_stashbot_<mood>). */
export const BOT_CHARACTER = 'stashbot';

/** Where a tap goes when the nudge has no button: the bot's own screen (app/stash.tsx). */
export const BOT_HOME_ROUTE = '/stash';

export function widgetMoodFor(
    nudge: Pick<StashBotNudge, 'reaction' | 'analyticsKey'>,
    battery: StashLife,
    mind?: MindMood | null,
): BotMood {
    if (battery === 'critical') return 'shocked'; // "log today or I'm gone"
    if (battery === 'low' || battery === 'glitch') return 'sleepy';
    if (mind === 'scared') return 'shocked';
    if (mind === 'sulking' || mind === 'cold') return 'angry'; // cross with you
    if (mind === 'hurt' || mind === 'clingy' || nudge.reaction === 'worried') return 'concerned';
    if (mind === 'adoring' || mind === 'happy') return 'happy';
    switch (nudge.reaction) {
        case 'celebrate':
        case 'wave':
        case 'peekIn':
            return 'happy';
        case 'sleepy': // late night: the widget itself puts the bot to bed by the clock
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
 * already translated ("Feeling sassy"), or null. `mind` is the bot's own mood (useStashBot).
 */
export function widgetBotState(nudge: StashBotNudge, battery: StashLife, moodName: string | null, mind?: MindMood | null): WidgetBotState {
    return {
        mood: widgetMoodFor(nudge, battery, mind),
        line: nudge.line,
        sub: moodName || null,
        deepLink: widgetDeepLink(nudge.cta?.route),
    };
}
