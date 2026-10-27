// Stash Bot's sign-up name and colour: the pure rules (no storage, no server), so the plan
// draft can check a restored value without pulling in the pet API. lib/stashBot/botIdentity.ts
// does the saving.

import { SHELLS, type StashCatalogItem } from '../stashPet/catalog';

export interface BotIdentity { name: string; colour: string }

export const BOT_NAME_MAX = 16;
/** Shuffle's names: short, easy to say in every app language, none a real word in them. */
export const BOT_NAMES = ['Bix', 'Pip', 'Nugget', 'Sprocket', 'Coco', 'Penny', 'Bolt', 'Biscuit', 'Ziggy', 'Momo'] as const;
export const DEFAULT_BOT: BotIdentity = { name: 'Bix', colour: 'mint' };

/** The shells anyone can pick on day one: free, and not Pro-only. */
export const FREE_SHELLS: readonly StashCatalogItem[] = SHELLS.filter((s) => s.price === 0 && !s.pro);

export function isFreeShell(id: string): boolean {
    return FREE_SHELLS.some((s) => s.id === id);
}

/** Trimmed, single-spaced, at most BOT_NAME_MAX characters, and only what the server accepts. */
export function cleanBotName(raw: string): string {
    return raw
        .replace(/[^\p{L}\p{N} .'’-]/gu, '')
        .replace(/\s+/g, ' ')
        .trimStart()
        .slice(0, BOT_NAME_MAX);
}

/** The next Shuffle name, never the one already showing. */
export function nextBotName(current: string): string {
    const at = BOT_NAMES.findIndex((n) => n.toLowerCase() === current.trim().toLowerCase());
    return BOT_NAMES[(at + 1) % BOT_NAMES.length];
}
