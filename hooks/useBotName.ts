// The name this account gave Stash Bot at sign-up ("Bix"), for the screens that show the bot.
// The server's copy wins (stash_pets.name, once stash_bot_name_and_sleep is live); until then,
// or offline, the copy kept on this phone (lib/stashBot/botIdentity.ts). null = never named:
// the screen says "Stash Bot" as before.

import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { readBotName } from '../lib/stashBot/botNameStore';

export function useBotName(serverName?: string | null): string | null {
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const [kept, setKept] = useState<string | null>(null);
    useEffect(() => {
        if (!userId) { setKept(null); return; }
        let alive = true;
        void readBotName(userId).then((name) => { if (alive) setKept(name); });
        return () => { alive = false; };
    }, [userId]);
    return serverName?.trim() || kept;
}
