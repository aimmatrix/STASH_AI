// hooks/useCatchUpDeepLink.ts
//
// Home: open the catch-up sheet when a reminder notification tap arrives as `?catchUp=1`
// (lib/catchUpDeepLink.ts has the once-only rule). Flag off: the param is ignored entirely and nothing
// opens. The sheet opens only for the signed-in account once its catch-up state has been read; the param is
// then cleared so a refocus does not replay it. Keyed on the user id, never the auth object.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useCatchUpHomeSnapshot } from './useCatchUpHome';
import { CATCHUP_ROUTE_PARAM, createCatchUpParamGate, type CatchUpParamGate } from '../lib/catchUpDeepLink';
import { isCatchUpPilotEnabled } from '../lib/featureFlags';
import { openCatchUpSession } from '../lib/catchUpSession';

export function useCatchUpDeepLink(userId: string | null | undefined): void {
    const params = useLocalSearchParams<{ catchUp?: string | string[] }>();
    const router = useRouter();
    const home = useCatchUpHomeSnapshot();
    const gate = useRef<CatchUpParamGate | null>(null);
    if (gate.current === null) gate.current = createCatchUpParamGate();

    const param = params[CATCHUP_ROUTE_PARAM];
    const flagOn = isCatchUpPilotEnabled();
    const canOpen = flagOn && !!userId && !!home && home.userId === userId && home.status.enabled && home.status.ready;

    useEffect(() => {
        if (!flagOn || !gate.current) return;
        if (!gate.current.take(param, canOpen)) return;
        if (userId) openCatchUpSession(userId, Date.now(), 'reminder');
        try {
            router.setParams({ [CATCHUP_ROUTE_PARAM]: undefined } as never);
        } catch {
            // the param stays; the gate has already handled this arrival
        }
    }, [flagOn, param, canOpen, userId, router]);
}
