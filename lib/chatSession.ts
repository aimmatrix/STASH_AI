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

/**
 * Should the chat screen wipe its on-screen thread when the visible
 * conversation id changes?
 *
 * Yes for every real switch (drawer pick, new chat, auto-resume, persona swap).
 * No when nothing changed, and no when `nextId` is the conversation executeSend
 * just created for the user's first message (`adoptedId`): its bubbles are
 * already the thread on screen, so wiping would flash the empty intro state
 * until the reload lands.
 */
export function shouldWipeOnConversationChange(
    prevId: string | null,
    nextId: string | null,
    adoptedId: string | null,
): boolean {
    if (prevId === nextId) return false;
    if (nextId !== null && nextId === adoptedId) return false;
    return true;
}

/**
 * Should loadMessages skip its history fetch for the current conversation id?
 * Only for the one reload triggered by adopting the conversation executeSend
 * just created (`skipId`): the on-screen thread is already its authoritative
 * content, and a fetch racing a retry could resurrect a removed question.
 */
export function shouldSkipAdoptionReload(currentId: string | null, skipId: string | null): boolean {
    return currentId !== null && currentId === skipId;
}

/**
 * Prepend the optimistic bubble for a send, dropping any `sendFailed` user
 * bubble with the same text. The failed send restores its text to the composer,
 * so pressing Send again is a resend: the new bubble must replace the failed
 * copy rather than sit beside it. Other failed bubbles (different text) stay
 * so their "Tap to retry" still works. `messages` is newest-first.
 */
export function withOptimisticSend<T extends { role: string; content: string; sendFailed?: boolean }>(
    messages: T[],
    optimistic: T,
): T[] {
    const text = optimistic.content.trim();
    const rest = messages.filter(
        m => !(m.sendFailed && m.role === 'user' && m.content.trim() === text),
    );
    return [optimistic, ...rest];
}
