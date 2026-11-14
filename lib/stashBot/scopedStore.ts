// Stash Bot settings kept on the phone that belong to one account (the room layout, how
// many high fives it has had). The first builds kept each under one key for the whole
// phone, so a second account signing in on the same phone took the first one's. Each now
// lives under the user's id. The old key is handed once to the first account that reads
// it (the one signed in when the update lands) and then removed, so nobody else inherits it.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const scopedKey = (legacyKey: string, userId: string) => `${legacyKey}:${userId}`;

// One read at a time per old key, so two reads can't both claim it.
const queues = new Map<string, Promise<unknown>>();

export function readScoped(legacyKey: string, userId: string): Promise<string | null> {
    const run = async (): Promise<string | null> => {
        try {
            const own = await AsyncStorage.getItem(scopedKey(legacyKey, userId));
            if (own !== null) return own;
            const legacy = await AsyncStorage.getItem(legacyKey);
            if (legacy === null) return null;
            await AsyncStorage.setItem(scopedKey(legacyKey, userId), legacy);
            await AsyncStorage.removeItem(legacyKey);
            return legacy;
        } catch {
            return null;
        }
    };
    const next = (queues.get(legacyKey) ?? Promise.resolve()).then(run, run);
    queues.set(legacyKey, next);
    return next;
}
