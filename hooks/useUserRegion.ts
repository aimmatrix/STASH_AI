import { useContext, useEffect, useState } from 'react';
import { RegionContext } from '../context/RegionProvider';
import {
    getCachedRegion,
    onRegionChange,
    resolveRegion,
    setUserRegionOverride,
    type ResolvedRegion,
} from '../lib/regionService';

export interface UseUserRegionResult {
    region: string | null;
    isUk: boolean;
    regionResolved: boolean;
    source: ResolvedRegion['source'];
    setOverride: (code: string | null) => Promise<void>;
}

const unresolvedRegion: ResolvedRegion = {
    code: null,
    isUk: false,
    source: 'unknown',
};

export function useUserRegion(): UseUserRegionResult {
    const context = useContext(RegionContext);
    const [resolvedRegion, setResolvedRegion] = useState<ResolvedRegion | null>(() => {
        return context?.region ?? getCachedRegion();
    });

    useEffect(() => {
        if (context?.region) {
            setResolvedRegion(context.region);
        }
    }, [context?.region]);

    useEffect(() => {
        let active = true;

        const unsubscribe = onRegionChange((nextRegion) => {
            if (active) setResolvedRegion(nextRegion);
        });

        if (!getCachedRegion()) {
            resolveRegion().catch(() => {});
        }

        return () => {
            active = false;
            unsubscribe();
        };
    }, []);

    const setOverride = async (code: string | null) => {
        await setUserRegionOverride(code);
        await resolveRegion();
    };

    const current = resolvedRegion ?? unresolvedRegion;

    return {
        region: current.code,
        isUk: current.isUk,
        regionResolved: resolvedRegion !== null,
        source: current.source,
        setOverride,
    };
}
