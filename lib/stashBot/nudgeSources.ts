// What a Stash Bot nudge is picked from, read from this phone's caches: the pet
// (useStashPet), the bot's mind (useStashBot) and the dashboard's bills tile. Shared by
// the dashboard card (hooks/useStashBotNudge.ts) and the Home Screen widget
// (lib/widgetBot.ts) so both read the same state the same way. Read only.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BotMood } from '../../supabase/functions/_shared/stashBotMind';
import type { CashflowSummary } from '../../hooks/useCashflowSummary';
import type { StashPetState } from '../stashPet/api';
import { getCachedTile } from '../tileCache';

/** Mirrors of the keys useStashPet and useStashBot cache under (read here, never written). */
export const PET_CACHE_KEY = 'stash_pet_state_v1:';
export const BOT_CACHE_KEY = 'stash_bot_mind_v1:';
/** The dashboard's cashflow tile older than this says nothing reliable about tomorrow. */
const BILLS_MAX_AGE_MS = 24 * 3600_000;

export interface NudgeCaches {
    pet: StashPetState | null;
    seed: number | null;
    mood: BotMood | null;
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

async function readBills(userId: string): Promise<NudgeCaches['bills']> {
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

export async function readNudgeCaches(userId: string): Promise<NudgeCaches> {
    const [pet, mind, bills] = await Promise.all([
        readJson(PET_CACHE_KEY + userId),
        readJson(BOT_CACHE_KEY + userId),
        readBills(userId),
    ]);
    const feelings = mind?.feelings as { mood?: unknown } | undefined;
    return {
        pet: pet as StashPetState | null,
        seed: typeof mind?.seed === 'number' ? mind.seed : null,
        mood: typeof feelings?.mood === 'string' ? (feelings.mood as BotMood) : null,
        bills,
    };
}
