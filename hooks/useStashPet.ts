// Stash, the money pet: state for the Stash screen.
//
// Paints from the last known state at once (AsyncStorage, per user), then asks
// the server (stash_pet_sync) every time the screen comes into focus, which is
// when logged spending turns into points and the battery recharges. Every
// change goes through the server; this hook never edits a balance itself.
// Pro users also collect their daily +5 here (stash_pet_pro_daily); the app
// collects it on open too (hooks/useStashProDaily.ts), so here it is usually
// already in and only marks the earn row done.
// Goals (lib/stashPet/goals.ts) come with every sync: today's goal and the week's,
// paid by the server once each is done. A pat or a new outfit is claimed from here.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import {
    buyStashItem,
    claimProDaily,
    fetchStashGoals,
    fetchStashPrices,
    rebootStashPet,
    saveStashLook,
    stashGym,
    type GymFailure,
    syncStashPet,
    type BuyFailure,
    type StashPetError,
    type StashPetState,
} from '../lib/stashPet/api';
import { ALL_ITEMS, itemKey, stageForLifetime, type StashLook, type StashStage } from '../lib/stashPet/catalog';
import type { ClaimableGoal, StashGoals } from '../lib/stashPet/goals';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';

import { advanceBodySize, bodySizeDay, bodySizeTarget, readBodySize } from '../lib/stashPet/habits';
import { STASH_GOALS_TILE } from '../lib/screenSeedKeys';
import { peekCachedTile, setCachedTile } from '../lib/tileCache';

const CACHE_PREFIX = 'stash_pet_state_v1:';

// The last state per user, in memory (lib/screenSeeds.ts), so the screen's first
// paint is the real thing: reading storage after mount showed a spinner and 0 Stash
// Bucks while the screen slid in, then swapped the whole panel underneath it.
const petSeeds = new Map<string, StashPetState>();

/** A saved state as it should come back: a payout that was saved was already celebrated. */
function restoreSaved(cached: StashPetState): StashPetState {
    const bodySize = readBodySize(cached.bodySize) ?? (cached.habits ? advanceBodySize(undefined, bodySizeTarget(cached.habits), bodySizeDay()) : undefined);
    return { ...cached, bodySize, earned: 0, events: [], created: false };
}

export async function primeStashPet(userId: string): Promise<void> {
    if (petSeeds.has(userId)) return;
    try {
        const raw = await AsyncStorage.getItem(CACHE_PREFIX + userId);
        if (raw && !petSeeds.has(userId)) petSeeds.set(userId, restoreSaved(JSON.parse(raw) as StashPetState));
    } catch { /* a bad cache just means a slower first paint */ }
}

export function __resetStashPetSeedsForTests(): void {
    petSeeds.clear();
}

/** Today's goals as last read. Yesterday's are not worth showing: the goal changes every day. */
function seedGoals(userId: string | null): StashGoals | null {
    const hit = peekCachedTile<StashGoals>(STASH_GOALS_TILE, userId);
    if (!hit) return null;
    return new Date(Date.now() - hit.ageMs).toDateString() === new Date().toDateString() ? hit.data : null;
}

export interface StashPrice { price: number; minStage: StashStage }

const DEFAULT_PRICES: Map<string, StashPrice> = new Map(ALL_ITEMS.map((i) => [itemKey(i), { price: i.price, minStage: i.minStage }]));

export function useStashPet() {
    const { user } = useAuth();
    const { viewerIsPro } = useProStatus();
    const isPro = viewerIsPro || STASH_PET_DEMO;
    // The dev-only demo (lib/stashPet/demoServer.ts) runs without an account.
    const userId = user?.id ?? (STASH_PET_DEMO ? 'demo' : null);
    const [state, setState] = useState<StashPetState | null>(() => (userId ? petSeeds.get(userId) ?? null : null));
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<StashPetError | null>(null);
    const [prices, setPrices] = useState<Map<string, StashPrice>>(DEFAULT_PRICES);
    /** Today's goal and the week's (null until stash_pet_goals is live, or while offline). */
    const [goals, setGoalsState] = useState<StashGoals | null>(() => seedGoals(userId));
    const goalsRef = useRef<StashGoals | null>(goals);
    const setGoals = useCallback((next: StashGoals | null) => {
        setGoalsState(next);
        // A payout that was saved has been paid: it must not celebrate again.
        if (next && userId) setCachedTile<StashGoals>(STASH_GOALS_TILE, userId, { ...next, earned: 0 });
    }, [userId]);
    /** The state before the latest sync, so the screen can celebrate what changed. */
    const [previous, setPrevious] = useState<StashPetState | null>(null);
    const stateRef = useRef<StashPetState | null>(null);
    stateRef.current = state;
    const inFlight = useRef<string | null>(null);
    const cacheReady = useRef<Promise<void>>(Promise.resolve());
    const owner = useRef(userId);
    owner.current = userId;

    const commit = useCallback((next: StashPetState, workedOut = false) => {
        if (owner.current !== userId) return;
        const prev = stateRef.current;
        const advanced = next.stage === 'baby'
            ? { stage: 0 as const, changedOn: bodySizeDay(next.today) }
            : next.habits ? advanceBodySize(prev?.bodySize, bodySizeTarget(next.habits), bodySizeDay(next.today), workedOut) : prev?.bodySize;
        const bodySize = advanced ? { ...advanced, seenStage: next.stage === 'baby' ? 0 as const : prev?.bodySize?.seenStage ?? prev?.bodySize?.stage ?? 0 as const } : undefined;
        const paced = { ...next, bodySize };
        setPrevious(prev);
        stateRef.current = paced;
        setState(paced);
        setError(null);
        if (userId) {
            petSeeds.set(userId, restoreSaved(paced));
            AsyncStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(paced)).catch(() => {});
        }
    }, [userId]);

    // Paint from cache straight away.
    useEffect(() => {
        let alive = true;
        const seed = userId ? petSeeds.get(userId) ?? null : null;
        const seededGoals = seedGoals(userId);
        stateRef.current = seed;
        setState(seed); setPrevious(null); setLoading(true); setGoalsState(seededGoals); goalsRef.current = seededGoals;
        if (!userId) { setLoading(false); return; }
        if (seed) { cacheReady.current = Promise.resolve(); return; }
        cacheReady.current = AsyncStorage.getItem(CACHE_PREFIX + userId)
            .then((raw) => {
                if (!alive || !raw) return;
                try {
                    const cached = JSON.parse(raw) as StashPetState;
                    // A cached payout was already celebrated.
                    if (!stateRef.current) {
                        const restored = restoreSaved(cached);
                        stateRef.current = restored;
                        setState(restored);
                    }
                } catch { /* a bad cache just means a slower first paint */ }
            })
            .catch(() => {});
        return () => { alive = false; };
    }, [userId]);

    const refresh = useCallback(async () => {
        if (!userId || inFlight.current === userId) return;
        inFlight.current = userId;
        try {
            await cacheReady.current; // Restore the daily size limit before any server response can overwrite it.
            if (owner.current !== userId) return;
            const [r, p] = await Promise.all([syncStashPet(), fetchStashPrices()]);
            if (owner.current !== userId) return;
            if (p && p.size) setPrices(p);
            if (!r.ok) { setError(r.error); return; }
            // After the sync, so the pet exists and the battery clock has run.
            const bonus = isPro ? await claimProDaily() : null;
            const g = await fetchStashGoals();
            if (owner.current !== userId) return;
            let next: StashPetState = r.value;
            if (bonus?.ok) {
                const events = bonus.claimed ? [...r.value.events, { reason: 'pro_daily' as const, points: bonus.points }] : r.value.events;
                next = { ...bonus.state, earned: r.value.earned + (bonus.claimed ? bonus.points : 0), events, created: r.value.created, proToday: true };
            }
            goalsRef.current = g; setGoals(g);
            // One celebration for everything this visit paid: the sync, the Pro bonus and any goal.
            commit(g ? withGoalPayout(next, g, next.earned, next.events) : next);
        } finally {
            if (inFlight.current === userId) inFlight.current = null;
            if (owner.current === userId) setLoading(false);
        }
    }, [userId, commit, isPro, setGoals]);

    useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

    // Acknowledge only after the scene has shown the change. Closing early replays it next visit.
    const acknowledgeSize = useCallback((size: number) => {
        const current = stateRef.current;
        if (!current?.bodySize || current.bodySize.stage !== size || owner.current !== userId) return;
        const seen = { ...current, earned: 0, events: [], created: false, bodySize: { ...current.bodySize, seenStage: current.bodySize.stage } };
        stateRef.current = seen; setPrevious(seen); setState(seen);
        if (userId) {
            petSeeds.set(userId, seen);
            AsyncStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(seen)).catch(() => {});
        }
    }, [userId]);

    /** After something the server can see (a workout), so its goal ticks off at once. */
    const refreshGoals = useCallback(async (claim?: ClaimableGoal) => {
        const g = await fetchStashGoals(claim);
        if (owner.current !== userId || !g) return;
        goalsRef.current = g; setGoals(g);
        const cur = stateRef.current;
        if (cur && g.earned > 0) commit(withGoalPayout(cur, g, 0, []));
    }, [userId, commit, setGoals]);
    // A goal only the phone can see (a pat, a new outfit), when it is today's and not done yet.
    const claimGoal = useCallback(async (goal: ClaimableGoal) => {
        const cur = goalsRef.current;
        if (!cur || cur.today.goal !== goal || cur.today.done) return;
        goalsRef.current = { ...cur, today: { ...cur.today, done: true } }; // once, however many pats
        await refreshGoals(goal);
    }, [refreshGoals]);

    const priceOf = useCallback((key: string) => prices.get(key)?.price ?? 0, [prices]);
    const minStageOf = useCallback((key: string): StashStage => prices.get(key)?.minStage ?? 'baby', [prices]);

    const buy = useCallback(async (key: string): Promise<{ ok: true } | { ok: false; reason: BuyFailure; shortBy?: number }> => {
        const r = await buyStashItem(key);
        if (!r.ok) return r;
        commit({ ...r.state, earned: 0, events: [], created: false });
        return { ok: true };
    }, [commit]);

    const saveLook = useCallback(async (look: StashLook) => {
        const r = await saveStashLook(look);
        if (r.ok) commit({ ...r.value, earned: 0, events: [], created: false });
        return r.ok;
    }, [commit]);

    const gym = useCallback(async (): Promise<{ ok: true } | { ok: false; reason: GymFailure; shortBy?: number }> => {
        const r = await stashGym();
        if (!r.ok) return r;
        commit({ ...r.state, earned: 0, events: [], created: false }, true);
        return { ok: true };
    }, [commit]);

    const reboot = useCallback(async () => {
        const r = await rebootStashPet();
        if (!r.ok) return null;
        commit({ ...r.value.state, earned: 0, events: [], created: false });
        return r.value.pointsLost;
    }, [commit]);

    return { state, previous, loading, error, refresh, buy, saveLook, reboot, gym, acknowledgeSize, priceOf, minStageOf, goals, claimGoal, refreshGoals };
}

/** The state with a goal payout added (the server already moved the balance; stash_pet_goals doesn't return it). */
function withGoalPayout(s: StashPetState, g: StashGoals, earned: number, events: StashPetState['events']): StashPetState {
    if (g.earned <= 0) return { ...s, earned, events };
    const lifetime = s.lifetime + g.earned;
    return {
        ...s,
        balance: s.balance + g.earned,
        lifetime,
        stage: stageForLifetime(lifetime),
        earned: earned + g.earned,
        events: [...events, ...g.events.map((e) => ({ reason: e.reason, points: e.points }))],
    };
}
