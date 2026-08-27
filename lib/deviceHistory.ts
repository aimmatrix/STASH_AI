// lib/deviceHistory.ts
//
// One durable bit: has anyone ever signed in on this device? It decides
// where a session-less launch lands — a device that has never seen a login
// opens into the question flow (deferred-auth onboarding), a device that
// has goes to the login screen, so sign-out and flaky-network timeouts
// never dump a real user back into the questionnaire.
//
// AsyncStorage is fine here: the failure mode of a lost flag is one extra
// trip through the (skippable) questions, and iOS Keychain session restore
// usually signs the reinstalling user straight back in anyway.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'device_has_signed_in_v1';

export async function hasSignedInBefore(): Promise<boolean> {
    try {
        return (await AsyncStorage.getItem(KEY)) === '1';
    } catch {
        // Unknown → treat as "has NOT signed in": the safe wrong answer is
        // the questionnaire (skippable), not the login screen.
        return false;
    }
}

export async function markSignedIn(): Promise<void> {
    try {
        await AsyncStorage.setItem(KEY, '1');
    } catch {
        /* best-effort */
    }
}
