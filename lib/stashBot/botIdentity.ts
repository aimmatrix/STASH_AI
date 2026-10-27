// Stash Bot's name and colour, chosen on the first onboarding screen (botOnboarding flag).
//
// Sign-up happens before there is an account to save to, so the choice waits on this
// phone (PENDING_KEY) until the plan is saved. persistBotIdentity then creates the pet
// (stash_pet_sync), paints its shell and saves its name (stash_pet_set_name, in
// 20261027120000_stash_bot_name_and_sleep.sql). The name is also kept per account on
// this phone (NAME_PREFIX), so Today's asleep card and the reminder step can say "Bix"
// without a server call, and before that migration is live.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveStashLook, setStashBotName, syncStashPet } from '../stashPet/api';
import { rememberBotName } from './botNameStore';
import { DEFAULT_BOT, cleanBotName, isFreeShell, type BotIdentity } from './botNames';

export { readBotName, rememberBotName } from './botNameStore';
export { BOT_NAME_MAX, BOT_NAMES, DEFAULT_BOT, FREE_SHELLS, cleanBotName, isFreeShell, nextBotName, type BotIdentity } from './botNames';

const PENDING_KEY = 'stash_bot_pending_identity_v1';

function parseIdentity(raw: string | null): BotIdentity | null {
    if (!raw) return null;
    try {
        const v = JSON.parse(raw) as Partial<BotIdentity>;
        const name = typeof v.name === 'string' ? cleanBotName(v.name).trim() : '';
        const colour = typeof v.colour === 'string' && isFreeShell(v.colour) ? v.colour : DEFAULT_BOT.colour;
        return { name: name || DEFAULT_BOT.name, colour };
    } catch {
        return null;
    }
}

export async function savePendingBotIdentity(identity: BotIdentity): Promise<void> {
    try { await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(identity)); } catch { /* best-effort */ }
}

export async function readPendingBotIdentity(): Promise<BotIdentity | null> {
    try { return parseIdentity(await AsyncStorage.getItem(PENDING_KEY)); } catch { return null; }
}

export type PersistOutcome = 'saved' | 'name_local_only' | 'nothing_pending' | 'retry_later';

/**
 * Give the signed-in account the bot chosen during sign-up. Safe to call more than once:
 * it does nothing when nothing is waiting, and keeps the choice for another try when the
 * pet can't be reached (offline). A server without stash_pet_set_name keeps the name on
 * this phone only ('name_local_only'); the colour still saves.
 */
export async function persistBotIdentity(userId: string): Promise<PersistOutcome> {
    const pending = await readPendingBotIdentity();
    if (!pending) return 'nothing_pending';
    await rememberBotName(userId, pending.name);
    const synced = await syncStashPet();
    if (!synced.ok) return 'retry_later';
    if (synced.value.look.colour !== pending.colour) {
        await saveStashLook({ ...synced.value.look, colour: pending.colour });
    }
    const named = await setStashBotName(pending.name);
    try { await AsyncStorage.removeItem(PENDING_KEY); } catch { /* best-effort */ }
    return named.ok ? 'saved' : 'name_local_only';
}
