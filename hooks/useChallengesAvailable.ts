// hooks/useChallengesAvailable.ts
//
// "Do the challenges tables exist yet?" — deliberately its own module.
//
// This lives apart from hooks/useChallenges.ts because the Friends tab needs
// this answer and nothing else. useChallenges.ts imports lib/analytics (for the
// detail hook's events), which pulls in posthog and expo-modules-core; making
// the Friends tab depend on that chain just to ask a schema question is both
// wasteful at runtime and enough to break unrelated tests at load time.
//
// Keep this file's import surface to challengeStore alone.

import { useEffect, useState } from 'react';
import { challengesAvailable } from '../lib/challengeStore';

/**
 * Whether the challenges schema exists yet (the migration is applied by the
 * user, not the client).
 *
 * `null` means "not known yet" and is deliberately distinct from `false`:
 * callers should render nothing while it is null, so an entry point never
 * flashes in and then vanishes on a database where the feature cannot work.
 */
export function useChallengesAvailable(): boolean | null {
    const [available, setAvailable] = useState<boolean | null>(null);

    useEffect(() => {
        let cancelled = false;
        void challengesAvailable().then(result => {
            if (!cancelled) setAvailable(result);
        });
        return () => { cancelled = true; };
    }, []);

    return available;
}
