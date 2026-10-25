// hooks/useAcquisitionSource.ts
//
// Whether the first-use card's "How did you hear about Stash?" row shows, and what its taps do
// (lib/plan/firstUseSource.ts: asked once per account on this device, answer or Skip).
//
// `active` is the card's own state: Home passes true only while the card is on screen in its
// done mode (after the first saved expense or scan). Nothing shows before the device record is
// read, so a person who already answered never sees the row flash up. A tap hides the row at
// once and records in the background (a failed write only means it may be asked again later).

import { useCallback, useEffect, useState } from 'react';
import { readAcquisitionAsked, recordAcquisitionSource, skipAcquisitionSource, type AcquisitionSource } from '../lib/plan/firstUseSource';

export interface AcquisitionSourceView {
    /** Draw the row. */
    ask: boolean;
    /** The question is still open for this account: 'unknown' until the device record is read. */
    pending: boolean | 'unknown';
    answer: (source: AcquisitionSource) => void;
    skip: () => void;
}

export function useAcquisitionSource(userId: string | null | undefined, active: boolean): AcquisitionSourceView {
    // The account whose record has been read, and whether it is already settled (answered, skipped or tapped now).
    const [read, setRead] = useState<{ userId: string; settled: boolean } | null>(null);

    useEffect(() => {
        if (!userId) { setRead(null); return; }
        let alive = true;
        void readAcquisitionAsked(userId).then((asked) => {
            // A tap that landed while the read was in flight stays settled.
            if (alive) setRead((prev) => (prev?.userId === userId && prev.settled ? prev : { userId, settled: asked !== null }));
        });
        return () => { alive = false; };
    }, [userId]);

    const settle = useCallback(() => {
        if (userId) setRead({ userId, settled: true });
    }, [userId]);

    const answer = useCallback((source: AcquisitionSource) => {
        if (!userId) return;
        settle();
        void recordAcquisitionSource(userId, source);
    }, [userId, settle]);

    const skip = useCallback(() => {
        if (!userId) return;
        settle();
        void skipAcquisitionSource(userId);
    }, [userId, settle]);

    const pending: boolean | 'unknown' = !userId ? false : read?.userId === userId ? !read.settled : 'unknown';
    const ask = active && pending === true;
    return { ask, pending, answer, skip };
}
