// Stash Bot, Pro: +5 points the first time the app is opened each day.
//
// Mounted once in the tabs layout. When the app opens or comes back to the
// front, a Pro user's bonus is collected from the server (stash_pet_pro_daily),
// which pays at most once per local day. A per-user note of the last day it
// answered keeps this to one call a day. The pet screen's cache gets the new
// balance, so the dashboard card and the screen show it straight away.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { canUseStashBot } from '../lib/stashBot/access';
import { claimProDaily } from '../lib/stashPet/api';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';

const DAY_PREFIX = 'stash_pro_daily_v1:';
/** hooks/useStashPet.ts caches the pet under this key. */
const PET_CACHE_PREFIX = 'stash_pet_state_v1:';

function localDay(d = new Date()): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useStashProDaily(): void {
    const { user } = useAuth();
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const userId = user?.id ?? null;
    const eligible = !!userId && !STASH_PET_DEMO && viewerIsPro && canUseStashBot({ isPro: viewerIsPro, proStatusLoading });
    const busy = useRef(false);

    useEffect(() => {
        if (!eligible || !userId) return;
        const collect = async () => {
            if (busy.current) return;
            busy.current = true;
            try {
                const today = localDay();
                if ((await AsyncStorage.getItem(DAY_PREFIX + userId)) === today) return;
                const r = await claimProDaily();
                // No pet yet: it is made the first time the Stash Bot screen opens. Ask again next open.
                if (!r.ok) return;
                await AsyncStorage.setItem(DAY_PREFIX + userId, today);
                if (!r.claimed) return;
                const raw = await AsyncStorage.getItem(PET_CACHE_PREFIX + userId);
                if (!raw) return;
                const cached = JSON.parse(raw) as Record<string, unknown>;
                await AsyncStorage.setItem(PET_CACHE_PREFIX + userId, JSON.stringify({
                    ...cached, balance: r.state.balance, lifetime: r.state.lifetime, stage: r.state.stage, proToday: true,
                }));
            } catch {
                // Offline or a bad cache: the next open, or the pet screen, collects it.
            } finally {
                busy.current = false;
            }
        };
        void collect();
        const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void collect(); });
        return () => sub.remove();
    }, [eligible, userId]);
}
