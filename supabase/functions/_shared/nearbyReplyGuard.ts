/** Server-observed state wins over model prose, including stale replies in history. */
export interface NearbyReplyState {
    mode: 'on' | 'unavailable' | 'upsell';
    hasLocation: boolean;
    attempted: boolean;
    failed: boolean;
    preferenceUnavailable?: boolean;
}

interface PlacesSummary {
    destination_label: string | null;
    venues: { open_now: boolean | null }[];
}

export function guardNearbyReply(
    result: string,
    structured: boolean,
    state: NearbyReplyState | null,
    places: PlacesSummary | null,
): string {
    if (!state) return result;
    let envelope: Record<string, unknown> | null = null;
    if (structured) {
        try {
            const parsed = JSON.parse(result);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) envelope = parsed;
        } catch { /* A failed search still needs a usable reply. */ }
    }
    const text = structured ? String(envelope?.text_reply ?? '') : result;
    let replacement: string | null = null;
    if (state.mode === 'unavailable') {
        replacement = state.preferenceUnavailable
            ? 'I couldn’t check your dietary preference, so I haven’t searched without it. Please try again.'
            : state.hasLocation
            ? 'Your location is shared, but live places search is temporarily unavailable. Please try again.'
            : 'Map mode is on, but I couldn’t get a current location this time. Please try your search again.';
    } else if (state.mode === 'on' && !state.attempted) {
        replacement = 'Your location is shared, but the places search didn’t complete. Please try again.';
    } else if (state.mode === 'on' && state.failed && !places) {
        replacement = 'Your location is shared, but live places search is temporarily unavailable. Please try again.';
    } else if (/\b(tap|click|press|turn on|switch on|enable|share|send|provide|allow|grant)\b[^.!?]{0,160}\b(location|pin|gps)\b/i.test(text)) {
        // A model may repeat an earlier "share location" reply even after a
        // successful tool call. Never let that contradict the lit pin/card.
        if (state.mode === 'upsell') {
            replacement = 'Live places search is part of Stash Pro.';
        } else if (places?.venues.length) {
            const where = places.destination_label ? ` in ${places.destination_label}` : ' nearby';
            replacement = `Here are the places I found${where}. `
                + (places.venues.some(v => v.open_now === true)
                    ? 'Check the opening status on each result before you go.'
                    : 'None are confirmed open right now; check their hours before you go.');
        } else {
            replacement = 'No places matched this search. Try a different food or a wider area.';
        }
    }
    if (replacement == null) return result;
    // Keep this an ordinary chat reply. A failed search must not accidentally
    // preserve a hallucinated financial card/action from the model envelope.
    return structured ? JSON.stringify({
        type: 'chat', text_reply: replacement, simulation_data: null,
        cascade_data: null, affordability_data: null, complaint_data: null,
        action_proposal: null,
    }) : replacement;
}
