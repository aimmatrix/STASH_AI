// hooks/useProofImageUrl.ts
//
// A payment screenshot lives in the private split-bill-proofs bucket, so every
// view of it needs a signed URL. The person screen's preview and the
// full-screen viewer ask for the SAME path seconds apart; handing both the same
// URL string lets the viewer open on the picture the preview already
// downloaded, instead of fetching it again under a second signature.

import { useCallback, useEffect, useState } from 'react';

import { getProofSignedUrl } from '../lib/splitBill';
import { supabase } from '../lib/supabase';

// getProofSignedUrl signs for an hour. Reuse for 50 minutes so a cached URL is
// never handed out moments before it stops working.
const REUSE_MS = 50 * 60 * 1000;
const cache = new Map<string, { url: string; signedAt: number }>();

// A signed URL is a bearer link: once cached it opens for whoever asks. Drop
// every one the moment the account on this phone changes, so the next account
// can only see what its own RLS-checked request signs.
let authWatched = false;
function watchAuthOnce(): void {
    if (authWatched) return;
    authWatched = true;
    try {
        supabase.auth.onAuthStateChange((event) => {
            if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'USER_UPDATED') cache.clear();
        });
    } catch {
        // No auth client (tests): nothing to watch.
    }
}

export type ProofImageState =
    | { status: 'loading' }
    | { status: 'ready'; url: string }
    | { status: 'error' };

function cachedUrl(path: string | null | undefined): string | null {
    if (!path) return null;
    const hit = cache.get(path);
    return hit && Date.now() - hit.signedAt < REUSE_MS ? hit.url : null;
}

export function useProofImageUrl(proofPath: string | null | undefined): {
    state: ProofImageState;
    /** Drop the cached signature and ask for a fresh one. */
    retry: () => void;
} {
    watchAuthOnce();
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<ProofImageState>(() => {
        const url = cachedUrl(proofPath);
        return url ? { status: 'ready', url } : { status: 'loading' };
    });

    useEffect(() => {
        // No path yet (the row is still loading): wait rather than flash an
        // error. Callers decide what a row with no screenshot shows.
        if (!proofPath) {
            setState({ status: 'loading' });
            return;
        }
        const hit = cachedUrl(proofPath);
        if (hit) {
            setState({ status: 'ready', url: hit });
            return;
        }
        let alive = true;
        setState({ status: 'loading' });
        getProofSignedUrl(proofPath)
            .then((url) => {
                if (!alive) return;
                if (!url) {
                    setState({ status: 'error' });
                    return;
                }
                cache.set(proofPath, { url, signedAt: Date.now() });
                setState({ status: 'ready', url });
            })
            .catch(() => {
                if (alive) setState({ status: 'error' });
            });
        return () => {
            alive = false;
        };
    }, [proofPath, attempt]);

    const retry = useCallback(() => {
        if (proofPath) cache.delete(proofPath);
        setAttempt((n) => n + 1);
    }, [proofPath]);

    return { state, retry };
}

/** Test-only: forget every cached signature. */
export function resetProofImageCacheForTests(): void {
    cache.clear();
    authWatched = false;
}
