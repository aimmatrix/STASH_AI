// Inactivity handling for the Atlas/Solon AI chat (app/assistant/[id].tsx).
//
// When a user re-opens the chat and their most-recent conversation for that
// persona has been idle longer than this window, we silently start a fresh
// conversation instead of resuming the old thread — resuming a stale thread
// would feed outdated context to the model. Within the window we resume so a
// quick "step away and come back" keeps the user in the same chat.
//
// Tune the behaviour by changing this ONE constant.
export const NEW_CONVERSATION_INACTIVITY_MINUTES = 30;
export const NEW_CONVERSATION_INACTIVITY_MS = NEW_CONVERSATION_INACTIVITY_MINUTES * 60 * 1000;

/**
 * Decide whether to RESUME the most-recent conversation on a default chat open.
 *
 *  - returns `true`  → resume the existing conversation (recent activity)
 *  - returns `false` → start a fresh conversation (stale, beyond the threshold)
 *
 * `lastUpdatedIso` is `conversations.updated_at`, which is bumped on every
 * message — the true "last activity" signal (NOT `last_opened_at`, which is
 * refreshed on every open and could never go stale).
 *
 * Safe defaults: an unknown / unparseable / future timestamp resumes rather than
 * spuriously starting a new chat.
 */
export function shouldResumeConversation(
    lastUpdatedIso: string | null | undefined,
    nowMs: number,
    thresholdMs: number = NEW_CONVERSATION_INACTIVITY_MS,
): boolean {
    const lastActiveMs = lastUpdatedIso ? new Date(lastUpdatedIso).getTime() : NaN;
    if (!Number.isFinite(lastActiveMs)) return true; // unknown → safe default: resume
    return nowMs - lastActiveMs <= thresholdMs;
}
