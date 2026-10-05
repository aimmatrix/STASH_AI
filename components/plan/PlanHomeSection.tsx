// Plan-account Pro promotion, above the Home circle. The dashboard owns the
// single usePlanWeek read and passes its status to both the resolver and this ask.
import React, { useEffect, useState } from 'react';
import { PlanProCard } from './PlanProCard';
import type { PlanWeekStatus } from '../../hooks/usePlanWeek';
import { useProStatus } from '../../context/ProStatusContext';
import { getSubscriptionStatus } from '../../lib/subscription';

const ENTITLEMENT_ID = 'stash_ai_pro';

export function PlanHomeSection({ planStatus }: { planStatus: PlanWeekStatus }) {
    const { viewerIsPro } = useProStatus();
    const [entitlement, setEntitlement] = useState<{ expiresAt: Date | null; isTrial: boolean }>(
        { expiresAt: null, isTrial: false },
    );

    useEffect(() => {
        if (!viewerIsPro) return;
        let cancelled = false;
        void (async () => {
            try {
                const status = await getSubscriptionStatus();
                if (cancelled) return;
                const active = status.customerInfo?.entitlements?.active?.[ENTITLEMENT_ID];
                setEntitlement({
                    expiresAt: status.expiresAt,
                    isTrial: (active as { periodType?: string } | undefined)?.periodType === 'TRIAL',
                });
            } catch { /* no trial detail means the plain already-Pro case */ }
        })();
        return () => { cancelled = true; };
    }, [viewerIsPro]);

    if (planStatus !== 'ready') return null;
    return <PlanProCard isPro={viewerIsPro} expiresAt={entitlement.expiresAt} isTrial={entitlement.isTrial} />;
}

export default PlanHomeSection;
