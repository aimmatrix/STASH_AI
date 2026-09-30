// lib/atlasComposerState.ts
//
// What the Atlas / Solon chat composer area shows (app/assistant/[id].tsx), as
// one pure function so the rules that must never drift apart are pinned in one
// place.
//
// THE RULE THIS EXISTS FOR: "Stop waiting" is about the request in flight, so it
// is independent of quotaLocked. sendMessage optimistically drops the free-chat
// counter BEFORE the request runs, so sending the LAST free chat flips
// quotaLocked true while that very request is still pending. If the control
// lived inside the quota-unlocked composer branch, the upsell panel would
// replace it and the user could not stop waiting.

export interface AtlasComposerStateInput {
    /** null = entitlement still resolving. */
    isPro: boolean | null;
    /** Free chats left in the window (optimistically decremented on send). */
    atlasRemaining: number;
    /** An armed check-in interview: answering it costs no chat quota. */
    hasActiveCheckin: boolean;
    sending: boolean;
    /** The controller of the reply in flight (set only while waiting). */
    hasCancellableRequest: boolean;
    /** The conversation a stopped wait belongs to. */
    cancelledRequestConversationId: string | null;
    currentConversationId: string | null;
}

export interface AtlasComposerState {
    /** Free user out of chats: the composer gives way to the Pro panel. */
    quotaLocked: boolean;
    /** The outlined "Stop waiting" control: shown in BOTH composer branches. */
    showStopWaiting: boolean;
    /** The "Stopped. You can ask again." line: also shown in both branches. */
    showStoppedNotice: boolean;
}

export function atlasComposerState(input: AtlasComposerStateInput): AtlasComposerState {
    return {
        quotaLocked: input.isPro === false && input.atlasRemaining === 0 && !input.hasActiveCheckin,
        showStopWaiting: input.sending && input.hasCancellableRequest,
        showStoppedNotice: !input.sending
            && input.cancelledRequestConversationId !== null
            && input.cancelledRequestConversationId === input.currentConversationId,
    };
}
