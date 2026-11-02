// hooks/useScanFirstDismissed.ts
//
// Whether this account hid Home's scan-first card (lib/scanFirstHome.ts) on this phone,
// or hid the vNext first-use scan card before it: either way it has said no to being
// asked to scan, and is not asked again. Keyed on the user id, never the auth `user`
// object (AuthContext re-issues it on every token refresh).

import { useCallback, useEffect, useState } from 'react';
import { readFirstUse } from '../lib/plan/firstUse';
import { readScanFirstDismissed, writeScanFirstDismissed } from '../lib/scanFirstHome';

export interface ScanFirstDismissed {
    /** null while this phone's records are read. */
    dismissed: boolean | null;
    dismiss: () => void;
}

export function useScanFirstDismissed(userId: string | null | undefined): ScanFirstDismissed {
    const [state, setState] = useState<{ userId: string; dismissed: boolean } | null>(null);

    useEffect(() => {
        if (!userId) return;
        let alive = true;
        void (async () => {
            const [own, firstUse] = await Promise.all([
                readScanFirstDismissed(userId),
                readFirstUse(userId).catch(() => ({ dismissedAt: undefined })),
            ]);
            if (alive) setState({ userId, dismissed: own || !!firstUse.dismissedAt });
        })();
        return () => { alive = false; };
    }, [userId]);

    const dismiss = useCallback(() => {
        if (!userId) return;
        setState({ userId, dismissed: true });
        void writeScanFirstDismissed(userId);
    }, [userId]);

    const dismissed = !userId ? false : state && state.userId === userId ? state.dismissed : null;
    return { dismissed, dismiss };
}
