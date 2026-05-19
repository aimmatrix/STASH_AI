import React, { createContext, useEffect, useMemo, useState } from 'react';
import { getCachedRegion, onRegionChange, resolveRegion, type ResolvedRegion } from '../lib/regionService';
import { supabase } from '../lib/supabase';

export interface RegionContextValue {
    region: ResolvedRegion | null;
}

export const RegionContext = createContext<RegionContextValue | undefined>(undefined);

export function RegionProvider({ children }: { children: React.ReactNode }) {
    const [region, setRegion] = useState<ResolvedRegion | null>(() => getCachedRegion());

    useEffect(() => {
        let active = true;

        const unsubscribeRegion = onRegionChange((nextRegion) => {
            if (active) setRegion(nextRegion);
        });

        resolveRegion().catch(() => {});

        const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
            resolveRegion().catch(() => {});
        });

        return () => {
            active = false;
            unsubscribeRegion();
            subscription.unsubscribe();
        };
    }, []);

    const value = useMemo<RegionContextValue>(() => ({ region }), [region]);

    return (
        <RegionContext.Provider value={value}>
            {children}
        </RegionContext.Provider>
    );
}
