// hooks/useSignupAccessDays.ts
//
// Onboarding's Save screen says "New accounts get {days} days of Stash Pro
// free" only when this bundle has the pilot on AND the server says free Pro is
// open for this device's store country (access_offer_open). Anything else —
// flag off, offline, closed, unknown storefront — is null and the line is not
// shown. Per-account rules (verified email, previous use) still apply on the
// first Home visit, so the line says "new accounts", never "you".

import { useEffect, useState } from 'react';
import { isAccessPilotEnabled } from '../lib/featureFlags';

export function useSignupAccessDays(active: boolean): number | null {
    const [days, setDays] = useState<number | null>(null);
    useEffect(() => {
        if (!active || !isAccessPilotEnabled()) return;
        let cancelled = false;
        void (async () => {
            // Loaded only when the pilot is on: onboarding must not pull the store
            // SDK into every bundle path (or every test) that renders the Save screen.
            const { fetchSignupAccessHours } = require('../lib/access/accessClient') as typeof import('../lib/access/accessClient');
            const { loadStorefrontHint } = require('../lib/access/storefront') as typeof import('../lib/access/storefront');
            const hint = await loadStorefrontHint().catch(() => ({ storefront: null, currency: null }));
            const hours = await fetchSignupAccessHours(hint);
            if (!cancelled) setDays(hours ? Math.round(hours / 24) : null);
        })();
        return () => { cancelled = true; };
    }, [active]);
    return days;
}
