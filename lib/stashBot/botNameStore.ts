// The bot's name kept on this phone, per account (lib/stashBot/botIdentity.ts writes it at
// sign-up). Storage only, no server: Today's asleep card, the reminder step and the Stash
// screen read it without pulling in the pet API.

import AsyncStorage from '@react-native-async-storage/async-storage';

const NAME_PREFIX = 'stash_bot_name_v1:';

/** The name this account gave its bot, as last saved on this phone (null = never named here). */
export async function readBotName(userId: string): Promise<string | null> {
    try {
        const v = await AsyncStorage.getItem(NAME_PREFIX + userId);
        return v && v.trim() ? v : null;
    } catch {
        return null;
    }
}

export async function rememberBotName(userId: string, name: string): Promise<void> {
    try { await AsyncStorage.setItem(NAME_PREFIX + userId, name); } catch { /* best-effort */ }
}
