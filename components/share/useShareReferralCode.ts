// Read-only accessor for the signed-in user's referral code, used only to
// render the watermark footer on exported share cards. Wraps lib/referral.ts's
// getMyReferralCode behind a tiny module-scoped cache so the three card
// variants share one fetch instead of issuing three identical profile reads
// whenever the share sheet mounts. The cache is keyed by user id so an
// account switch in the same app session can never watermark the new user's
// cards with the previous user's code (referral rewards would misattribute).
//
// Renders as null until the code loads so cards fall back to a plain
// "stashai.co.uk" watermark (no blank placeholder flicker) — see
// ShareCardWatermark.

import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getMyReferralCode } from '../../lib/referral';

let cachedForUserId: string | null = null;
let cachedCode: string | null | undefined; // undefined = not fetched yet
let inflight: Promise<string | null> | null = null;

function fetchOnce(userId: string): Promise<string | null> {
    if (cachedForUserId !== userId) {
        // Different (or first) account this session — drop the stale entry.
        cachedForUserId = userId;
        cachedCode = undefined;
        inflight = null;
    }
    if (cachedCode !== undefined) return Promise.resolve(cachedCode);
    if (!inflight) {
        inflight = getMyReferralCode()
            .then((code) => {
                cachedCode = code;
                return code;
            })
            .catch(() => {
                cachedCode = null;
                return null;
            })
            .finally(() => {
                inflight = null;
            });
    }
    return inflight;
}

/** The user's referral code, or null until loaded / if unavailable. */
export function useShareReferralCode(): string | null {
    const userId = useAuth().user?.id ?? null;
    const [code, setCode] = useState<string | null>(
        userId && cachedForUserId === userId ? cachedCode ?? null : null,
    );

    useEffect(() => {
        if (!userId) {
            setCode(null);
            return;
        }
        let active = true;
        void fetchOnce(userId).then((c) => {
            if (active) setCode(c);
        });
        return () => {
            active = false;
        };
    }, [userId]);

    return code;
}
