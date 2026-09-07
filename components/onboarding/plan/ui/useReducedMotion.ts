// components/onboarding/plan/ui/useReducedMotion.ts
//
// `AccessibilityInfo.isReduceMotionEnabled()` as a hook. The app already reads
// the preference inside components/Skeleton.tsx, but does not export it, so the
// plan flow keeps its own tiny subscriber rather than importing Skeleton's
// module-level pulse machinery for a boolean.
//
// Starts `false` (animate) and flips on the first async read, so a device with
// Reduce Motion on may play at most one frame of the first animation. The
// alternative — starting `true` — makes every device without the setting start
// still and then pop, which is worse.

import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion(): boolean {
    const [reduced, setReduced] = useState(false);

    useEffect(() => {
        let alive = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .then((enabled) => { if (alive) setReduced(enabled); })
            .catch(() => { /* leave animations on */ });
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
            if (alive) setReduced(enabled);
        });
        return () => { alive = false; sub.remove(); };
    }, []);

    return reduced;
}

export default useReducedMotion;
