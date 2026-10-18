// Stash Bot's dashboard nudge: which one to show, and recording that it was seen or tapped.
//
// The choice itself is pure (lib/stashBot/nudges.ts). This hook only gathers what it
// needs without fetching anything the dashboard does not already fetch:
//   - the pet (battery, logged today, dead): the caller's useStashPet state, else this
//     user's cached pet. Never a second useStashPet: two syncs race for the same payout
//     and the card would miss its celebration.
//   - the bot's soul seed and mood: the caller's useStashBot, else its cached mind. Never
//     a second useStashBot: that would make its own AI calls on focus.
//   - goals from the shared GoalsProvider, the streak from lib/loggingStreak.ts, bills
//     from the dashboard's cached cashflow tile, budgets only when the caller passes them.
// History and `now` are read when the screen comes into focus, so the nudge stays put
// while it is on screen instead of being capped away by its own markShown.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAuth } from '../context/AuthContext';
import { emit } from '../lib/analytics';
import { getActiveTranslationLanguage, subscribeActiveLanguage } from '../lib/i18n/translationStore';
import { getLoggingStreak } from '../lib/loggingStreak';
import { loadNudgeHistory, recordNudge } from '../lib/stashBot/nudgeHistory';
import { EMPTY_NUDGE_HISTORY, pickStashBotNudge, type NudgeHistory, type StashBotNudge } from '../lib/stashBot/nudges';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';
import type { StashPetState } from '../lib/stashPet/api';
import { getCachedTile } from '../lib/tileCache';
import { seedFromString, type BotMood } from '../supabase/functions/_shared/stashBotMind';
import type { CashflowSummary } from './useCashflowSummary';
import { useGoals } from './useGoals';

export type { StashBotNudge, StashBotReaction } from '../lib/stashBot/nudges';

/** Mirrors of the keys useStashPet and useStashBot cache under (read here, never written). */
const PET_CACHE_KEY = 'stash_pet_state_v1:';
const BOT_CACHE_KEY = 'stash_bot_mind_v1:';
/** The dashboard's cashflow tile older than this says nothing reliable about tomorrow. */
const BILLS_MAX_AGE_MS = 24 * 3600_000;

/** What the card already has. Anything left out is read from this phone's caches. */
export interface StashBotNudgeSources {
    /** useStashPet().state; null while it loads (no nudge yet). */
    pet?: StashPetState | null;
    /** useStashBot().soul?.seed and .feelings?.mood. */
    seed?: number | null;
    mood?: BotMood | null;
    /** The dashboard's categoryBudgets (weekly spent and limit). */
    budgets?: readonly { category: string; spent: number; limit: number }[];
}

interface Snapshot {
    userId: string;
    at: number;
    history: NudgeHistory;
    pet: StashPetState | null;
    seed: number | null;
    mood: BotMood | null;
    streakDays: number;
    bills: { id: string; name: string; due: string }[];
}

async function readJson(key: string): Promise<Record<string, unknown> | null> {
    try {
        const raw = await AsyncStorage.getItem(key);
        const v = raw ? JSON.parse(raw) : null;
        return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
    } catch {
        return null;
    }
}

async function readBills(userId: string): Promise<Snapshot['bills']> {
    try {
        const hit = await getCachedTile<CashflowSummary>('cashflow-summary', userId);
        if (!hit || hit.ageMs > BILLS_MAX_AGE_MS) return [];
        return (hit.data.subscriptions?.dueThisCycle ?? [])
            .filter((d) => d && typeof d.name === 'string' && typeof d.nextBillingDate === 'string' && d.amountMinor > 0)
            .map((d) => ({ id: String(d.id), name: d.name, due: d.nextBillingDate }));
    } catch {
        return [];
    }
}

export function useStashBotNudge(from: StashBotNudgeSources = {}): { nudge: StashBotNudge | null; markShown(): void; markTapped(): void } {
    const { user } = useAuth();
    const userId = user?.id ?? (STASH_PET_DEMO ? 'demo' : null);
    const { goals } = useGoals();
    const language = useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
    const [snap, setSnap] = useState<Snapshot | null>(null);
    const shownThisVisit = useRef(new Set<string>());
    const owner = useRef(userId);
    owner.current = userId;

    useFocusEffect(useCallback(() => {
        let alive = true;
        shownThisVisit.current = new Set();
        if (!userId) { setSnap(null); return; }
        const at = Date.now();
        (async () => {
            const [history, pet, mind, streakDays, bills] = await Promise.all([
                loadNudgeHistory(userId, at),
                readJson(PET_CACHE_KEY + userId),
                readJson(BOT_CACHE_KEY + userId),
                getLoggingStreak(userId),
                readBills(userId),
            ]);
            if (!alive || owner.current !== userId) return;
            const feelings = mind?.feelings as { mood?: unknown } | undefined;
            setSnap({
                userId,
                at,
                history,
                pet: pet as StashPetState | null,
                seed: typeof mind?.seed === 'number' ? mind.seed : null,
                mood: typeof feelings?.mood === 'string' ? (feelings.mood as BotMood) : null,
                streakDays,
                bills,
            });
        })();
        return () => { alive = false; };
    }, [userId]));

    const pet = from.pet !== undefined ? from.pet : snap?.pet ?? null;
    const nudge = useMemo(() => {
        if (!snap || snap.userId !== userId || !pet) return null;
        const seed = from.seed ?? snap.seed ?? seedFromString(`${userId}:${(pet.reboots ?? 0) + 1}`);
        return pickStashBotNudge({
            now: new Date(snap.at),
            alive: !pet.dead,
            seed,
            mood: from.mood ?? snap.mood,
            loggedToday: pet.loggedToday === true,
            battery: pet.life,
            daysSinceLog: pet.daysSinceLog,
            bills: snap.bills,
            budgets: from.budgets,
            goals: goals
                .filter((g) => !g.completed_at)
                .map((g) => ({ id: g.id, name: g.name, current: Number(g.current_amount) || 0, target: Number(g.target_amount) || 0 })),
            streakDays: snap.streakDays,
            history: snap.history ?? EMPTY_NUDGE_HISTORY,
            language,
        });
    }, [snap, userId, pet, from.seed, from.mood, from.budgets, goals, language]);

    const markShown = useCallback(() => {
        if (!nudge || !userId || shownThisVisit.current.has(nudge.id)) return;
        shownThisVisit.current.add(nudge.id);
        void recordNudge(userId, 'shown', nudge.id, Date.now());
        emit('stash_bot_nudge_shown', { nudge: nudge.analyticsKey, reaction: nudge.reaction });
    }, [nudge, userId]);

    const markTapped = useCallback(() => {
        if (!nudge || !userId) return;
        void recordNudge(userId, 'tapped', nudge.id, Date.now());
        emit('stash_bot_nudge_tapped', { nudge: nudge.analyticsKey, reaction: nudge.reaction });
    }, [nudge, userId]);

    return { nudge, markShown, markTapped };
}
