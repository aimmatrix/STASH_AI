// lib/atlasSendFlow.ts
//
// The steps that run BEFORE the Atlas / Solon request in app/assistant/[id].tsx
// executeSend: create the conversation (first message of a new chat), title an
// empty existing thread, and save the user's message. Each is an await that can
// outlive the user: they can leave the screen while one is pending. Before this,
// the request's AbortController did not exist yet during those awaits, so an
// unmount could not reach them and the AI request ran anyway once the save
// resolved (consuming a chat or the free Nearby try, and persisting a reply for
// a user who had gone).
//
// The rule now: the controller is registered first (activeRequestRef, so an
// unmount aborts it); after EVERY await here the signal is re-checked, and the
// request only runs when the outcome is 'ready'. Writes that were already under
// way are not undone (a saved message stays in the thread: history stays
// correct); nothing NEW starts once cancelled. The "Stop waiting" button is a
// different, later thing: it is offered only once the AI request itself starts,
// because these writes ignore it until they settle.
//
// Pure, with the three writes injected, so the rule is unit-testable without
// rendering the screen. It never throws: a rejected write is reported as the
// same failure outcome a null result is.

export type AtlasSendPrep<M> =
    /** Conversation and user message are saved and nobody cancelled: run the request. */
    | { status: 'ready'; convId: string; newlyCreatedConvId: string | null; savedUserMsg: M }
    /** The new conversation could not be created. Nothing was saved. */
    | { status: 'conversation_failed' }
    /** The user message could not be saved (the conversation may be new). */
    | { status: 'save_failed'; convId: string; newlyCreatedConvId: string | null }
    /** Cancelled (stop pressed, or the screen was left) before the request.
     *  `savedUserMsg` is set only when the message write had already landed. */
    | { status: 'cancelled'; convId: string | null; newlyCreatedConvId: string | null; savedUserMsg: M | null };

export interface AtlasSendPrepDeps<M> {
    signal: AbortSignal;
    /** The thread this send belongs to; null = first message of a new chat. */
    conversationId: string | null;
    /** An existing thread with no messages yet: title it from this message. */
    titleExistingThread: boolean;
    createConversation: () => Promise<{ id: string } | null>;
    titleConversation: (convId: string) => Promise<unknown>;
    saveUserMessage: (convId: string) => Promise<M | null>;
}

export async function prepareAtlasSend<M>(deps: AtlasSendPrepDeps<M>): Promise<AtlasSendPrep<M>> {
    const { signal } = deps;
    let convId = deps.conversationId;
    let newlyCreatedConvId: string | null = null;

    if (signal.aborted) return { status: 'cancelled', convId, newlyCreatedConvId, savedUserMsg: null };

    if (!convId) {
        let created: { id: string } | null = null;
        try { created = await deps.createConversation(); } catch { created = null; }
        if (!created) return { status: 'conversation_failed' };
        convId = created.id;
        newlyCreatedConvId = created.id;
    } else if (deps.titleExistingThread) {
        // The title is cosmetic: a failed rename never blocks the send.
        try { await deps.titleConversation(convId); } catch { /* cosmetic */ }
    }
    if (signal.aborted) return { status: 'cancelled', convId, newlyCreatedConvId, savedUserMsg: null };

    let savedUserMsg: M | null = null;
    try { savedUserMsg = await deps.saveUserMessage(convId); } catch { savedUserMsg = null; }
    if (!savedUserMsg) return { status: 'save_failed', convId, newlyCreatedConvId };
    if (signal.aborted) return { status: 'cancelled', convId, newlyCreatedConvId, savedUserMsg };

    return { status: 'ready', convId, newlyCreatedConvId, savedUserMsg };
}
