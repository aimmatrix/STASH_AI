/**
 * Deprecated route — kept only so existing links don't 404.
 *
 * Creating "an event" and creating "a goal" were two forms writing the same
 * `goals` row; they are now one screen (./new.tsx) with a "this has a date"
 * toggle. This file survives as a redirect because the route is reachable from
 * outside this build: `stashai://goals/new-event` deep links already in the
 * wild, and any push notification or older client still pointing here.
 *
 * `<Redirect>` rather than a router.push in an effect: it swaps the route
 * before first paint, so the user never sees this screen flash, and it REPLACES
 * rather than stacks — so Back from the new-goal form returns to the goals list
 * instead of landing back here and bouncing forward again.
 */
import { Redirect } from 'expo-router';

export default function NewEventRedirect() {
    return <Redirect href="/goals/new" />;
}
