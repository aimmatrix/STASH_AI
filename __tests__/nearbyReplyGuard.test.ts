import { guardNearbyReply, type NearbyReplyState } from '../supabase/functions/_shared/nearbyReplyGuard';

const screenshotReply = "No problem — I can find fast food places near you. Just tap the location pin next to the chat input and share your location, then I can find what's open nearby.";
const active: NearbyReplyState = { mode: 'on', hasLocation: true, attempted: true, failed: false };
const places = { destination_label: null, venues: [{ open_now: true }, { open_now: false }] };
const envelope = (text_reply: string) => JSON.stringify({ type: 'chat', text_reply, action_proposal: { action: 'invented' } });

it.each([true, false])('blocks the screenshot reply after a successful search (structured=%s)', (structured) => {
    const guarded = guardNearbyReply(structured ? envelope(screenshotReply) : screenshotReply, structured, active, places);
    const text = structured ? JSON.parse(guarded).text_reply : guarded;
    expect(text).toContain('places I found nearby');
    expect(text).not.toContain('tap the location pin');
    if (structured) expect(JSON.parse(guarded).action_proposal).toBeNull();
});

it('reports a failed GPS lookup without pretending the pin is off', () => {
    const result = guardNearbyReply(envelope(screenshotReply), true, { ...active, mode: 'unavailable', hasLocation: false, attempted: false }, null);
    expect(JSON.parse(result).text_reply).toBe('Map mode is on, but I couldn’t get a current location this time. Please try your search again.');
});

it.each([
    { ...active, mode: 'unavailable' as const, attempted: false },
    { ...active, failed: true },
])('reports unavailable search separately from unavailable location', state => {
    const text = JSON.parse(guardNearbyReply(envelope(screenshotReply), true, state, null)).text_reply;
    expect(text).toContain('Your location is shared');
    expect(text).toContain('search is temporarily unavailable');
});

it('does not let a missing function call claim results or ask for the pin again', () => {
    const text = JSON.parse(guardNearbyReply(envelope('I found places for you. ' + screenshotReply), true, { ...active, attempted: false }, null)).text_reply;
    expect(text).toContain('search didn’t complete');
    expect(text).not.toContain('I found');
});

it('reports no matches honestly when the search has no results', () => {
    const text = JSON.parse(guardNearbyReply(envelope(screenshotReply), true, active, null)).text_reply;
    expect(text).toContain('No places matched');
    expect(text).not.toContain('location');
});

it('does not claim closed/unknown venues are open or a destination is nearby', () => {
    const text = guardNearbyReply(screenshotReply, false, active, { destination_label: 'Paris', venues: [{ open_now: false }, { open_now: null }] });
    expect(text).toContain('in Paris');
    expect(text).not.toContain('nearby');
    expect(text).toContain('None are confirmed open');
});

it('preserves useful grounded prose and non-map conversations', () => {
    const reply = envelope('Here are some options; the first closes soon.');
    expect(guardNearbyReply(reply, true, active, places)).toBe(reply);
    expect(guardNearbyReply(envelope(screenshotReply), true, null, null)).toBe(envelope(screenshotReply));
});

it('preserves an earlier successful card if a refinement failed', () => {
    const result = guardNearbyReply(screenshotReply, false, { ...active, failed: true }, places);
    expect(result).toContain('places I found');
});

it('produces a valid chat envelope even if an unavailable search returned malformed JSON', () => {
    const result = guardNearbyReply('not JSON', true, { ...active, mode: 'unavailable' }, null);
    expect(JSON.parse(result)).toMatchObject({ type: 'chat', simulation_data: null, action_proposal: null });
});

it('keeps the Pro gate in place while removing contradictory location instructions', () => {
    expect(guardNearbyReply(screenshotReply, false, { ...active, mode: 'upsell', attempted: false }, null)).toBe('Live places search is part of Stash Pro.');
});

it('explains an unavailable dietary preference without asking for location again', () => {
    const text = guardNearbyReply(screenshotReply, false, { ...active, mode: 'unavailable', preferenceUnavailable: true }, null);
    expect(text).toContain('couldn’t check your dietary preference');
    expect(text).not.toContain('location');
});
