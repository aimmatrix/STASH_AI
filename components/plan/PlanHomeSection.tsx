// components/plan/PlanHomeSection.tsx
//
// The whole first-session Home state for a weekly-plan student, in one mount
// point: the week card, then the Pro ask under it.
//
// Renders NOTHING until the week is 'ready'. That is the ordering rule from the
// design — the ask comes after the value — and it is also what keeps every
// other user's dashboard byte-for-byte unchanged: a non-plan account resolves
// to status 'none' and this returns null before anything is drawn.

import React, { useEffect, useState } from 'react';
import { PlanProCard } from './PlanProCard';
import { PlanWeekCard } from './PlanWeekCard';
import { usePlanWeek } from '../../hooks/usePlanWeek';
import { useProStatus } from '../../context/ProStatusContext';
import { getSubscriptionStatus } from '../../lib/subscription';

const ENTITLEMENT_ID = 'stash_ai_pro';

export interface PlanHomeSectionProps {
    userId: string;
    /** The dashboard's own "log a transaction" opener — one entry point, not two. */
    onAddSpend?: () => void;
    /**
     * Any value that changes once the dashboard has refetched (its `data`
     * payload). The week number is recomputed from the server, so it has to
     * move the moment a spend lands.
     */
    refreshToken?: unknown;
    /**
     * True once this section is actually drawing something. The dashboard uses
     * it to drop its own runway hero rather than show two headline numbers.
     */
    onReadyChange?: (ready: boolean) => void;
}

export function PlanHomeSection({ userId, onAddSpend, refreshToken, onReadyChange }: PlanHomeSectionProps) {
    const plan = usePlanWeek(userId, refreshToken);
    const { viewerIsPro } = useProStatus();
    const [entitlement, setEntitlement] = useState<{ expiresAt: Date | null; isTrial: boolean }>(
        { expiresAt: null, isTrial: false },
    );

    // Only Pro viewers need the trial detail, and only the trial strip uses it.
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
            } catch {
                /* no trial detail just means the plain "already Pro" case */
            }
        })();
        return () => { cancelled = true; };
    }, [viewerIsPro]);

    const visible = plan.status === 'ready' || plan.status === 'expired' || plan.status === 'error';

    useEffect(() => {
        onReadyChange?.(visible);
    }, [visible, onReadyChange]);

    if (!visible) return null;

    return (
        <>
            <PlanWeekCard plan={plan} onAddSpend={onAddSpend} showAddSpend={false} />
            {plan.status === 'ready' ? <PlanProCard
                isPro={viewerIsPro}
                expiresAt={entitlement.expiresAt}
                isTrial={entitlement.isTrial}
            /> : null}
        </>
    );
}

export default PlanHomeSection;
