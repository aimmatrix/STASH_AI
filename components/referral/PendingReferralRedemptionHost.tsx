import { useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import { clearPendingRedemption, readPendingRedemption } from '../../lib/pendingReferralRedemption';
import { watchOfferCodeRedemption } from '../../lib/referralOfferRedeem';

/** Cold-launch recovery on any route. Live returns remain owned by the invitation host. */
export function PendingReferralRedemptionHost() {
    const { user, isLoading } = useAuth();
    const { refreshProStatus } = useProStatus();
    const refresh = useRef(refreshProStatus);
    refresh.current = refreshProStatus;
    const userId = user?.is_anonymous ? undefined : user?.id;
    useEffect(() => {
        if (isLoading || !userId) return;
        let alive = true;
        let cancel: (() => void) | undefined;
        void readPendingRedemption(userId).then(pending => {
            if (!alive || !pending) return;
            const finish = () => { void clearPendingRedemption(userId); refresh.current(); };
            if (pending.wasPro) { finish(); return; }
            cancel = watchOfferCodeRedemption(finish, userId, () => refresh.current());
        });
        return () => { alive = false; cancel?.(); };
    }, [isLoading, userId]);
    return null;
}
