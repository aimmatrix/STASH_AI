// lib/realtimeTopic.ts
//
// supabase.channel(topic) returns the SAME RealtimeChannel for a topic that is
// already open (realtime-js RealtimeClient.channel). Two mounted instances of a
// hook that both ask for `dashboard-transactions` therefore share one channel:
// the second one's postgres_changes bindings make the server reject the join
// ("mismatch between server and client bindings") or fire on every event, and
// the first instance to unmount removes the channel out from under the other.
// Either way realtime goes silently dead for the survivor. That happened to the
// home dashboard whenever the Siri action screen opened over it, so the
// safe-to-spend ring stopped reacting to new transactions.
//
// A postgres_changes subscription owned by a hook that can be mounted twice at
// once (a screen and a child, or a screen and one pushed over it) must use a
// per-instance topic. Broadcast channels that are MEANT to be shared (typing
// indicators) must not.

import { useId } from 'react';

/** `${base}:${instance}`, stable for this hook instance and unique across mounted instances. */
export function instanceTopic(base: string, instanceId: string): string {
    return `${base}:${instanceId.replace(/[^A-Za-z0-9]/g, '')}`;
}

/** A per-mount realtime topic for a postgres_changes channel (see the note above). */
export function useInstanceTopic(base: string): string {
    return instanceTopic(base, useId());
}
