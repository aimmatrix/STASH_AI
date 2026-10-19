// Stash, the money pet: state for the Stash screen.
//
// Paints from the last known state at once (AsyncStorage, per user), then asks
// the server (stash_pet_sync) every time the screen comes into focus, which is
// when logged spending turns into points and the battery recharges. Every
// change goes through the server; this hook never edits a balance itself.
// Pro users also collect their daily +5 here (stash_pet_pro_daily); the app
// collects it on open too (hooks/useStashProDaily.ts), so here it is usually
// already in and only marks the earn row done.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import {
    buyStashItem,
    claimProDaily,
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
import { ALL_ITEMS, itemKey, type StashLook, type StashStage } from '../lib/stashPet/catalog';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';

import { advanceBodySize, bodySizeDay, bodySizeTarget, readBodySize } from '../lib/stashPet/habits';

const CACHE_PREFIX = 'stash_pet_state_v1:';

export interface StashPrice { price: number; minStage: StashStage }

const DEFAULT_PRICES: Map<string, StashPrice> = new Map(ALL_ITEMS.map((i) => [itemKey(i), { price: i.price, minStage: i.minStage }]));

export function useStashPet() {
    const { user } = useAuth();
    const { viewerIsPro } = useProStatus();
    const isPro = viewerIsPro || STASH_PET_DEMO;
    // The dev-only demo (lib/stashPet/demoServer.ts) runs without an account.
    const userId = user?.id ?? (STASH_PET_DEMO ? 'demo' : null);
    const [state, setState] = useState<StashPetState | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<StashPetError | null>(null);
    const [prices, setPrices] = useState<Map<string, StashPrice>>(DEFAULT_PRICES);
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
        if (userId) AsyncStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(paced)).catch(() => {});
    }, [userId]);

    // Paint from cache straight away.
    useEffect(() => {
        let alive = true;
        stateRef.current = null;
        setState(null); setPrevious(null); setLoading(true);
        if (!userId) { setLoading(false); return; }
        cacheReady.current = AsyncStorage.getItem(CACHE_PREFIX + userId)
            .then((raw) => {
                if (!alive || !raw) return;
                try {
                    const cached = JSON.parse(raw) as StashPetState;
                    // A cached payout was already celebrated.
                    if (!stateRef.current) {
                        const bodySize = readBodySize(cached.bodySize) ?? (cached.habits ? advanceBodySize(undefined, bodySizeTarget(cached.habits), bodySizeDay()) : undefined);
                        const restored = { ...cached, bodySize, earned: 0, events: [], created: false };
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
            if (owner.current !== userId) return;
            if (bonus?.ok) {
                const events = bonus.claimed ? [...r.value.events, { reason: 'pro_daily' as const, points: bonus.points }] : r.value.events;
                commit({ ...bonus.state, earned: r.value.earned + (bonus.claimed ? bonus.points : 0), events, created: r.value.created, proToday: true });
            } else commit(r.value);
        } finally {
            if (inFlight.current === userId) inFlight.current = null;
            if (owner.current === userId) setLoading(false);
        }
    }, [userId, commit, isPro]);

    useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

    // Acknowledge only after the scene has shown the change. Closing early replays it next visit.
    const acknowledgeSize = useCallback((size: number) => {
        const current = stateRef.current;
        if (!current?.bodySize || current.bodySize.stage !== size || owner.current !== userId) return;
        const seen = { ...current, earned: 0, events: [], created: false, bodySize: { ...current.bodySize, seenStage: current.bodySize.stage } };
        stateRef.current = seen; setPrevious(seen); setState(seen);
        if (userId) AsyncStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(seen)).catch(() => {});
    }, [userId]);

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

    return { state, previous, loading, error, refresh, buy, saveLook, reboot, gym, acknowledgeSize, priceOf, minStageOf };
}
