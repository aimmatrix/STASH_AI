// Who sees the Stash Bot room layout. Existing users keep the screen they know: the room
// goes to bots first opened on this build, and to everyone once the flag is turned on.
// Remembered on the device for each account, so a new bot stays in the room after its
// first visit, and another account signing in on the same phone keeps its own layout.
//
// Read before the screen opens (lib/screenSeeds.ts primes it), so a room user never sees
// the old layout for a moment before the room replaces it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { FEATURE_FLAGS } from '../constants/featureFlags';
import { useAuth } from '../context/AuthContext';
import { readScoped, scopedKey } from '../lib/stashBot/scopedStore';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';

/** The device-wide key of the first builds; each account now has its own (scopedKey). */
export const ROOM_KEY = 'stash_bot_room_v1';

// Per user, in memory: what the screen takes for its first paint.
const roomSeeds = new Map<string, boolean>();

export async function primeStashBotRoom(userId: string): Promise<void> {
    if (roomSeeds.has(userId)) return;
    const v = await readScoped(ROOM_KEY, userId);
    if (!roomSeeds.has(userId)) roomSeeds.set(userId, v === 'on');
}

export function __resetStashBotRoomForTests(): void {
    roomSeeds.clear();
}

export function useStashBotRoom(created: boolean | undefined): boolean {
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const [remembered, setRemembered] = useState(() => ({ userId, on: !!userId && roomSeeds.get(userId) === true }));
    useEffect(() => {
        if (!userId) return;
        let alive = true;
        // Already primed: this settles at once. Opened before priming (a deep link): read it now.
        void primeStashBotRoom(userId).then(() => {
            if (!alive) return;
            const on = roomSeeds.get(userId) === true;
            setRemembered((r) => (r.userId === userId && r.on === on ? r : { userId, on }));
        });
        return () => { alive = false; };
    }, [userId]);
    useEffect(() => {
        if (!created || !userId) return;
        roomSeeds.set(userId, true);
        setRemembered({ userId, on: true });
        AsyncStorage.setItem(scopedKey(ROOM_KEY, userId), 'on').catch(() => {});
    }, [created, userId]);
    return FEATURE_FLAGS.stashBotRoomForEveryone || STASH_PET_DEMO || (remembered.userId === userId && remembered.on);
}
