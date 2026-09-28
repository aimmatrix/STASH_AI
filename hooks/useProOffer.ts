/**
 * The preselected Pro offer, for in-context upsells (see lib/proOffer.ts).
 *
 * One read is shared by every mounted upsell and reused for OFFER_TTL_MS, so a
 * screen full of gates costs one RevenueCat round trip. A failed read is not
 * cached: the next mount tries again. While loading the upsell shows "Go Pro"
 * and no price line, never a guessed price.
 */
import { useEffect, useState } from 'react';
import type { ProOffer } from '../lib/proOfferCopy';

const OFFER_TTL_MS = 10 * 60 * 1000;

let cached: { offer: ProOffer; at: number } | null = null;
let inflight: Promise<ProOffer | null> | null = null;

function readOffer(): Promise<ProOffer | null> {
    if (cached && Date.now() - cached.at < OFFER_TTL_MS) return Promise.resolve(cached.offer);
    if (!inflight) {
        // Loaded lazily so the panel does not pull RevenueCat into every
        // screen (and test) that renders a gate.
        inflight = import('../lib/proOfferLoad')
            .then((m) => m.loadProOffer())
            .catch(() => null)
            .then((offer) => {
                // A missing trial may be an eligibility read that timed out
                // (lib/trialEligibility resolves those to "no trial"), so only
                // an offer with its trial known is kept.
                if (offer && (offer.trialDays || offer.period === 'once')) cached = { offer, at: Date.now() };
                return offer;
            })
            .finally(() => { inflight = null; });
    }
    return inflight;
}

/** Test-only: forget the shared read. */
export function __resetProOfferCache(): void {
    cached = null;
    inflight = null;
}

export function useProOffer(enabled = true): ProOffer | null {
    const fresh = cached && Date.now() - cached.at < OFFER_TTL_MS ? cached.offer : null;
    const [offer, setOffer] = useState<ProOffer | null>(fresh);
    useEffect(() => {
        if (!enabled) return;
        let alive = true;
        void readOffer().then((o) => { if (alive) setOffer(o); });
        return () => { alive = false; };
    }, [enabled]);
    return offer;
}
