// Stash, the money pet: state for the Stash screen.
//
// Paints from the last known state at once (AsyncStorage, per user), then asks
// the server (stash_pet_sync) every time the screen comes into focus, which is
// when logged spending turns into points and the battery recharges. Every
// change goes through the server; this hook never edits a balance itself.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
    buyStashItem,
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

const CACHE_PREFIX = 'stash_pet_state_v1:';

export interface StashPrice { price: number; minStage: StashStage }

const DEFAULT_PRICES: Map<string, StashPrice> = new Map(ALL_ITEMS.map((i) => [itemKey(i), { price: i.price, minStage: i.minStage }]));

export function useStashPet() {
    const { user } = useAuth();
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
    const inFlight = useRef(false);

    const commit = useCallback((next: StashPetState) => {
        setPrevious(stateRef.current);
        setState(next);
        setError(null);
        if (userId) AsyncStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(next)).catch(() => {});
    }, [userId]);

    // Paint from cache straight away.
    useEffect(() => {
        let alive = true;
        setState(null); setPrevious(null); setLoading(true);
        if (!userId) { setLoading(false); return; }
        AsyncStorage.getItem(CACHE_PREFIX + userId)
            .then((raw) => {
                if (!alive || !raw) return;
                try {
                    const cached = JSON.parse(raw) as StashPetState;
                    // A cached payout was already celebrated.
                    setState((s) => s ?? { ...cached, earned: 0, events: [], created: false });
                } catch { /* a bad cache just means a slower first paint */ }
            })
            .catch(() => {});
        return () => { alive = false; };
    }, [userId]);

    const refresh = useCallback(async () => {
        if (!userId || inFlight.current) return;
        inFlight.current = true;
        try {
            const [r, p] = await Promise.all([syncStashPet(), fetchStashPrices()]);
            if (p && p.size) setPrices(p);
            if (r.ok) commit(r.value);
            else setError(r.error);
        } finally {
            inFlight.current = false;
            setLoading(false);
        }
    }, [userId, commit]);

    useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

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
        commit({ ...r.state, earned: 0, events: [], created: false });
        return { ok: true };
    }, [commit]);

    const reboot = useCallback(async () => {
        const r = await rebootStashPet();
        if (!r.ok) return null;
        commit({ ...r.value.state, earned: 0, events: [], created: false });
        return r.value.pointsLost;
    }, [commit]);

    return { state, previous, loading, error, refresh, buy, saveLook, reboot, gym, priceOf, minStageOf };
}
