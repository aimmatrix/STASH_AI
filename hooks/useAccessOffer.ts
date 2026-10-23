// hooks/useAccessOffer.ts
//
// The pilot member's real subscription terms, straight from the store
// (lib/access/accessOffer.ts). Loading and unavailable are explicit states:
// a screen never shows a price it could not read (B04).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { getCurrentOffering } from '../lib/subscription';
import { eligibleTrialProducts } from '../lib/trialEligibility';
import { resolveAccessOffer, type AccessOfferTerms } from '../lib/access/accessOffer';
import type { AccessExperiment } from '../lib/access/accessPolicy';
import { devFixtureTerms, fixtureTermsValue } from '../lib/access/devFixture';

export type AccessOfferState =
    | { status: 'loading' }
    | { status: 'ready'; terms: AccessOfferTerms; pkg: PurchasesPackage }
    | { status: 'unavailable'; reason: string };

export async function loadAccessOffer(experiment: AccessExperiment | null): Promise<AccessOfferState> {
    const fixture = devFixtureTerms();
    if (fixture) {
        const terms = fixtureTermsValue(fixture);
        // __DEV__ fixture: never purchasable (the subscribe screen refuses it).
        return terms ? { status: 'ready', terms, pkg: null as unknown as PurchasesPackage } : { status: 'unavailable', reason: 'fixture' };
    }
    try {
        const offering = await getCurrentOffering();
        if (!offering) return { status: 'unavailable', reason: 'no_offering' };
        const monthlyLike = offering.availablePackages.filter(p => p.packageType === 'MONTHLY' || p.product?.subscriptionPeriod === 'P1M');
        const eligible = monthlyLike.length ? await eligibleTrialProducts(monthlyLike).catch(() => new Set<string>()) : new Set<string>();
        const r = resolveAccessOffer({ offering, experiment, platform: Platform.OS, introEligible: eligible });
        return r.status === 'ready' ? { status: 'ready', terms: r.terms, pkg: r.pkg } : { status: 'unavailable', reason: r.reason };
    } catch {
        return { status: 'unavailable', reason: 'error' };
    }
}

export function useAccessOffer(experiment: AccessExperiment | null, active = true): AccessOfferState & { reload: () => Promise<AccessOfferState> } {
    const [state, setState] = useState<AccessOfferState>({ status: 'loading' });
    const key = experiment ? `${experiment.key}:${experiment.arm}:${experiment.offerConfigVersion}` : 'none';
    const expRef = useRef(experiment);
    expRef.current = experiment;

    const reload = useCallback(async () => {
        setState({ status: 'loading' });
        const next = await loadAccessOffer(expRef.current);
        setState(next);
        return next;
    }, []);

    useEffect(() => {
        if (!active) return;
        let cancelled = false;
        void loadAccessOffer(expRef.current).then(next => { if (!cancelled) setState(next); });
        return () => { cancelled = true; };
    }, [key, active]);

    return { ...state, reload } as AccessOfferState & { reload: () => Promise<AccessOfferState> };
}
