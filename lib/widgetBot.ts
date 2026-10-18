// lib/widgetBot.ts — the ONLY writer of the Stash Bot home screen widget data.
//
// lib/widgetBotMood.ts decides the mood and the line; this file gathers its
// inputs and stores the result as one JSON string in the App Group
// (group.com.ammadd04.stashai) under WIDGET_BOT_KEY. Swift never formats or
// translates: the line and sub ship translated, in the app-selected language.
//
// Same write discipline as lib/widgetSnapshot.ts: debounced on CONTENT, a reload
// at least once per launch, a generation guard against a write landing after
// sign-out, and an updatedAt touch every few hours so a quiet day stays ahead of
// the Swift side's 48h staleness cutoff.
//
// Privacy: no money figure is ever an input here (only the week's 0–1 ring
// fraction), so none can reach the widget, private widgets on or off. Private
// widgets mask FIGURES; the bot has none, the same reason the money widget keeps
// showing the health score and streak in private mode. The balance eye is
// stronger: the user asked the app to hide their money, so the bot stops
// hinting at how the week is going (lib/widgetBotMood.ts).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { ExtensionStorage } from '@bacons/apple-targets';
import { currentSolonCharacter, loadSolonCharacter } from '../hooks/useSolonCharacter';
import { translateUiString } from './i18n/translationStore';
import { getLoggingStreak } from './loggingStreak';
import { botActivity, botCharacterFor, botState, type BotActivityRow, type BotCharacter, type BotMood } from './widgetBotMood';
import type { WeeklySafeToSpend } from './weeklySafeToSpend';

export const WIDGET_APP_GROUP = 'group.com.ammadd04.stashai';
export const WIDGET_BOT_KEY = 'widget_bot_v1';
export const WIDGET_BOT_KIND = 'StashBotWidget';
/** The Solon chat (app/assistant/[id].tsx with id=solon), in the scheme form app/_layout.tsx uses. */
export const WIDGET_BOT_DEEP_LINK = 'stashai:///assistant/solon';

/** Mirror of BalanceHeader's BALANCE_HIDDEN_KEY (as in lib/widgetSnapshot.ts). */
const BALANCE_HIDDEN_KEY = 'balance_hidden';

const STALENESS_TOUCH_MS = 6 * 3600_000;
let lastContentKey: string | null = null;
let lastWriteAt = 0;
/** Bumped by clearWidgetBot: a write that started before sign-out must not land after the wipe. */
let writeGeneration = 0;
// After an app or extension update WidgetKit may hold a timeline built by the
// old binary, so reload once per launch even when the content is unchanged.
let reloadedThisLaunch = false;

export interface WidgetBotInputs {
    userId: string;
    /** The hero's weekly figure; only its ring fraction and days are read. */
    weekly?: WeeklySafeToSpend | null;
    /** Rows the dashboard already fetched, for "logged today" and the last activity. */
    rows: readonly BotActivityRow[];
}

export interface WidgetBotPayload {
    v: 1;
    character: BotCharacter;
    mood: BotMood;
    line: string;
    sub: string | null;
    deepLink: string;
    updatedAt: number;
}

/** Build the record the Swift side reads. Exported for tests. */
export async function buildWidgetBot(inputs: WidgetBotInputs, now: Date = new Date()): Promise<WidgetBotPayload> {
    let balanceHidden = false;
    try {
        balanceHidden = (await AsyncStorage.getItem(BALANCE_HIDDEN_KEY)) === 'true';
    } catch { /* treat as visible */ }

    let streakDays = 0;
    try {
        streakDays = await getLoggingStreak(inputs.userId);
    } catch { /* streak stays 0 */ }

    // Loaded once per user and shared with the chat header; a failed read is Solon.
    try {
        await loadSolonCharacter(inputs.userId);
    } catch { /* default character */ }
    const character = botCharacterFor(currentSolonCharacter(inputs.userId));

    const week = inputs.weekly && !inputs.weekly.noAllowance ? inputs.weekly : null;
    const { mood, line, sub } = botState({
        character,
        weekProgress: week ? week.progress : null,
        weekDaysLeft: week ? week.daysLeft : null,
        weekEndsAtPayday: week?.endsAtPayday ?? false,
        ...botActivity(inputs.rows, now),
        balanceHidden,
        streakDays,
        now,
    }, translateUiString);

    return { v: 1, character, mood, line, sub, deepLink: WIDGET_BOT_DEEP_LINK, updatedAt: now.getTime() };
}

/** Write + reload, iOS only, best-effort, content-debounced. */
export async function writeWidgetBot(inputs: WidgetBotInputs): Promise<void> {
    if (Platform.OS !== 'ios') return;
    const generation = writeGeneration;
    try {
        const payload = await buildWidgetBot(inputs);
        if (generation !== writeGeneration) return;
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

/** Sign-out: remove the bot so the previous account's character and mood never linger. */
export function clearWidgetBot(): void {
    if (Platform.OS !== 'ios') return;
    try {
        writeGeneration++;
        const storage = new ExtensionStorage(WIDGET_APP_GROUP);
        storage.remove(WIDGET_BOT_KEY);
        ExtensionStorage.reloadWidget(WIDGET_BOT_KIND);
        lastContentKey = null;
        lastWriteAt = 0;
    } catch { /* best-effort */ }
}
