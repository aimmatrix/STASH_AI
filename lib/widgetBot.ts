// lib/widgetBot.ts — the ONLY writer of the Stash Bot home screen widget data.
//
// The widget shows the user's Stash Bot saying what its dashboard card would say:
// the same nudge (lib/stashBot/nudges.ts), from the same caches
// (lib/stashBot/nudgeSources.ts), in the bot's own voice. lib/widgetBotMood.ts maps
// it to a picture and a tap target; this file stores it as one JSON string in the
// App Group (group.com.ammadd04.stashai) under WIDGET_BOT_KEY. Swift never formats
// or translates.
//
// Pro only, like the bot itself (lib/stashBot/access.ts): hooks/useStashBotHomeWidget
// calls writeWidgetBot only for a viewer who can use Stash Bot and clearWidgetBot for
// one who cannot, so a lapsed subscription takes the bot off the Home Screen too. No
// key = the widget's plain "Open Stash" tile. A bot with no pet yet, or one that has
// died, also clears: there is nothing alive to show.
//
// Same write discipline as lib/widgetSnapshot.ts: debounced on CONTENT, a reload at
// least once per launch, a generation guard against a write landing after sign-out or
// a lost entitlement, and an updatedAt touch every few hours so a quiet day stays ahead
// of the Swift side's 48h staleness cutoff.
//
// Privacy: nudge lines name a bill, goal or category, never an amount. With the
// balance eye closed the budgets are left out, so the bot doesn't hint at spending
// the user asked the app to hide.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { ExtensionStorage } from '@bacons/apple-targets';
import { getActiveTranslationLanguage, translateUiString } from './i18n/translationStore';
import { getLoggingStreak } from './loggingStreak';
import { readNudgeCaches } from './stashBot/nudgeSources';
import { EMPTY_NUDGE_HISTORY, pickStashBotNudge } from './stashBot/nudges';
import { MOOD_NAMES } from './stashBot/words';
import { BOT_CHARACTER, widgetBotState, type BotMood } from './widgetBotMood';
import { seedFromString } from '../supabase/functions/_shared/stashBotMind';

export const WIDGET_APP_GROUP = 'group.com.ammadd04.stashai';
export const WIDGET_BOT_KEY = 'widget_bot_v1';
export const WIDGET_BOT_KIND = 'StashBotWidget';

/** Mirror of BalanceHeader's BALANCE_HIDDEN_KEY (as in lib/widgetSnapshot.ts). */
const BALANCE_HIDDEN_KEY = 'balance_hidden';

const STALENESS_TOUCH_MS = 6 * 3600_000;
let lastContentKey: string | null = null;
let lastWriteAt = 0;
/** Bumped by clearWidgetBot: a write that started before a clear must not land after it. */
let writeGeneration = 0;
// After an app or extension update WidgetKit may hold a timeline built by the
// old binary, so reload once per launch even when the content is unchanged.
let reloadedThisLaunch = false;

export interface WidgetBotInputs {
    userId: string;
    /** The dashboard's weekly category budgets, for the "over budget" nudge. */
    budgets?: readonly { category: string; spent: number; limit: number }[];
    /** Open goals, for the "nearly there" nudge. */
    goals?: readonly { id: string; name: string; current: number; target: number }[];
}

export interface WidgetBotPayload {
    v: 1;
    character: typeof BOT_CHARACTER;
    mood: BotMood;
    line: string;
    sub: string | null;
    deepLink: string;
    updatedAt: number;
}

/** The record the Swift side reads, or null when there is no living bot to show. Exported for tests. */
export async function buildWidgetBot(inputs: WidgetBotInputs, now: Date = new Date()): Promise<WidgetBotPayload | null> {
    const { pet, seed, mood, bills } = await readNudgeCaches(inputs.userId);
    if (!pet || pet.dead || pet.life === 'dead') return null;

    let balanceHidden = false;
    try {
        balanceHidden = (await AsyncStorage.getItem(BALANCE_HIDDEN_KEY)) === 'true';
    } catch { /* treat as visible */ }

    let streakDays = 0;
    try {
        streakDays = await getLoggingStreak(inputs.userId);
    } catch { /* streak stays 0 */ }

    const language = getActiveTranslationLanguage();
    const nudge = pickStashBotNudge({
        now,
        alive: true,
        seed: seed ?? seedFromString(`${inputs.userId}:${(pet.reboots ?? 0) + 1}`), // useStashBotNudge's fallback
        mood,
        loggedToday: pet.loggedToday === true,
        battery: pet.life,
        daysSinceLog: pet.daysSinceLog,
        bills,
        budgets: balanceHidden ? undefined : inputs.budgets,
        goals: inputs.goals,
        streakDays,
        // No caps: the tile is a standing state, not a one-off card (lib/widgetBotMood.ts).
        history: EMPTY_NUDGE_HISTORY,
        language,
    });
    if (!nudge) return null;

    const moodName = mood && MOOD_NAMES[mood] ? translateUiString(MOOD_NAMES[mood], language) : null;
    const state = widgetBotState(nudge, pet.life, moodName);
    return { v: 1, character: BOT_CHARACTER, ...state, updatedAt: now.getTime() };
}

/** Write + reload, iOS only, best-effort, content-debounced. Call only for a viewer who can use Stash Bot. */
export async function writeWidgetBot(inputs: WidgetBotInputs): Promise<void> {
    if (Platform.OS !== 'ios') return;
    const generation = writeGeneration;
    try {
        const payload = await buildWidgetBot(inputs);
        if (generation !== writeGeneration) return;
        if (!payload) {
            clearWidgetBot();
            return;
        }
        const { updatedAt: _touched, ...content } = payload;
        const contentKey = JSON.stringify(content);
        const now = Date.now();
        if (contentKey === lastContentKey && now - lastWriteAt < STALENESS_TOUCH_MS) {
            if (!reloadedThisLaunch) {
                reloadedThisLaunch = true;
                ExtensionStorage.reloadWidget(WIDGET_BOT_KIND);
            }
            return;
        }
        reloadedThisLaunch = true;
        lastContentKey = contentKey;
        lastWriteAt = now;
        // ONE JSON STRING: Swift reads string(forKey:) and parses (widgetSnapshot P0-1).
        const storage = new ExtensionStorage(WIDGET_APP_GROUP);
        storage.set(WIDGET_BOT_KEY, JSON.stringify(payload));
        ExtensionStorage.reloadWidget(WIDGET_BOT_KIND);
    } catch {
        // Widgets are a mirror, never a dependency.
    }
}

/** Sign-out, a lost entitlement, or no living bot: take the bot off the Home Screen. */
export function clearWidgetBot(): void {
    if (Platform.OS !== 'ios') return;
    try {
        writeGeneration++;
        const hadContent = lastContentKey !== null;
        lastContentKey = null;
        lastWriteAt = 0;
        const storage = new ExtensionStorage(WIDGET_APP_GROUP);
        storage.remove(WIDGET_BOT_KEY);
        // Reload when something was showing, and once per launch (a previous run may have left a bot).
        if (hadContent || !reloadedThisLaunch) {
            reloadedThisLaunch = true;
            ExtensionStorage.reloadWidget(WIDGET_BOT_KIND);
        }
    } catch { /* best-effort */ }
}
