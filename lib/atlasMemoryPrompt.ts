/**
 * The one-time "Want Atlas to remember?" popup on the Atlas chat screen
 * (components/chat/AtlasMemoryPrompt.tsx, driven by hooks/useAtlasMemoryPrompt.ts).
 *
 * Memory is opt-in (docs/atlas-memory/DESIGN.md): until the user chooses, Atlas
 * saves nothing. The chat's own opt-in card only appears once Atlas hears
 * something worth keeping, so most people never see an offer. This popup asks
 * once, up front, in plain words.
 *
 * Who is asked, and for how long the answer sticks, is decided by the server
 * row (atlas_memory_settings), not by device storage, so a "Not now" holds on
 * every device and survives a reinstall:
 *   - enabled === null AND no dismissed offer  → ask
 *   - enabled true / false (they chose)        → never ask
 *   - "Not now" → atlas_memory_dismiss_offer (the same flag the chat card
 *     writes), so the popup and the card share one "don't ask again".
 *
 * The only local state is a per-session latch, so a dismiss that failed to
 * reach the server (offline) does not re-open the popup on the next chat, and a
 * decided account is not re-checked on every visit.
 */
import type { MemorySettings } from './atlasMemoryParse';

/** Pause after the screen settles before the popup appears, so it never lands mid-transition. */
export const MEMORY_PROMPT_DELAY_MS = 1500;

/** "Turn on memory" that has not answered by now is a failure, so the popup is never stuck. */
export const MEMORY_PROMPT_TURN_ON_TIMEOUT_MS = 10000;

/**
 * Pure: should this account be asked? `null` settings = the read failed or has
 * not landed, which is "unknown", never "undecided": no popup.
 */
export function shouldOfferMemoryPrompt(settings: MemorySettings | null | undefined): boolean {
    return !!settings && settings.enabled === null && !settings.offerDismissed;
}

let handledUserId: string | null = null;

/**
 * True when there is nothing left to ask this user until the app restarts:
 * they were shown the popup, or the server says they already chose / dismissed.
 * Saves a settings read on every later visit to the Atlas chat.
 */
export function wasMemoryPromptHandledThisSession(userId: string): boolean {
    return handledUserId === userId;
}

export function markMemoryPromptHandledThisSession(userId: string): void {
    handledUserId = userId;
}

export function __resetMemoryPromptSessionForTests(): void {
    handledUserId = null;
}
